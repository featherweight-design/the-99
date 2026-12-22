/**
 * Read-back chips (guided build v2, decision 9, 2026-12-20): what a player's typed words ask of a deck builder, read back as
 * chips before any credit is spent. PURE: the shape shared with the design thread's canvas, the labels code writes, and the
 * resolution of a model's raw reading into rules that name only catalog things (oracle ids, set codes, creature types).
 *
 * HARD rules are limits code enforces on the pool (only these sets, keep this card, never this card). SOFT rules go to the
 * model as leanings (fewer lands, a theme, a style, a card wanted). The player can remove any chip; a removed chip reaches the
 * prompt as "ignore this ask". Only a theme's or a style's label is the model's text, trimmed; every other label is written
 * here from catalog names.
 */

export type WordsRule =
  | { kind: "sets"; setCodes: string[]; name: string }
  | { kind: "keep"; oracleId: string; name: string }
  | { kind: "avoid"; oracleId: string; name: string }
  | { kind: "lands"; lean: "fewer" | "more" }
  /** `type`: the catalog creature type the theme names, when it names one (the pool's theme cards come from it). */
  | { kind: "theme"; text: string; type?: string }
  | { kind: "style"; text: string }
  | { kind: "want"; oracleId: string; name: string }
  /** Another of the player's decks the words let the build take cards from: its copies are free to this build (Hugh, 2026-12-22). */
  | { kind: "pull"; deckId: string; name: string };

export type WordsChip = { id: string; hard: boolean; rule: WordsRule; label: string };

/** `wordsKey`: the trimmed words' hash, so the server knows a read still matches the text it is given. */
export type WordsRead = { wordsKey: string; chips: WordsChip[] };

/** Chips drawn at most: past this the rest of the words still reach the model as soft text. */
export const WORDS_CHIPS_MAX = 6;
/** A theme's or style's label at most, in characters (the model's own words). */
export const FREE_LABEL_MAX = 32;

/** The model's raw reading: names and phrases as the words say them, nothing resolved. */
export type RawReading = {
  sets: string[];
  keep: string[];
  avoid: string[];
  want: string[];
  lands: "fewer" | "more" | null;
  themes: string[];
  styles: string[];
  /** Other decks of the player's, by name as the words say it, that the build may take cards from. */
  pull: string[];
};

/** What resolution needs from the catalog, read by the caller (`read.ts`), so this stays pure. */
export type Lookups = {
  /** A card name (any case, or its front face) to the card, when it is a card at all. */
  card: (name: string) => { oracleId: string; name: string; legal: boolean; onIdentity: boolean } | null;
  /** A set phrase to the set codes it names and the shortest of their names; null when it names none. */
  sets: (phrase: string) => { codes: string[]; name: string } | null;
  /** A word or phrase to the creature type it names, when it names one. */
  creatureType: (text: string) => string | null;
  /** A deck phrase to one of the player's own decks, when it names exactly one. */
  deck: (phrase: string) => { id: string; name: string } | null;
};

const HARD = new Set<WordsRule["kind"]>(["sets", "keep", "avoid", "pull"]);
const trimLabel = (text: string) => {
  const t = text.replace(/\s+/g, " ").trim();
  return t.length <= FREE_LABEL_MAX ? t : `${t.slice(0, FREE_LABEL_MAX - 1).trimEnd()}…`;
};
const upperFirst = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

export function labelOf(rule: WordsRule): string {
  switch (rule.kind) {
    case "sets": return `Only ${rule.name} sets`;
    case "keep": return `Keep ${rule.name}`;
    case "avoid": return `No ${rule.name}`;
    case "want": return `Wants ${rule.name}`;
    case "pull": return `${rule.name} cards are free`;
    case "lands": return rule.lean === "fewer" ? "Fewer lands" : "More lands";
    case "theme": return upperFirst(trimLabel(rule.text));
    case "style": return upperFirst(trimLabel(rule.text));
  }
}

const keyOf = (r: WordsRule): string => {
  switch (r.kind) {
    case "sets": return `sets:${[...r.setCodes].sort().join(",")}`;
    case "keep": case "avoid": case "want": return `card:${r.oracleId}`;
    case "lands": return "lands";
    case "pull": return `pull:${r.deckId}`;
    case "theme": return `theme:${(r.type ?? r.text).toLowerCase()}`;
    case "style": return `style:${r.text.toLowerCase()}`;
  }
};

/**
 * The reading as chips. A card that is not a card, not Commander-legal or off the commanders' colours is dropped before it
 * is drawn. A card named twice keeps its strongest ask (avoid over keep over want: the player turning a card down wins). A
 * tagged card is a want unless the words keep or avoid it. Hard chips come first; past `WORDS_CHIPS_MAX`, soft chips go first. Pull chips are
 * never drawn, so they ride after the drawn ones, outside that cap (as many again at most).
 */
export function resolveReading(raw: RawReading, taggedIds: readonly { oracleId: string; name: string }[], look: Lookups): WordsChip[] {
  const rules: WordsRule[] = [];
  for (const phrase of raw.sets) {
    const s = look.sets(phrase);
    if (s) rules.push({ kind: "sets", setCodes: s.codes, name: s.name });
  }
  const cards = new Map<string, WordsRule>();
  const rank = { avoid: 3, keep: 2, want: 1 } as const;
  const card = (kind: "keep" | "avoid" | "want", oracleId: string, name: string) => {
    const had = cards.get(oracleId);
    if (!had || rank[kind] > rank[had.kind as keyof typeof rank]) cards.set(oracleId, { kind, oracleId, name });
  };
  for (const kind of ["avoid", "keep", "want"] as const) {
    for (const n of raw[kind]) {
      const c = look.card(n);
      if (c && c.legal && c.onIdentity) card(kind, c.oracleId, c.name);
    }
  }
  for (const t of taggedIds) {
    const c = look.card(t.name);
    if (c && c.oracleId === t.oracleId && c.legal && c.onIdentity) card("want", c.oracleId, c.name);
  }
  rules.push(...[...cards.values()].sort((a, b) => rank[b.kind as keyof typeof rank] - rank[a.kind as keyof typeof rank]));
  if (raw.lands) rules.push({ kind: "lands", lean: raw.lands });
  for (const text of raw.themes) {
    const type = look.creatureType(text);
    rules.push(type ? { kind: "theme", text, type } : { kind: "theme", text });
  }
  for (const text of raw.styles) rules.push({ kind: "style", text });
  for (const phrase of raw.pull) {
    const d = look.deck(phrase);
    if (d) rules.push({ kind: "pull", deckId: d.id, name: d.name });
  }

  const seen = new Set<string>();
  const unique = rules.filter((r) => { const k = keyOf(r); if (seen.has(k)) return false; seen.add(k); return true; });
  // A pull chip is never drawn (the sheet's box shows it), so it takes none of the drawn chips' places.
  const hard = unique.filter((r) => HARD.has(r.kind) && r.kind !== "pull");
  const soft = unique.filter((r) => !HARD.has(r.kind));
  const pull = unique.filter((r) => r.kind === "pull");
  return [...[...hard, ...soft].slice(0, WORDS_CHIPS_MAX), ...pull.slice(0, WORDS_CHIPS_MAX)].map((rule) => ({ id: keyOf(rule), hard: HARD.has(rule.kind), rule, label: labelOf(rule) }));
}

/** The chips a run acts on: the read's, less the ones the player removed. */
export const liveChips = (read: WordsRead | null, removed: readonly string[]): WordsChip[] =>
  (read?.chips ?? []).filter((c) => !removed.includes(c.id));
