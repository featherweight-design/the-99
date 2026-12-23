// Reports an error the server caught and carried on from: a page section left out, an action that answered "failed", a
// background run that was marked failed. `onRequestError` sees only what is thrown out of a request, and a console line never
// reaches Sentry, so without this a feature can stop working for everyone while Sentry stays quiet. Same privacy as
// `captureServerError`, which sends it: a fixed tag and a SQLSTATE, never the error's own words.
import { captureServerError } from "./capture";

/** One report a tag in this long from one server instance: an outage must read as a few events, not one for every request. */
export const SURVIVED_EVERY_MS = 5 * 60_000;

/** Refusals the app throws on purpose and a caller turns into an answer. Neither is a fault. */
const EXPECTED = new Set(["unauthenticated", "deck not found"]);

const lastSent = new Map<string, number>();

/** Whether this is control flow or a refusal rather than a failure: Next's own signals carry a `digest`, and an abort is the reader leaving. */
function expected(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  const { digest, name, message } = error as { digest?: unknown; name?: unknown; message?: unknown };
  return typeof digest === "string" || name === "AbortError" || (typeof message === "string" && EXPECTED.has(message));
}

/** Never throws: it runs inside catch blocks whose whole job is to keep the page standing. */
export function reportSurvived(tag: string, error: unknown, now: number = Date.now()): void {
  try {
    if (expected(error)) return;
    const last = lastSent.get(tag);
    if (last !== undefined && now - last < SURVIVED_EVERY_MS) return;
    lastSent.set(tag, now);
    captureServerError(tag, error);
  } catch {
    // not a fallback: nothing is read or answered here. Reporting is best effort; the caller's own fallback matters more.
  }
}
