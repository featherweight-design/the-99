import { isUuid } from "../uuid";
import type { TrialFigures } from "./trial";

/** At most one slice of rows is counted per request. */
export const MAX_FIGURE_ROWS = 12;
/**
 * Longer than any URL the form writes. The words are 800 characters, and one in another script
 * encodes to up to 12 (4 UTF-8 bytes, each `%XX`); `n` can repeat most of them; the controls add a
 * few hundred more. 32,000 clears that with room, and still refuses a payload no page produced.
 */
export const MAX_QUERY = 32_000;

/** What `POST /api/choose-figures` was asked, or null when it is not a slice of the results page's own rows. */
export function validFigureRequest(body: unknown): { ids: string[]; query: string } | null {
  if (typeof body !== "object" || body === null) return null;
  const { ids, query } = body as { ids?: unknown; query?: unknown };
  if (!Array.isArray(ids) || ids.length === 0 || ids.length > MAX_FIGURE_ROWS) return null;
  if (!ids.every((id): id is string => typeof id === "string" && isUuid(id))) return null;
  return typeof query === "string" && query.length <= MAX_QUERY ? { ids, query } : null;
}

/** One slice's figures, from the browser. Throws on any refusal, which the rows draw as a failed count with a retry. */
export async function fetchFigures(ids: string[], query: string): Promise<Record<string, TrialFigures | null>> {
  const res = await fetch("/api/choose-figures", {
    method: "POST",
    headers: { accept: "application/json", "content-type": "application/json" },
    body: JSON.stringify({ ids, query }),
  });
  // A redirect is the proxy sending a signed-out reader to sign in: HTML, not figures.
  if (!res.ok || res.redirected) throw new Error(`choose figures ${res.status}`);
  return ((await res.json()) as { figures: Record<string, TrialFigures | null> }).figures;
}
