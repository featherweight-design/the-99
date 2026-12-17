// The rules a per-deck card tag's words follow (handoff `design_handoff_the99_card_tags`, T4). Pure, so the server
// action and the client's optimistic state agree on one spelling before the reply.

/** The longest tag, in characters (T4). The table's check constraint holds the same number. */
export const TAG_MAX = 24;

/**
 * The tag as stored: control characters dropped, runs of whitespace made one space, ends trimmed. `null` when nothing
 * is left or it runs past `TAG_MAX` characters (counted as the database counts them, by code point).
 */
export function normalizeTag(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  // Whitespace first (tab and newline are control characters too, and must become a space, not vanish).
  const tag = raw.replace(/\s+/g, " ").replace(/[\u0000-\u001f\u007f]/g, "").trim();
  if (tag.length === 0 || [...tag].length > TAG_MAX) return null;
  return tag;
}

/** Case-blind identity: Stax and stax are one tag (T4). */
export const tagKey = (tag: string) => tag.toLowerCase();

/**
 * The spelling a typed tag takes: an existing tag that matches it case-blind wins, this deck's first, then the reader's
 * other decks' (R2 X2), so Ramp stays Ramp everywhere. Otherwise the words as typed.
 */
export function canonicalTag(tag: string, here: Iterable<string>, elsewhere: Iterable<string> = []): string {
  const key = tagKey(tag);
  for (const t of here) if (tagKey(t) === key) return t;
  for (const t of elsewhere) if (tagKey(t) === key) return t;
  return tag;
}
