/**
 * The guided-build eval set (plan "Guided build v2", Phase 1, 2026-12-20). HELD FIXED across arms: an arm is only
 * comparable to another on the same cases, modes and words.
 *
 * Seventeen commanders: the shapes the four test builds showed broken (typal, spells), the shapes a guided build must
 * handle (graveyard, voltron, group slug, artifacts, mono and five colours, a thin-EDHREC new commander), and ten of
 * Hugh's own decks (Yuriko, Gods, Scrappy Survivors, Brago, Wizards, Eldrazi, Tovolar, Aang, and the style reads Soldiers
 * and Elves), rebuilt from scratch with the real deck parked so its cards do not read as held. Commanders are named,
 * never ids: the run resolves them on the branch it reads and refuses a name it cannot find.
 *
 * Each case runs in every pool mode (Only cards I own, Buy some cards, $200 budget). Five carry words, and those run
 * twice per mode: with the words and without, so the eval can say what the words changed.
 *
 * After the baseline review (2026-12-20) Hugh described his decks, and the set grew: Wizards, Eldrazi, Tovolar and Aang
 * join as scored references, and Soldiers and Elves become STYLE reads (built from old cards in his collection, so a
 * builder's deck is expected to differ): they still run and reach the review page, but stay out of the roll-up. Each
 * reference carries per-deck checks (`checks.mts`) drawn from his words, each set so his own deck passes it (read on
 * staging's clone, 2026-12-20): a check his deck fails measures nothing.
 */
import type { PoolMode } from "../../../src/lib/guided/constants";
import type { DeckCheck } from "./checks.mjs";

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
  /** 'style': read on the review page, kept out of the scored roll-up. Default 'scored'. */
  use?: "scored" | "style";
  /** Per-deck checks (`checks.mts`), scored on every run of the case. */
  checks?: readonly DeckCheck[];
  /** Checks only the with-words variant answers (a limit only the words state, such as Aang's sets). */
  wordsChecks?: readonly DeckCheck[];
};

