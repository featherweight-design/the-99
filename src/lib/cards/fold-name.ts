/**
 * The one form a TYPED card name and a printed one are compared in. A phone's keyboard writes a curly apostrophe by
 * default ("Thassa’s Oracle") and nobody types the accents in "Andúril" or "Barad-dûr", while the catalog holds a
 * straight apostrophe and the accents. Both sides of a comparison go through here, never one.
 *
 * Only Latin combining marks are dropped (U+0300 to U+036F), then the text is recomposed: a Japanese flavor name keeps
 * the marks that make it a different syllable. No two catalog names fold to one form (checked on 36,057, 2026-12-24).
 */
export function foldName(name: string): string {
  const lower = straightQuotes(name.toLowerCase());
  // Nearly every name is plain ASCII, and the lists that call this per row hold thousands.
  if (/^[\x00-\x7f]*$/.test(lower)) return lower;
  return lower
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

/**
 * Where `query` sits in `text` as drawn, every match in order: what a search row colors. Found in the folded text and
 * mapped back letter by letter, because a fold can change the length ("Æther" is "aether").
 */
export function matchRanges(text: string, query: string): [number, number][] {
  const q = foldQuery(query);
  if (q === "") return [];
  let folded = "";
  // For each folded letter, the printed letter it came from.
  const from: number[] = [];
  for (let i = 0; i < text.length; i++) {
    const f = foldName(text[i]);
    folded += f;
    for (let k = 0; k < f.length; k++) from.push(i);
  }
  const ranges: [number, number][] = [];
  for (let at = folded.indexOf(q); at >= 0; at = folded.indexOf(q, at + q.length)) {
    ranges.push([from[at], from[at + q.length - 1] + 1]);
  }
  return ranges;
}
