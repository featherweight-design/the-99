import type Anthropic from "@anthropic-ai/sdk";

import { cancelBatch, sendBatch, sendRealtime, type Got, type Sent } from "./batch.mjs";
import { readLedger, record, spent } from "./ledger.mjs";
import { BATCH_DISCOUNT } from "./pricing.mjs";

/** One request, with the most it can bill at the full rate and what its usage did bill. */
export type Priced = Sent & { worstUsd: number; usdOf: (usage: Anthropic.Usage, batch: boolean) => number };

const AT_ONCE = 6;

/**
 * Sends an eval's requests and keeps its ledger, in the way `how` names:
 *
 * - `batch`: one batch at half price, its worst case on the ledger first.
 * - `direct`: one call each at the full price, a few at a time, each call's worst case on the ledger before it is sent.
 * - a batch's id: a batch an earlier run left behind. It is canceled when it is still running, what it had finished is
 *   used, its pending ledger line (the task's newest open batch line) is settled, and the rest are sent direct. A canceled request bills nothing.
 *
 * Nothing logged names a request: a custom id can be a deck's.
 */
export async function sendPriced(requests: readonly Priced[], how: string, opts: { ledger: string; capUsd: number; task: string; log: (line: string) => void }): Promise<{ got: Got[]; usd: number }> {
  const { ledger, capUsd, task, log } = opts;
  const at = () => new Date().toISOString();
  const byId = new Map(requests.map((r) => [r.customId, r]));
  const billed = (results: readonly Got[], batch: boolean) => results.reduce((sum, g) => sum + (g.ok ? byId.get(g.customId)?.usdOf(g.message.usage, batch) ?? 0 : 0), 0);
  const guard = (worst: number) => {
    const now = spent(readLedger(ledger));
    if (now + worst > capUsd) { log(`STOP: worst case $${worst.toFixed(2)} would cross the $${capUsd} cap (spent $${now.toFixed(2)})`); return false; }
    return true;
  };

  if (how === "batch") {
    const worst = requests.reduce((sum, r) => sum + r.worstUsd * BATCH_DISCOUNT, 0);
    if (!guard(worst)) process.exit(1);
    const runId = `${task}-${Date.now()}`;
    record(ledger, { at: at(), runId, source: "pending", usd: worst, requests: requests.length, pending: runId });
    const { batchId, results } = await sendBatch(requests.map(({ customId, params }) => ({ customId, params })), log);
    const usd = billed(results, true);
    record(ledger, { at: at(), runId, source: batchId, usd, requests: results.length, settles: runId });
    return { got: results, usd };
  }

  let got: Got[] = [];
  let usd = 0;
  if (how !== "direct") {
    const left = await cancelBatch(how, log);
    const done = left.filter((g) => g.ok);
    if (done.some((g) => !byId.has(g.customId))) log("the batch answered requests this run did not ask for; they are left out of the results and of the spend below");
    got = done.filter((g) => byId.has(g.customId));
    usd = billed(got, true);
    const { entries } = readLedger(ledger);
    const settled = new Set(entries.map((e) => e.settles));
    const open = entries.findLast((e) => e.pending !== undefined && new RegExp(`^${task}-\\d+$`).test(e.pending) && !settled.has(e.pending));
    if (open?.pending && done.length === got.length) record(ledger, { at: at(), runId: open.pending, source: how, usd, requests: left.length, settles: open.pending });
    else log(`batch ${how}: its $${usd.toFixed(4)} is not on the ledger; add it by hand`);
    log(`batch ${how}: ${got.length} of ${requests.length} answered`);
  }

  const have = new Set(got.map((g) => g.customId));
  const queue = requests.filter((r) => !have.has(r.customId));
  const total = queue.length;
  let sent = 0;
  let stopped = false;
  const worker = async () => {
    for (let r = queue.shift(); r && !stopped; r = queue.shift()) {
      if (!guard(r.worstUsd)) { stopped = true; return; }
      const id = `${task}-direct-${sent++}-${Date.now()}`;
      record(ledger, { at: at(), runId: id, source: "pending", usd: r.worstUsd, requests: 1, pending: id });
      const [g] = await sendRealtime([{ customId: r.customId, params: r.params }], () => {});
      got.push(g);
      // A call that failed may still have been billed, so its worst case stands.
      if (g.ok) {
        const cost = r.usdOf(g.message.usage, false);
        usd += cost;
        record(ledger, { at: at(), runId: id, source: "realtime:1", usd: cost, requests: 1, settles: id });
      }
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, worker));
  log(`direct: ${sent} of ${total} sent`);
  return { got, usd };
}
