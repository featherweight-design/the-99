import { castFaceText } from "../cards/facet";
import { sourceProduces } from "../mana/supply";
import type { CardRef, ComboLive, ComboNeedKind, ComboRef } from "../profile/types";

/**
 * Whether a held two-card combo can go off in THIS deck, read from its Spellbook Needs line
 * (`notablePrerequisites`). Handoff `design/design_handoff_the99_combo_needs` (N1, N2; READINESS G1–G4).
 *
 * Spellbook's own bracket estimator counts a Needs line as one more "arguable" piece. The 99 checks the
 * three shapes a decklist can answer and leaves every other line counting, as it did before:
 *
 * - "Creatures (or Nonland permanents) you control can tap to produce at least {N}": a card of that kind
 *   in the deck whose own ability adds mana (`sourceProduces`, `tapsForMana`).
 * - "You have a way to give X lifelink" / "X has lifelink": a card that grants lifelink to another creature.
 * - "You have a way to gain life": a card that gains life.
 *
 * MET MEANS ONE CARD OF THE KIND (G2). The amount (`{2}`) and the colour are not checked: a deck with one
 * mana creature and a land to spare is the honest reading, and a stricter test would under-count real
 * combos. A combo's own pieces never meet a lifelink or life-gain need (Exquisite Blood's "you gain that
 * much life" is the loop itself, not its starter); they may meet a mana need. Commanders count.
 *
 * A line about the two pieces themselves (summoning sickness, counters or an attachment on a piece) is
 * no need at all. Any other line is "can't check", and counts.
 */

/** What a profile card carries that the checks read. */
export type NeedCard = {
  oracleId: string;
  name: string;
  typeLine: string;
  oracleText: string | null;
  keywords: readonly string[];
  layout: string;
};

type Need =
  | { kind: "mana"; scope: "creatures" | "nonland" }
  | { kind: "lifelink"; subject: string | null }
  | { kind: "gainLife" };

type Line = { trivial: true } | { trivial: false; need: Need | null };

const MANA = /^(creatures|nonland permanents) you control can tap to produce at least (?:\{[^}]+\})+\.?$/i;
const GIVE_LIFELINK = /^you have a way to give (.+?) lifelink\.?$/i;
const HAS_LIFELINK = /^(.+?) has lifelink\.?$/i;
const GAIN_LIFE = /^you have a way to gain life\.?$/i;

/** The ways a piece is named in a line: the full name, the part before a comma, and each face. */
function pieceNames(pieces: readonly CardRef[]): string[] {
  const out = new Set<string>();
  for (const p of pieces) {
    for (const face of p.name.split(" // ")) {
      out.add(face.trim().toLowerCase());
      out.add(face.split(",")[0].trim().toLowerCase());
    }
  }
  return [...out].filter((n) => n.length > 0);
}

/** One Needs line, read. Exported for the tests. */
export function readNeedLine(line: string, pieces: readonly CardRef[]): Line {
  const text = line.trim();
  const lower = text.toLowerCase();
  if (/summoning sickness|didn['’]t enter this turn/i.test(text)) return { trivial: true };
  const names = pieceNames(pieces);
  const gl = text.match(GIVE_LIFELINK) ?? text.match(HAS_LIFELINK);
  if (gl) return { trivial: false, need: { kind: "lifelink", subject: gl[1].trim() } };
  // About the pieces themselves: "Walking Ballista has at least two +1/+1 counters on it", "Curiosity
  // attached to Niv-Mizzet", "Deadeye Navigator paired with …".
  if (names.some((n) => lower.startsWith(n + " ") || lower.includes("attached to " + n) || lower.includes("paired with " + n))) {
    return { trivial: true };
  }
  const mana = text.match(MANA);
  if (mana) return { trivial: false, need: { kind: "mana", scope: mana[1].toLowerCase() === "creatures" ? "creatures" : "nonland" } };
  if (GAIN_LIFE.test(text)) return { trivial: false, need: { kind: "gainLife" } };
  return { trivial: false, need: null };
}

const GRANTS_LIFELINK =
  /\b(equipped|enchanted|target|another|other|each|all)\b[^.]*\b(creatures?|permanents?)\b[^.]*\b(has|have|gains?)\b[^.]*\blifelink\b|\bcreatures you control\b[^.]*\b(have|gain)\b[^.]*\blifelink\b/i;
const GAINS_LIFE = /\b(?:you|its controller|that player|each player) gains? (?:\d+|x|that much|an amount|life equal)|\bgains? \d+ life\b|\bgain (?:\d+|x) life\b/i;

function textOf(c: NeedCard): string {
  return castFaceText(c.oracleText, c.layout) ?? "";
}

function hasLifelink(c: NeedCard): boolean {
  return c.keywords.some((k) => k.toLowerCase() === "lifelink");
}

function meets(need: Need, c: NeedCard, deckColors: readonly string[]): boolean {
  const front = c.typeLine.split(" // ")[0];
  if (need.kind === "mana") {
    if (/\bland\b/i.test(front) && !/\bcreature\b/i.test(front)) return false;
    if (/\b(instant|sorcery)\b/i.test(front)) return false;
    if (need.scope === "creatures" && !/\bcreature\b/i.test(front)) return false;
    return sourceProduces(c, ["tapsForMana"], deckColors).length > 0;
  }
  const text = textOf(c);
  if (need.kind === "lifelink") return GRANTS_LIFELINK.test(text);
  return GAINS_LIFE.test(text) || hasLifelink(c);
}

/**
 * The reading of one combo against the deck's cards (commanders included). Several checked needs:
 * missing wins over can't check, which wins over met (G4).
 */
export function comboLive(
  combo: Pick<ComboRef, "cards" | "notablePrerequisites">,
  cards: readonly NeedCard[],
  deckColors: readonly string[],
): ComboLive {
  const lines = (combo.notablePrerequisites ?? "").split("\n").map((l) => l.trim()).filter((l) => l.length > 0);
  const pieceIds = new Set(combo.cards.map((c) => c.oracleId));
  let unchecked = false;
  let met: { need: ComboNeedKind; cards: CardRef[] } | null = null;
  for (const line of lines) {
    const read = readNeedLine(line, combo.cards);
    if (read.trivial) continue;
    if (!read.need) {
      unchecked = true;
      continue;
    }
    const need = read.need;
    const pool = need.kind === "mana" ? cards : cards.filter((c) => !pieceIds.has(c.oracleId));
    const by = pool.filter((c) => meets(need, c, deckColors));
    if (by.length === 0) {
      return { state: "missing", need: need.kind, subject: need.kind === "lifelink" ? need.subject : null };
    }
    met ??= { need: need.kind, cards: [...new Map(by.map((c) => [c.oracleId, { oracleId: c.oracleId, name: c.name }])).values()] };
  }
  if (unchecked) return { state: "unchecked" };
  if (met) return { state: "met", need: met.need, cards: met.cards };
  return { state: "sure" };
}

/** Splits the held combos into those that count and those that cannot go off here, each with its reading. */
export function readCombos(
  combos: readonly ComboRef[],
  cards: readonly NeedCard[],
  deckColors: readonly string[],
): { counted: ComboRef[]; notLive: ComboRef[] } {
  const counted: ComboRef[] = [];
  const notLive: ComboRef[] = [];
  for (const combo of combos) {
    const live = comboLive(combo, cards, deckColors);
    (live.state === "missing" ? notLive : counted).push({ ...combo, live });
  }
  return { counted, notLive };
}
