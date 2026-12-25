// The commander prose run's Batch API transport: half the price of a call sent on its own, for the same request.
//
// The run asks for one reply at a time per commander (a sentence, then its check, then perhaps a retry), and works on many
// commanders at once. So `proseBatcher` gathers the requests its commanders are all waiting on, sends them as one batch, and
// answers each when it ends; the next batch is whatever they ask for then.
import Anthropic from "@anthropic-ai/sdk";

import { retryable, type Got, type Sent } from "../eval/lib/batch.mjs";

/** Commanders ask again within milliseconds of an answer (a check, or a write to the database), so this long with no new request means they are all waiting. */
const QUIET_MS = 3_000;
/** A busy API refuses a batch whole, or a call, so the same one is offered again after each of these. */
const REFUSED_WAITS_MS = [30_000, 120_000];

/** Requests sent on their own at the same time. */
const DIRECT_AT_ONCE = 5;

/** `collectBatch`'s reasons for a request the batch ended without running, which bills nothing. */
const NEVER_RAN = new Set(["batch canceled", "batch expired"]);

/** An answer with a status is the API refusing the batch: none was made and nothing is billed. Anything else may have been accepted. */
const refused = (err: unknown): boolean => err instanceof Anthropic.APIError && err.status !== undefined;

export type ProseBatcherDeps = {
  submit: (requests: readonly Sent[]) => Promise<string>;
  /** Waits for the batch and answers with its results. */
  collect: (batchId: string) => Promise<Got[]>;
  /** Asked before each batch; false sends nothing and fails its requests. */
  maySend: () => boolean;
  /** The requests of a batch that was, or may have been, accepted and whose results never came: billed at a cost nobody can read. */
  onLost: (params: readonly Sent["params"][]) => void;
  /**
   * Sends one request on its own, at the full price. Batches can sit for hours with nothing done (seen 2026-12-25: two of them,
   * the longer 2 h 40 min), so once one comes back with a request it never ran, that request and every later one go this way,
   * and the run's few commanders still get their sentences. Absent, they fail and wait for the next run.
   */
  direct?: (params: Sent["params"]) => Promise<Anthropic.Message>;
  /** Asked before the run first turns to `direct`; false leaves the requests failed. */
  mayGoDirect?: () => boolean;
  log: (line: string) => void;
  quietMs?: number;
  refusedWaitsMs?: readonly number[];
};

type Waiting = { params: Sent["params"]; resolve: (m: Anthropic.Message) => void; reject: (err: Error) => void };

/** Sends one request in the next batch. Rejects when it was not sent, or came back with no message. */
export function proseBatcher(deps: ProseBatcherDeps): (params: Sent["params"]) => Promise<Anthropic.Message> {
  let waiting: Waiting[] = [];
  let busy = false;
  let stuck = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const schedule = () => {
    if (busy) return;
    clearTimeout(timer);
    timer = setTimeout(() => void flush(), deps.quietMs ?? QUIET_MS);
  };

  /** `send`, offered again after each wait while a busy API refuses it. */
  async function offered<T>(send: () => Promise<T>, what: string): Promise<T> {
    for (const wait of deps.refusedWaitsMs ?? REFUSED_WAITS_MS) {
      try {
        return await send();
      } catch (err) {
        if (!refused(err) || !retryable(err)) throw err;
        deps.log(`${what} refused (${err instanceof Error ? err.message : String(err)}); offering it again in ${wait / 1000}s`);
        await new Promise((r) => setTimeout(r, wait));
      }
    }
    return send();
  }

  async function sendDirect(requests: readonly Waiting[], direct: NonNullable<ProseBatcherDeps["direct"]>) {
    const queue = [...requests];
    const worker = async () => {
      for (let w = queue.shift(); w; w = queue.shift()) {
        try {
          w.resolve(await offered(() => {
            if (!deps.maySend()) throw new Error("not sent: the run is stopping");
            return direct(w.params);
          }, "call"));
        } catch (err) {
          w.reject(err instanceof Error ? err : new Error(String(err)));
        }
      }
    };
    await Promise.all(Array.from({ length: DIRECT_AT_ONCE }, worker));
  }

  async function flush() {
    const batch = waiting;
    waiting = [];
    busy = true;
    try {
      if (!deps.maySend()) throw new Error("not sent: the run is stopping");
      if (stuck && deps.direct) return await sendDirect(batch, deps.direct);
      let results: Got[];
      let id: string | null = null;
      try {
        id = await offered(() => deps.submit(batch.map((w, i) => ({ customId: `c${i}`, params: w.params }))), "batch");
        deps.log(`batch ${id}: ${batch.length} requests`);
        results = await deps.collect(id);
      } catch (err) {
        if (!refused(err) || id !== null) deps.onLost(batch.map((w) => w.params));
        throw err;
      }
      const byId = new Map(results.map((r) => [r.customId, r]));
      const direct = deps.mayGoDirect?.() === false ? undefined : deps.direct;
      const neverRan: Waiting[] = [];
      batch.forEach((w, i) => {
        const got = byId.get(`c${i}`);
        if (got?.ok) w.resolve(got.message);
        else if (direct && got && NEVER_RAN.has(got.reason)) neverRan.push(w);
        else w.reject(new Error(got?.reason ?? "missing from the batch's results"));
      });
      if (direct && neverRan.length > 0) {
        stuck = true;
        deps.log(`batch ${id}: ${neverRan.length} never ran; sending them, and the rest of this run, as their own calls at the full price`);
        await sendDirect(neverRan, direct);
      }
    } catch (err) {
      for (const w of batch) w.reject(err instanceof Error ? err : new Error(String(err)));
    } finally {
      busy = false;
      if (waiting.length > 0) schedule();
    }
  }

  return (params) => new Promise((resolve, reject) => {
    waiting.push({ params, resolve, reject });
    schedule();
  });
}

/** Whether a run may turn to calls of its own: few enough commanders, and within the cap even if each one started costs its worst case at the full price. */
export const mayGoDirect = (run: { begun: number; most: number; spentUsd: number; worstUsd: number; maxUsd: number }): boolean =>
  run.begun <= run.most && run.spentUsd + run.begun * run.worstUsd <= run.maxUsd;

/**
 * How many commanders may be in flight under a spend cap. Each holds its worst case until it is done, so a commander that
 * would not fit waits for one to finish; with none left to wait for, the run is at its cap.
 */
export function spendGate(opts: { maxUsd: number; worstUsd: number; spentUsd: () => number; stopping: () => boolean }) {
  let inFlight = 0;
  let wake: (() => void)[] = [];
  return {
    /** Resolves true when no more commanders should start, false once this one may. */
    async stop(): Promise<boolean> {
      for (;;) {
        if (opts.stopping()) return true;
        if (opts.spentUsd() + (inFlight + 1) * opts.worstUsd <= opts.maxUsd) { inFlight += 1; return false; }
        if (inFlight === 0) return true;
        await new Promise<void>((r) => wake.push(r));
      }
    },
    done(): void {
      inFlight -= 1;
      const woken = wake;
      wake = [];
      for (const w of woken) w();
    },
  };
}
