import { BRACKET_NAMES } from "../../copy/deck-analysis";
import { suggestedChangesV2Copy } from "../../copy/suggested-changes-v2";
import type { Bracket } from "../../profile/types";
import type { CheckedSynopsis } from "../../synopsis/types";
import type { BracketChoice } from "./bracket-aim";
import { newInDaysLeft } from "../../decks/new-in-days";
import { formatTag, plainText, tagCount } from "../../decks/notes-body";
import { countCharacters } from "../../text/count-characters";
import { NOTES_TAGS_MAX } from "../limits";

/**
 * Suggested changes v2's intake (plan 2026-10-27, UI PR 5; the handoff's Intake board), the parts that are arithmetic.
 * Pure and client-safe: the "What we noticed" chips, the Bracket card's choices, and the usual-time band.
 */

const copy = suggestedChangesV2Copy.intake;

/** One mix role as the deck page counts it (`roleCounterFor`) against its cell (`recommendedMix`). */
export type NoticedRole = { role: string; label: string; have: number; target: number; advisory: boolean };

export type NoticedFacts = {
  roles: readonly NoticedRole[];
  /** The deck's focus, each strategy named as the app names it (`strategyName`); empty with none. */
  focuses: readonly string[];
  /** The newest dated game note, in plain text; null when no game carries one. */
  game: { note: string; date: string } | null;
  /** New cards for your decks (G1, G2): the newest set in its 30-day window, with the cards Consider's New in shelf holds
   *  for this deck that the deck does not (EDHREC's order). Empty cards still offer the chip: the run reads the set. */
  newSet?: { name: string; cards: readonly { oracleId: string; name: string }[] } | null;
};

export type NoticedChip = {
  /** Stable per source, so React keeps a chip's identity as the facts move. */
  id: string;
  kind: "role" | "focus" | "game" | "new";
  /** The chip's words, and its quieter figure after the `·` when it has one. */
  text: string;
  meta: string | null;
  /** What a tap appends to the request. A chip tracks this sentence and no other. */
  sentence: string;
};

/** The longest game note a chip quotes before it is clipped: a chip appends a sentence, not a whole game write-up. */
export const GAME_NOTE_MAX = 120;

function clip(text: string, max: number): string {
  const chars = [...text.trim().replace(/\s+/g, " ")];
  return chars.length <= max ? chars.join("") : `${chars.slice(0, max - 1).join("").trimEnd()}…`;
}

/** How many cards the New in chip's sentence names by tag; the rest are counted ("and 5 more"). */
export const NEW_SET_TAGS = 3;

/**
 * Up to four chips, in the handoff's order: the worst role gap, the new set while it is new (New cards for your decks
 * G1), the focus (a chip for each of two), the newest game note, the second role gap (README item 2; plan H5); the ones past the fourth are
 * left out when more have something to say. A role gap is a role whose target is above what the deck holds; the land cell is advisory
 * (a range, not a finish line, `MixCell.advisory`), so it is never called short. Ties keep the mix's own order. None of
 * them is drawn when there is nothing to say.
 */
