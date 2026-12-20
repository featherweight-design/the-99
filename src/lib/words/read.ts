// Words read back (guided build v2, decision 9): what a small call understood in the player's own words, as removable chips, before
// any credits are spent. One shape for every builder that takes words (the guided build first; Suggested Changes and Upgrade this
// precon later). Hard rules become code filters; soft ones go to the model. Code writes every label from its rule, except a theme's or
// a style's, which is the model's own short text.

export type WordsRule =
  | { kind: "sets"; setCodes: readonly string[] }
  | { kind: "keep"; oracleId: string }
  | { kind: "avoid"; oracleId: string }
  | { kind: "lands"; lean: "fewer" | "more" }
  | { kind: "theme"; text: string }
  | { kind: "style"; text: string }
  | { kind: "want"; oracleId: string };

export type WordsChip = { id: string; hard: boolean; rule: WordsRule; label: string };

/** `wordsKey` is a hash of the trimmed words, so a read is never applied to words that changed after it. */
export type WordsRead = { wordsKey: string; chips: readonly WordsChip[] };

/** Where the read stands on the confirm step. `idle`: no words, nothing drawn. */
export type WordsReadState =
  | { at: "idle" }
  | { at: "reading" }
  | { at: "read"; read: WordsRead; removed: readonly string[] }
  | { at: "failed" }
  /** Past the day's read cap (the note call's `noteCallAllowed`): no read, the words go in as soft text. */
  | { at: "skipped" };

/** The most chips a read draws; past it, the rest of the words still reach the model as soft text. */
export const WORDS_CHIPS_MAX = 6;