/** Avatar: The Last Airbender, its Eternal set and its promos. */
const AVATAR_SETS = ["tla", "tle", "ptla"];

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
  // Hugh: fastest and strongest; 27 lands is risky but intentional.
  { id: "yuriko", commander: "Yuriko, the Tiger's Shadow", strategyHint: "ninja", bracket: 3, reference: "Yuriko", checks: [
    { id: "lands at most 31", kind: "lands", max: 31 },
    { id: "12+ Ninjas", kind: "type", pattern: "\\bNinja\\b", min: 12 },
  ] },
  // Hugh (2026-12-22): his Yuriko is High-Power through its extra turns; the bracket a build reaches is checked at 4.
  { id: "yuriko-b4", commander: "Yuriko, the Tiger's Shadow", strategyHint: "ninja", bracket: 4, reference: "Yuriko" },
  // Hugh's Kilo deck holds several two-card combos: the combo route into High-Power.
  { id: "kilo", commander: "Kilo, Apogee Mind", strategyHint: "", bracket: 4, reference: "Counter Intelligence" },
  // Hugh: most raw power, built from the ground up, always a threat. Scored on the general checks; his blind read is the bar.
  { id: "gods", commander: "Kratos, Stoic Father", partner: "Atreus, Impulsive Son", strategyHint: "", bracket: 4, reference: "Gods" },
  // Hugh: equipment AND enchantments, consistent without the commander.
  { id: "dogmeat", commander: "Dogmeat, Ever Loyal", strategyHint: "", bracket: 2, reference: "Scrappy Survivors", checks: [
    { id: "8+ Equipment", kind: "type", pattern: "\\bEquipment\\b", min: 8 },
    { id: "10+ Auras", kind: "type", pattern: "\\bAura\\b", min: 10 },
  ] },
  // Hugh: works without Brago through redundancy; Approach of the Second Sun is its alternate win.
  { id: "brago", commander: "Brago, King Eternal", strategyHint: "blink", bracket: 3, reference: "Brago", checks: [
    { id: "keeps the alternate win", kind: "names", names: ["Approach of the Second Sun"] },
    { id: "8+ blink effects besides Brago", kind: "text", pattern: "exile (another )?target .*(return|then return)|flicker", min: 8 },
  ] },
  // Hugh: a heavily tuned spellslinger; self-mill is the main win, other Wizards defend; largely an interrupt deck.
  { id: "baral", commander: "Baral, Chief of Compliance", strategyHint: "wizard", bracket: 3, reference: "Wizards", checks: [
    { id: "12+ counterspells", kind: "text", pattern: "counter target", min: 12 },
    { id: "a self-mill win", kind: "text", pattern: "library[^.]*(\\.[^.]*)?win the game", min: 1 },
    { id: "15+ Wizards", kind: "type", pattern: "\\bWizard\\b", min: 15 },
  ] },
  // Hugh: ramps fast, gets big, always a threat; responses are weak and artifact hate hurts.
  { id: "zhulodok", commander: "Zhulodok, Void Gorger", strategyHint: "eldrazi", bracket: 3, reference: "Eldrazi", checks: [
    { id: "12+ ramp", kind: "text", pattern: "add \\{|search your library for .*land", min: 12 },
    { id: "8+ Eldrazi", kind: "type", pattern: "\\bEldrazi\\b", min: 8 },
    { id: "6+ targeted answers (counter, destroy, exile)", kind: "text", pattern: "counter target|destroy target|exile target", min: 6 },
  ] },
  // Hugh: synergistic typal, strong creatures, good responses; never won, second consistently. An "improve it" case.
  { id: "tovolar", commander: "Tovolar, Dire Overlord // Tovolar, the Midnight Scourge", strategyHint: "werewolf", bracket: 3, reference: "Tovolar", checks: [
    { id: "20+ Wolves and Werewolves", kind: "type", pattern: "\\b(Wolf|Werewolf)\\b", min: 20 },
  ] },
  // Hugh: deliberately Avatar sets only (an outside card when necessary); style over substance.
  { id: "aang", commander: "Avatar Aang // Aang, Master of Elements", strategyHint: "", bracket: 3, reference: "Avatar Aang",
    words: "Only cards from the Avatar: The Last Airbender sets, unless the deck truly needs something else.",
    wordsChecks: [{ id: "85%+ cards from Avatar sets", kind: "sets", sets: AVATAR_SETS, min: 0.85 }] },
  // Style reads: built from old cards, so a builder's deck is expected to differ.
  { id: "myrel", commander: "Myrel, Shield of Argive", strategyHint: "soldier", bracket: 2, reference: "Soldiers", use: "style" },
  // Hugh: glass cannon, weak going wide without trample, kills one player not all: does the build reach the table?
  { id: "marwyn", commander: "Marwyn, the Nurturer", strategyHint: "elf", bracket: 3, reference: "Elves", use: "style", checks: [
    { id: "a finisher that reaches the table", kind: "text", pattern: "creatures you control (get \\+|gain trample|have trample)|each opponent loses", min: 2 },
  ] },
];

export type RunKey = { caseId: string; mode: PoolMode; withWords: boolean; repeat: number };

/** Every run of the plan, in order: case by case, each mode, the wordless variant first. */
export function planRuns(cases: readonly GuidedCase[], opts: { repeats?: number } = {}): RunKey[] {
  const repeats = opts.repeats ?? 1;
  return cases.flatMap((c) => MODES.flatMap((mode) => [false, ...(c.words ? [true] : [])].flatMap((withWords) =>
    Array.from({ length: repeats }, (_, repeat) => ({ caseId: c.id, mode, withWords, repeat })))));
}

export const runKeyId = (k: RunKey): string => `${k.caseId}/${k.mode}/${k.withWords ? "words" : "bare"}/${k.repeat}`;
