/** After a finished sentence or a card mark: JSON punctuation to the end, at least one bracket among it. */
const JSON_TAIL = /(^|[.!?][)'\u2019\u201d]*)(["\s,:[{]*[\]}]["\s,:[\]{}]*)$/;

/**
 * A line without the reply's own JSON at its end ("draining the table.}]},"). The model at times closes the list inside the
 * string: 3 of 493 stored Overviews on 2026-12-27, all in the Backup line, a bare string that ends one. Read only after the last
 * `[[mark]]`, whose own brackets and name ("[[Ach! Hans, Run!]]") are never the tail.
 */
export function withoutJsonTail(text: string): string {
  const from = /^[\s\S]*\[\[[^[\]]+\]\]/.exec(text)?.[0].length ?? 0;
  const cut = text.slice(0, from) + text.slice(from).replace(JSON_TAIL, "$1");
  // A quotation the sentence opened keeps its closing mark.
  return cut !== text && (cut.match(/"/g)?.length ?? 0) % 2 === 1 ? `${cut}"` : cut;
}
