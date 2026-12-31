/**
 * Asks Archidekt for one public deck, when a player imports its link. Nothing else on their site is ever requested: the address is built
 * here from the deck's number alone, a redirect is not followed, and the request says it is The 99 and nothing about the player.
 *
 * What to watch (Hugh, 2026-12-31: "let's keep our eyes on it"): each way it can go wrong reports to Sentry under its own tag.
 *   deck.archidekt-refused  they turned us away (429, or a 403 that is not about the deck), or moved the address
 *   deck.archidekt-shape    they answered with something this app cannot read
 *   deck.archidekt-down     no answer in time, or their own error
 * A deck that is private or gone is an ordinary answer and reports nothing.
 */
import { reportSurvived } from "../sentry/survived";
import { parseArchidektDeck, type ArchidektDeck } from "./parse";

const TIMEOUT_MS = 10_000;
/** A 100-card deck is about 400 KB. */
export const ARCHIDEKT_MAX_BYTES = 6 * 1024 * 1024;
const HEADERS = { accept: "application/json", "user-agent": "the-99 (+https://the-99.dev)" };

export type ArchidektAnswer =
  | { kind: "deck"; deck: ArchidektDeck }
  /** Private or deleted: they give the same answer for both. */
  | { kind: "cantOpen" }
  | { kind: "noAnswer" };

const isJson = (res: Response) => (res.headers.get("content-type") ?? "").includes("json");

/** The body, or null once it passes the cap. */
async function readCapped(res: Response): Promise<string | null> {
  if (!res.body) return "";
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let size = 0;
  let out = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return out + decoder.decode();
    size += value.byteLength;
    if (size > ARCHIDEKT_MAX_BYTES) {
      await reader.cancel();
      return null;
    }
    out += decoder.decode(value, { stream: true });
  }
}

function failed(tag: "refused" | "shape" | "down", why: string): ArchidektAnswer {
  console.warn(`[archidekt] ${tag}: ${why}`);
  reportSurvived(`deck.archidekt-${tag}`, new Error(why));
  return { kind: "noAnswer" };
}

export async function fetchArchidektDeck(deckId: string): Promise<ArchidektAnswer> {
  if (!/^\d{1,12}$/.test(deckId)) return { kind: "cantOpen" };
  let body: string | null;
  try {
    const res = await fetch(`https://archidekt.com/api/decks/${deckId}/`, {
      headers: HEADERS,
      cache: "no-store",
      redirect: "manual",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (res.status === 404 || res.status === 410 || res.status === 401) return { kind: "cantOpen" };
    // Their API's own 403 is JSON and about the deck. A page of HTML is a wall in front of the site, and about us.
    if (res.status === 403 && isJson(res)) return { kind: "cantOpen" };
    if (res.status >= 500) return failed("down", `status ${res.status}`);
    if (res.status !== 200) return failed("refused", `status ${res.status}`);
    body = await readCapped(res);
  } catch (error) {
    return failed("down", error instanceof Error ? error.name : "unknown");
  }
  if (body === null) return failed("shape", "too large");
  let json: unknown;
  try {
    json = JSON.parse(body);
  } catch {
    return failed("shape", "not JSON");
  }
  if (typeof json === "object" && json !== null && (json as { private?: unknown }).private === true) return { kind: "cantOpen" };
  const deck = parseArchidektDeck(json);
  return deck ? { kind: "deck", deck } : failed("shape", "not a deck");
}
