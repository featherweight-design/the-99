/**
 * The one form a TYPED card name and a printed one are compared in. A phone's keyboard writes a curly apostrophe by
 * default ("Thassa’s Oracle") and nobody types the accents in "Andúril" or "Barad-dûr", while the catalog holds a
 * straight apostrophe and the accents. Both sides of a comparison go through here, never one.
 *
 * Only Latin combining marks are dropped (U+0300 to U+036F), then the text is recomposed: a Japanese flavor name keeps
 * the marks that make it a different syllable. No two catalog names fold to one form (checked on 36,057, 2026-12-24).
 */
export function foldName(name: string): string {
  const lower = name.toLowerCase();
  // Nearly every name is plain ASCII, and the lists that call this per row hold thousands.
  if (/^[\x00-\x7f]*$/.test(lower)) return lower;
  return straightQuotes(lower)
    .replace(/æ/g, "ae")
    .replace(/œ/g, "oe")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .normalize("NFC");
}

/** Curly quotes and apostrophes as the catalog writes them, the case and accents kept. */
export function straightQuotes(text: string): string {
  return text.replace(/[\u2018\u2019\u02bc\u00b4`]/g, "'").replace(/[\u201c\u201d]/g, '"');
}

/** What a search box holds, ready to look for inside `foldName(name)`. */
export function foldQuery(query: string): string {
  return foldName(query.trim());
}
