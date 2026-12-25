import Anthropic from "@anthropic-ai/sdk";
import { authEnv, requireAnthropicAuth } from "../../../src/lib/model/auth";

import type { Params } from "./request.mjs";

/**
 * Sending requests, by batch or one at a time. Either way the caller gets back one result per
 * `customId`, keyed rather than ordered: batch results arrive in any order.
 *
 * A result is the message, or the reason there is none, with `retry` saying whether `callModel`
 * would try again: a rate limit, a server error or a lost connection is retried once; a timeout,
 * a refused credential or a malformed request is final (`classify` in `src/lib/model/client.ts`).
 * A batch entry that `expired` or was `canceled` never reached the model, the nearest thing a batch
 * has to a busy upstream, so it is retried.
 */
export type Sent = { customId: string; params: Params };
export type Got =
  | { customId: string; ok: true; message: Anthropic.Message; elapsedMs?: number }
  | { customId: string; ok: false; reason: string; retry: boolean };

/**
 * The first-party API, named explicitly. The app's client talks to it with no base-URL override,
 * and the harness has to measure the same service. A developer shell may export
 * `ANTHROPIC_BASE_URL` for its own tooling (an observability gateway here), and the SDK would
 * silently follow it. That gateway serves no batches route, and a proxy that rewrote a request
 * would change what is being measured.
 */
export const API_BASE_URL = "https://api.anthropic.com";

/** The batch error types `callModel` would meet as a rate limit or a server error. */
const RETRYABLE_ERROR_TYPES = new Set(["rate_limit_error", "overloaded_error", "api_error"]);

/** `callModel`'s split, for a thrown call: timeouts and aborts are final, as is any request error. */
export function retryable(err: unknown): boolean {
  if (err instanceof Anthropic.APIConnectionTimeoutError || err instanceof Anthropic.APIUserAbortError) return false;
  return err instanceof Anthropic.RateLimitError || err instanceof Anthropic.InternalServerError || err instanceof Anthropic.APIConnectionError;
}

let client: Anthropic | null = null;
function anthropic(): Anthropic {
  requireAnthropicAuth("eval", authEnv());
  client ??= new Anthropic({ maxRetries: 2, baseURL: API_BASE_URL });
  return client;
}

/** Input tokens for one request, from the free counting endpoint. Structured-output schema included. */
export async function countTokens(params: Params): Promise<number> {
  const { model, system, messages, output_config } = params as Params & { output_config?: unknown };
  const r = await anthropic().messages.countTokens({ model, system, messages, output_config } as never);
  return r.input_tokens;
}

/**
 * A poll that fails is retried on the next tick: a batch keeps processing whether or not anyone is watching it, and a
 * single timed-out status check used to end the run with its batch still running.
 */
export async function sendBatch(requests: Sent[], log: (line: string) => void): Promise<{ batchId: string; results: Got[] }> {
  const api = anthropic().messages.batches;
  // Never retried: a connection lost after the server accepted the batch would submit and bill a
  // second one the run holds no id or ledger entry for. A failed create ends the run instead.
  const batch = await api.create({ requests: requests.map((r) => ({ custom_id: r.customId, params: r.params })) }, { maxRetries: 0 });
  log(`batch ${batch.id}: ${requests.length} requests submitted`);
  let status = batch.processing_status;
  let last = "";
  while (status !== "ended") {
    await new Promise((r) => setTimeout(r, 20_000));
    let b: Awaited<ReturnType<typeof api.retrieve>>;
    try {
      b = await api.retrieve(batch.id);
    } catch (err) {
      // A transient failure (a lost connection, a timeout, a 429 or 5xx) is retried on the next
      // tick. Anything else, such as a revoked key or a batch that does not exist, never recovers,
      // so it ends the run with the batch id in the log and its worst case still held in the ledger.
      const transient = retryable(err) || err instanceof Anthropic.APIConnectionTimeoutError;
      log(`batch ${batch.id}: status check failed (${err instanceof Error ? err.message : String(err)})${transient ? "; retrying" : ""}`);
      if (!transient) throw err;
      continue;
    }
    status = b.processing_status;
    const line = `batch ${batch.id}: ${status} ${JSON.stringify(b.request_counts)}`;
    if (line !== last) log(line);
    last = line;
  }
  return { batchId: batch.id, results: await batchResults(batch.id) };
}

/** An ended batch's results, one per request. */
async function batchResults(batchId: string): Promise<Got[]> {
  const api = anthropic().messages.batches;
  const results: Got[] = [];
  for await (const entry of await api.results(batchId)) {
    if (entry.result.type === "succeeded") results.push({ customId: entry.custom_id, ok: true, message: entry.result.message });
    else if (entry.result.type === "errored") {
      // `ErrorResponse` nests the object (`{ type: "error", error: { type } }`); read the outer
      // type too, so an unexpected shape is classed rather than thrown mid-collection.
      const e = (entry.result.error ?? {}) as { type?: string; error?: { type?: string } };
      const type = e.error?.type ?? e.type ?? "unknown";
      results.push({ customId: entry.custom_id, ok: false, reason: `batch errored: ${type}`, retry: RETRYABLE_ERROR_TYPES.has(type) });
    } else results.push({ customId: entry.custom_id, ok: false, reason: `batch ${entry.result.type}`, retry: true });
  }
  return results;
}

/** Ends a batch an earlier run left behind and returns what it answered. One that had already ended is read as it is. */
export async function cancelBatch(batchId: string, log: (line: string) => void): Promise<Got[]> {
  const api = anthropic().messages.batches;
  let b = await api.retrieve(batchId);
  log(`batch ${batchId}: ${b.processing_status} ${JSON.stringify(b.request_counts)}`);
  if (b.processing_status === "in_progress") b = await api.cancel(batchId);
  while (b.processing_status !== "ended") {
    await new Promise((r) => setTimeout(r, 10_000));
    try {
      b = await api.retrieve(batchId);
    } catch (err) {
      if (!retryable(err) && !(err instanceof Anthropic.APIConnectionTimeoutError)) throw err;
    }
  }
  return batchResults(batchId);
}

/** Sequential real-time calls: calibration, latency, and the cache measurement, where order
 *  matters. Each is timed from request to final token, the span `callModel`'s deadline covers. */
export async function sendRealtime(requests: Sent[], log: (line: string) => void): Promise<Got[]> {
  const out: Got[] = [];
  for (const r of requests) {
    const start = performance.now();
    try {
      // No SDK retries on the call itself: `callModel` sends with `maxRetries: 0` and owns the one
      // retry, which the runner reproduces. SDK retries here would hide a failure and bill twice.
      const message = await anthropic().messages.create(r.params, { maxRetries: 0 });
      out.push({ customId: r.customId, ok: true, message, elapsedMs: Math.round(performance.now() - start) });
    } catch (err) {
      out.push({ customId: r.customId, ok: false, reason: err instanceof Error ? err.message : String(err), retry: retryable(err) });
    }
    log(`realtime ${r.customId}: done`);
  }
  return out;
}