export function noticedChips(facts: NoticedFacts): NoticedChip[] {
  const gaps = facts.roles
    .filter((r) => !r.advisory && r.target - r.have > 0)
    .map((r, i) => ({ r, i }))
    .sort((a, b) => (b.r.target - b.r.have) - (a.r.target - a.r.have) || a.i - b.i)
    .map(({ r }) => r);
  const sentenceOf = (r: NoticedRole) => copy.noticed.roleShort(r.label.toLowerCase(), r.have, r.target);
  const chips: NoticedChip[] = [];
  const [worst, second] = gaps;
  if (worst) {
    chips.push({
      id: `role:${worst.role}`, kind: "role", text: copy.noticed.roleShortChip(worst.label.toLowerCase()),
      meta: copy.noticed.roleOf(worst.have, worst.target), sentence: sentenceOf(worst),
    });
  }
  if (facts.newSet) {
    const { name, cards } = facts.newSet;
    chips.push(cards.length === 0
      ? { id: "new", kind: "new", text: copy.noticed.newChip(name), meta: copy.noticed.newMetaOpen, sentence: copy.noticed.newSentenceOpen(name) }
      : {
        id: "new", kind: "new", text: copy.noticed.newChip(name), meta: copy.noticed.newMeta(cards.length),
        sentence: copy.noticed.newSentence(name, cards.slice(0, NEW_SET_TAGS).map((c) => formatTag(c.oracleId, c.name)), cards.length),
      });
  }
  facts.focuses.forEach((name, i) => {
    chips.push({ id: i === 0 ? "focus" : "focus:2", kind: "focus", text: copy.noticed.focusChip(name), meta: facts.focuses.length > 1 ? copy.noticed.focusMetaEach : copy.noticed.focusMeta, sentence: copy.noticed.focus(name) });
  });
  if (facts.game && facts.game.note.trim() !== "" && chips.length < 4) {
    const note = clip(facts.game.note, GAME_NOTE_MAX);
    chips.push({ id: "game", kind: "game", text: copy.noticed.gameChip(note), meta: facts.game.date, sentence: copy.noticed.gameSentence(note, facts.game.date) });
  }
  if (second && chips.length < 4) {
    chips.push({ id: `role:${second.role}`, kind: "role", text: copy.noticed.roleIsChip(second.label, second.have, second.target), meta: null, sentence: sentenceOf(second) });
  }
  return chips;
}

/**
 * A chip's tap: its sentence at the end of the request, after a space when the request has words. Never replaces what is
 * there. Returns the new request; null when the sentence is already there (the chip is ✓), would take the box past its
 * cap, or would carry the request past the tags it may hold (`NOTES_TAGS_MAX`, which the run's server refuses past; the
 * New in chip's sentence carries card tags). `room` is in DRAWN characters, as the box counts it, so a tag measures as
 * its card's name, never its raw `[[id|Name]]`. The box highlights the appended tail itself (`highlightTail`).
 */
export function appendSentence(request: string, sentence: string, room: number): { next: string } | null {
  if (request.includes(sentence)) return null;
  const sep = request === "" || /\s$/.test(request) ? "" : " ";
  if (countCharacters(plainText(`${sep}${sentence}`)) > room) return null;
  if (tagCount(request) + tagCount(sentence) > NOTES_TAGS_MAX) return null;
  return { next: `${request}${sep}${sentence}` };
}

/**
 * A ✓ chip's second tap: its sentence taken back out of the request, with the one space that joined it to its neighbour,
 * so the chip reads + again. The rest of the request is left exactly as the player wrote it. Null when the sentence is
 * not in the box.
 */
export function removeSentence(request: string, sentence: string): { next: string } | null {
  const at = request.indexOf(sentence);
  if (at < 0) return null;
  const before = request.slice(0, at);
  const after = request.slice(at + sentence.length);
  // The separator `appendSentence` wrote sits before the sentence; at the start, take the space after it instead.
  if (before.endsWith(" ")) return { next: before.slice(0, -1) + after };
  if (before === "" && after.startsWith(" ")) return { next: after.slice(1) };
  return { next: before + after };
}

/** The Bracket card's head, choices and what the press sends for each (README item 2; plan H3). */
export type BracketOption = {
  choice: BracketChoice; target: Bracket; label: string; note: string; mark: Bracket;
  /** Keep on a range only: the range's bottom, sent as the wire's `low`. */
  low?: Bracket;
  /** Set only when the run's strategy needs a bracket: false on the one choice it leaves, true on every other. */
  off?: boolean;
};
export type BracketCard = { now: string; options: BracketOption[] };
/** A Bracket card choice held by identity (null is Keep), so a new reading cannot move it to a different target. */
export type BracketPick = { choice: BracketChoice; target: Bracket } | null;

/** Where `pick` sits in `card`: Keep first; a Down or Up the new reading no longer offers falls back to Keep. */
export function pickIndex(card: BracketCard, pick: BracketPick): number {
  const set = card.options.findIndex((o) => o.off === false);
  if (set >= 0) return set;
  if (pick === null) return 0;
  const i = card.options.findIndex((o) => o.choice === pick.choice && o.target === pick.target);
  return i < 0 ? 0 : i;
}

