/**
 * The guided-build eval set (plan "Guided build v2", Phase 1, 2026-12-20). HELD FIXED across arms: an arm is only
 * comparable to another on the same cases, modes and words.
 *
 * Twelve commanders: the shapes the four test builds showed broken (typal, spells), the shapes a guided build must
 * handle (graveyard, voltron, group slug, artifacts, mono and five colours, a thin-EDHREC new commander), and Hugh's
 * five reference decks (Yuriko, Gods, Scrappy Survivors, Brago, Soldiers), rebuilt from scratch with the real deck
 * parked so its cards do not read as held. Commanders are named, never ids: the run resolves them on the branch it
 * reads and refuses a name it cannot find.
 *
 * Each case runs in every pool mode (Only cards I own, Buy some cards, $200 budget). Four carry words, and those run
 * twice per mode: with the words and without, so the eval can say what the words changed.
 */
import type { PoolMode } from "../../../src/lib/guided/constants";

export type GuidedCase = {
  id: string;
  commander: string;
  partner?: string;
  /** Picks the offered strategy whose key or label contains this, else the first offered. */
  strategyHint: string;
  bracket: 2 | 3 | 4;
  /** Typed words, for the with-words variant. */
  words?: string;
  /** The reference deck's name on the cloned account: parked for the case, read back for the review page. */
  reference?: string;
};

export const BUDGET_CENTS = 20_000;
export const MODES: readonly PoolMode[] = ["owned", "cap", "budget"];

export const CASES: readonly GuidedCase[] = [
  { id: "thranduil", commander: "Thranduil, the Elvenking", strategyHint: "elf", bracket: 4, words: "Elves that die and come back. Put Elves in the graveyard and get value when they return." },
  { id: "darigaaz", commander: "Darigaaz, the Igniter", strategyHint: "spell", bracket: 4, words: "Burn the table with instants and sorceries; keep Darigaaz safe." },
  { id: "meren", commander: "Meren of Clan Nel Toth", strategyHint: "graveyard", bracket: 3 },
  { id: "light-paws", commander: "Light-Paws, Emperor's Voice", strategyHint: "aura", bracket: 3, words: "Voltron with Auras. Protect the cat, then swing." },
  { id: "kaervek", commander: "Kaervek the Merciless", strategyHint: "burn", bracket: 3 },
  { id: "urza", commander: "Urza, Lord High Artificer", strategyHint: "artifact", bracket: 4 },
  { id: "jodah", commander: "Jodah, the Unifier", strategyHint: "legend", bracket: 3, words: "Five-colour legends matter; mostly legendary creatures with good mana." },
  { id: "yuriko", commander: "Yuriko, the Tiger's Shadow", strategyHint: "ninja", bracket: 3, reference: "Yuriko" },
  { id: "gods", commander: "Kratos, Stoic Father", partner: "Atreus, Impulsive Son", strategyHint: "", bracket: 4, reference: "Gods" },
  { id: "dogmeat", commander: "Dogmeat, Ever Loyal", strategyHint: "", bracket: 2, reference: "Scrappy Survivors" },
  { id: "brago", commander: "Brago, King Eternal", strategyHint: "blink", bracket: 3, reference: "Brago" },
  { id: "myrel", commander: "Myrel, Shield of Argive", strategyHint: "soldier", bracket: 2, reference: "Soldiers" },
];

export type RunKey = { caseId: string; mode: PoolMode; withWords: boolean; repeat: number };

/** Every run of the plan, in order: case by case, each mode, the wordless variant first. */
export function planRuns(cases: readonly GuidedCase[], opts: { repeats?: number } = {}): RunKey[] {
  const repeats = opts.repeats ?? 1;
  return cases.flatMap((c) => MODES.flatMap((mode) => [false, ...(c.words ? [true] : [])].flatMap((withWords) =>
    Array.from({ length: repeats }, (_, repeat) => ({ caseId: c.id, mode, withWords, repeat })))));
}

export const runKeyId = (k: RunKey): string => `${k.caseId}/${k.mode}/${k.withWords ? "words" : "bare"}/${k.repeat}`;
