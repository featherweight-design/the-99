// The commander prose run's Batch API transport: half the price of a call sent on its own, for the same request.
//
// The run asks for one reply at a time per commander (a sentence, then its check, then perhaps a retry), and works on many
// commanders at once. So `proseBatcher` gathers the requests its commanders are all waiting on, sends them as one batch, and
// answers each when it ends; the next batch is whatever they ask for then.
import Anthropic from "@anthropic-ai/sdk";

import { retryable, type Got, type Sent } from "../eval/lib/batch.mjs";

/** Commanders ask again within milliseconds of an answer (a check, or a write to the database), so this long with no new request means they are all waiting. */
const QUIET_MS = 3_000;
/** A busy API refuses a batch whole, so the same batch is offered again after each of these. */
const REFUSED_WAITS_MS = [30_000, 120_000];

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
  log: (line: string) => void;
  quietMs?: number;
  refusedWaitsMs?: readonly number[];
};

type Waiting = { params: Sent["params"]; resolve: (m: Anthropic.Message) => void; reject: (err: Error) => void };

/** Sends one request in the next batch. Rejects when it was not sent, or came back with no message. */
export function proseBatcher(deps: ProseBatcherDeps): (params: Sent["params"]) => Promise<Anthropic.Message> {
  let waiting: Waiting[] = [];
  let busy = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const schedule = () => {
    if (busy) return;
    clearTimeout(timer);
    timer = setTimeout(() => void flush(), deps.quietMs ?? QUIET_MS);
  };

  async function submit(requests: Sent[]): Promise<string> {
    for (const wait of deps.refusedWaitsMs ?? REFUSED_WAITS_MS) {
      try {
        return await deps.submit(requests);
      } catch (err) {
        if (!refused(err) || !retryable(err)) throw err;
        deps.log(`batch refused (${err instanceof Error ? err.message : String(err)}); offering it again in ${wait / 1000}s`);
        await new Promise((r) => setTimeout(r, wait));
      }
    }
    return deps.submit(requests);
  }

  async function flush() {
    const batch = waiting;
    waiting = [];
    busy = true;
    try {
      if (!deps.maySend()) throw new Error("not sent: the run is stopping");
      let results: Got[];
      let id: string | null = null;
      try {
        id = await submit(batch.map((w, i) => ({ customId: `c${i}`, params: w.params })));
        deps.log(`batch ${id}: ${batch.length} requests`);
        results = await deps.collect(id);
      } catch (err) {
        if (!refused(err) || id !== null) deps.onLost(batch.map((w) => w.params));
        throw err;
      }
      const byId = new Map(results.map((r) => [r.customId, r]));
      batch.forEach((w, i) => {
        const got = byId.get(`c${i}`);
        if (got?.ok) w.resolve(got.message);
        else w.reject(new Error(got?.reason ?? "missing from the batch's results"));
      });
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
