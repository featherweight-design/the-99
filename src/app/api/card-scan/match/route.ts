// Card scanning's server match (plan `2026-10-16-card-scan.md` PR 1): the phone sends the embedder's fingerprint of
// a card, and this answers with up to three guesses, one per card, and the margin between the first two. Its
// contract, which PR 2's client is built against:
//   - the reader comes from the Clerk session. A signed-out request is turned away by the proxy's `auth.protect()`
//     before it arrives (this path is not public), so a client reads ANY non-JSON answer as signed out; the 401
//     below is the handler not trusting that, as `/api/card-detail`'s is;
//   - collection edit (which a scan ends in) is re-checked for that reader, and off answers 404, as a route that is not there;
//   - the body is `{ model, embedding }`, the embedding base64 of 256 little-endian float32 at unit length; anything
//     else is 400 before anything is read;
//   - a model other than the index's is 409, naming both, and an empty or unreadable index is 503;
//   - each guess says its `kind` ("card" or "token"), and a token guess carries `owned`, the reader's own copies of it;
//   - every answer is `private, no-store`, and each request is counted in the enforced `card-scan` bucket: over it is
//     429 `rate-limited` with `Retry-After`, which the scanner reads as unavailable and never retries.
// A route rather than a server action because the scanner asks in the background while the camera runs: Next runs a
// page's actions one at a time, and a lookup queued as an action would wait on, and delay, the reader's adds.
import { captureServerError } from "../../../../lib/sentry/capture";
import { logEvent } from "../../../../lib/sentry/log-event";
import { QUIET_SAMPLE_RATE } from "../../../../lib/sentry/sampler";
import { marginClears } from "../../../../lib/scan/lookup";
import { auth } from "@clerk/nextjs/server";
import { NextResponse, type NextRequest } from "next/server";
import { readCapped } from "../../../../lib/http/read-capped";
import { lookupGuesses } from "../../../../lib/card-scan/lookup";
import { withOwnedTokens } from "../../../../lib/card-scan/owned";
import { decodeEmbedding } from "../../../../lib/card-scan/match";
import { enforceHit } from "../../../../lib/rate/observe";
import { tooManyRequests } from "../../../../lib/rate/refuse";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const HEADERS = { "Content-Type": "application/json", "Cache-Control": "private, no-store" };

/** The largest body a fingerprint request can be: the base64 (1,368 chars) and the model string, with room. */
const MAX_BODY = 4096;

export async function POST(req: NextRequest) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json(null, { status: 401, headers: HEADERS });
  const wait = await enforceHit(userId, "card-scan");
  if (wait !== null) return tooManyRequests(wait, HEADERS);
  // Read as a stream and abandoned at the cap, so an oversized or chunked body is never buffered whole.
  const text = await readCapped(req, MAX_BODY);
  let body: unknown = null;
  if (text !== null) {
    try {
      body = JSON.parse(text);
    } catch {
      body = null;
    }
  }
  const { model, embedding } = (body ?? {}) as { model?: unknown; embedding?: unknown };
  const vec = decodeEmbedding(embedding);
  if (typeof model !== "string" || !vec) {
    return NextResponse.json({ error: "bad-embedding" }, { status: 400, headers: HEADERS });
  }
  let result;
  const started = Date.now();
  try {
    result = await lookupGuesses(vec, model);
  } catch (err) {
    console.error("[card-scan] lookup failed", err instanceof Error ? err.message : "unknown");
    // A database without the migration, or with pgvector missing, has no index to read: `no-index`, which the scanner
    // says as not ready and never retries. Anything else (the lock an ingest holds while it republishes, a dropped
    // connection) may pass, so it is `unavailable`, which the scanner retries.
    const error = missingIndex(err) ? "no-index" : "unavailable";
    // "no-index" is a database not set up yet; only a failure that should not happen is reported.
    if (error === "unavailable") captureServerError("card-scan", err);
    return NextResponse.json({ error }, { status: 503, headers: HEADERS });
  }
  if (result.kind === "no-index") return NextResponse.json({ error: "no-index" }, { status: 503, headers: HEADERS });
  if (result.kind === "model") {
    return NextResponse.json({ error: "model", index: result.index.version, model: result.index.model }, { status: 409, headers: HEADERS });
  }
  // The answer's shape only: whether the scanner will call it sure (the client's own gate), and how long the lookup took.
  // The embedder's backend (WebGPU or WASM) is the phone's and is not in the request, so it is not logged here. One lookup
  // in a hundred is logged (a scan asks up to three times per card), carrying `sampled` so counts scale back up.
  const { margin } = result.answer;
  // A token guess carries the reader's copies of it (their own rows). A read that fails leaves `owned` off: the scan still answers.
  let guesses = result.answer.guesses;
  try {
    guesses = await withOwnedTokens(userId, guesses);
  } catch (err) {
    captureServerError("card-scan", err);
  }
  if (Math.random() < QUIET_SAMPLE_RATE) {
    logEvent("card_scan.answered", {
      outcome: guesses.length === 0 ? "none" : marginClears(margin) ? "sure" : "unsure",
      guesses: guesses.length,
      ms: Date.now() - started,
      sampled: QUIET_SAMPLE_RATE,
    });
  }
  return NextResponse.json({ index: result.index, guesses, margin }, { headers: HEADERS });
}

/** Postgres's undefined table (42P01) or undefined object (42704, a `halfvec` type pgvector never installed), on the
 * error or the cause the driver wrapped it in. */
function missingIndex(err: unknown): boolean {
  for (let e: unknown = err, i = 0; e && i < 3; e = (e as { cause?: unknown }).cause, i++) {
    const code = (e as { code?: unknown }).code;
    if (code === "42P01" || code === "42704") return true;
  }
  return false;
}
