// Where the read-back of the player's words stands on a builder's confirm step (guided build addendum D9). Client-safe: the
// rules and labels are `rules.ts`; the read itself is the server-only `read.ts`.
import type { WordsRead } from "./rules";

export type WordsReadState =
  /** No words, or nothing read yet: nothing is drawn. */
  | { at: "idle" }
  | { at: "reading" }
  /** `removed` holds chip ids the player took off; they stay listed under the rows with Put back until the sheet closes. */
  | { at: "read"; read: WordsRead; removed: readonly string[] }
  | { at: "failed" }
  /** Past the day's read limit: no read, the words go in as soft text. */
  | { at: "skipped" };