/** The highest bracket Up offers by itself (the handoff's four choices stop at High-Power): Unlimited is only ever a strategy's that needs it. */
const UP_MAX = 4;

/**
 * The choices for a deck the analysis reads at `permits`: Keep at the current bracket (the default, first), Down to each
 * lower bracket from 1, Up to each higher one to 4, or to 5 for a strategy that `needs` it, which leaves one choice on. A deck read as a RANGE (`[1,2]`, `[4,5]`, the only two `permitsFor`
 * returns) offers Down below its lower member and Up above its upper one, and Keep's wire target is the UPPER member
 * (ruled by d9, 2026-10-28: "Keep" means don't pass the bracket the deck already reaches, and the top of a range is that
 * bracket). Keep on a range also carries the range's bottom as `low`, and the run's `aimDrops` keeps a line whose outcome
 * permits any bracket in [low, target], so a line that settles the deck lower in the range stays. Null when there is no
 * reading to aim from.
 */
export function bracketCard(permits: readonly Bracket[], needs: Bracket | null = null): BracketCard | null {
  if (permits.length === 0) return null;
  const low = Math.min(...permits) as Bracket;
  const high = Math.max(...permits) as Bracket;
  const b = copy.bracket;
  const range = low !== high;
  const face = range ? `${BRACKET_NAMES[low]} or ${BRACKET_NAMES[high]}` : BRACKET_NAMES[low];
  const options: BracketOption[] = [{
    choice: "keep", target: high, mark: low, ...(range ? { low } : {}),
    label: range ? b.keepRange(low, high, face) : b.keep(low, face),
    note: range ? b.noteKeepRange(low, high, face) : b.noteKeep(low, face),
  }];
  for (let t = low - 1; t >= 1; t--) {
    const target = t as Bracket;
    options.push({ choice: "down", target, mark: target, label: b.down(target, BRACKET_NAMES[target]), note: b.noteDown(target, BRACKET_NAMES[target]) });
  }
  for (let t = high + 1; t <= Math.max(UP_MAX, needs ?? 0); t++) {
    const target = t as Bracket;
    options.push({ choice: "up", target, mark: target, label: b.up(target, BRACKET_NAMES[target]), note: b.noteUp(target, BRACKET_NAMES[target]) });
  }
  if (needs !== null) for (const o of options) o.off = o.target !== Math.max(needs, high);
  return { now: range ? b.nowRange(low, high, face) : b.now(low, face), options };
}

/** Whether the deck's shown overview is one the run reads: `readTuningContext` passes it only with a strategy, Key cards or a plan. */
export function hasOverviewContent(content: Pick<CheckedSynopsis, "primer" | "keyCards" | "wins"> | null): boolean {
  return !!content && ((content.primer?.strategy.length ?? 0) > 0 || (content.keyCards?.length ?? 0) > 0 || !!content.wins);
}

/** The wait hint beside the credit line, by N: the shorter of its two hints up to 6, the longer above that. Both were measured
 *  before the 5 to 15 range, at 3 and 10; 6 is nearer 3. */
export function usualFor(n: number): string {
  return n <= 6 ? copy.usual[5] : copy.usual[10];
}

/**
 * The New in chip's facts (G1, G2): the set Consider's New in shelf is for, with its cards the deck does not hold (the
 * shelf's own order), while the shelf is live; else the newest set in its window with no cards (`· the set`); else none.
 * `today` and each `lastDay` are UTC `YYYY-MM-DD`, as the shelf counts them.
 */
export function newSetFacts(
  suggestions: readonly { oracleId: string; name: string; newIn?: { name: string; lastDay: string } | null }[],
  inDeck: readonly string[],
  recentSet: { name: string; lastDay: string } | null,
  today: string,
): NoticedFacts["newSet"] {
  const held = new Set(inDeck);
  const cards = suggestions.filter((s) => s.newIn && newInDaysLeft(s.newIn.lastDay, today) > 0 && !held.has(s.oracleId));
  if (cards.length > 0) return { name: cards[0].newIn!.name, cards: cards.map((s) => ({ oracleId: s.oracleId, name: s.name })) };
  return recentSet && newInDaysLeft(recentSet.lastDay, today) > 0 ? { name: recentSet.name, cards: [] } : null;
}
