/**
 * Admin › Lore M3 (readiness clarification 5): a set guessed from a Magic Story post's title, to prefill its set picker.
 * The longest set name the title contains wins, so "Kamigawa: Titanbreach | Episode 1" picks Kamigawa: Titanbreach over a
 * shorter "Kamigawa". Case and curly quotes are ignored. Null when no name fits; the admin always confirms the pick.
 */
export type SetName = { code: string; name: string };

const fold = (s: string) => s.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[’‘]/g, "'").toLowerCase();

export function guessSet(title: string, sets: readonly SetName[]): string | null {
  const t = fold(title);
  let best: { code: string; len: number } | null = null;
  for (const s of sets) {
    const n = fold(s.name);
    if (n.length < 4 || !t.includes(n)) continue;
    if (!best || n.length > best.len) best = { code: s.code, len: n.length };
  }
  return best?.code ?? null;
}
