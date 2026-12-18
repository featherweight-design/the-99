import { classifySearches, tutorReaches } from "../bracket/tutor-targets";
import { playableAsLand } from "../cards/facet";
import { body, frontType, isLand } from "./cards";
import type { BenchCard, BenchLine } from "./types";

/**
 * SPIKE (2026-12-18, "turns of setup before losing"): the turn a deck can first end the game by one
 * of its own combo lines, goldfished. Not wired to any surface: `scripts/spike-kill-turn.ts` reads it
 * over stored readings to see whether the Dec 14 brackets' turn expectations (High-Power about 5,
 * Clash 7, Battlecruiser 8, Exhibition 9) can be read off a list at all.
 *
 * THE MODEL, deliberately optimistic, because the question is how fast a deck CAN win, not how fast it
 * usually does against interaction:
 * - A draw every turn (multiplayer), one land drop (a land face first, else a spell//land back).
 * - Mana: every land and mana permanent untapped, at the amount its text adds (`manaOf`); a creature
 *   taps from the turn after it lands, an artifact or land at once. A land fetch puts out one land,
 *   next turn. A ritual or Treasure maker is spent only on the turn it wins, for what it nets.
 * - A line wins the turn every piece is on the battlefield, in hand or in the command zone, and the
 *   mana covers casting what is not out yet, each search for a missing piece (one search per piece, at
 *   its own cost, to hand), and the line's own execution cost (unknown reads as free). A search to the
 *   top of the library is cast a turn ahead instead; a land piece goes out only as the land drop.
 * - Between wins: cast mana first, cheapest first, then put out pieces of the closest line, then a
 *   search to the top for one of its missing pieces.
 * - Mulligan: keep 2 to 5 lands; the first mulligan is free, the second goes to six.
 *
 * NOT MODELLED: combat damage, opponents, interaction, enters-tapped lands, cost reductions, extra
 * land drops, a line's prerequisites ("five creatures"), commander tax. A deck with no line reads
 * "no line", never a turn: its speed is its creatures', which this cannot see.
 */

export const GAMES = 2000;
export const MAX_TURN = 10;
const SEED = 0x5eed99;

export type KillTurn = {
  /** Lines the deck assembles (infinite or game-ending, every piece held). */
  lines: number;
  /** Share of games won by the end of each turn, index 0 = turn 1, through `MAX_TURN`. */
  byTurn: number[];
  /** The turn by which half the games are won, or null when fewer than half win by `MAX_TURN`. */
  median: number | null;
  /** Median untapped mana on turns 1 to `MAX_TURN` in games not yet won, for decks with or without a line. */
  manaByTurn: number[];
};

type Sim = {
  id: string;
  card: BenchCard;
  land: boolean;
  /** A modal DFC whose back is a land: a land drop when no land face is in hand. */
  landBack: boolean;
  /** Mana it adds each turn once out (0 for none). */
  taps: number;
  /** Mana it nets once, the turn it is cast (rituals, Treasure). */
  burst: number;
  /** Puts a land onto the battlefield (one, next turn). */
  fetch: boolean;
  creature: boolean;
  permanent: boolean;
};

const WORDS: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5 };

/**
 * What one activation adds, read from the cast face's text: the symbols after "Add", or "N mana",
 * less any generic mana the ability itself costs (a Signet's `{1}, {T}` nets one). Capped at 3 so
 * a one-off reading never decides a deck alone. 1 when the text says nothing countable.
 */
export function manaOf(text: string | null): number {
  if (!text) return 1;
  const m = /((?:\{[^}]+\},\s*)*)\{T\}[^:]*:\s*Add ([^.]+)/i.exec(text);
  if (!m) {
    const add = /\bAdd ([^.]+)/i.exec(text);
    return add ? Math.min(3, Math.max(1, countAdd(add[1]))) : 1;
  }
  const generic = [...m[1].matchAll(/\{(\d+)\}/g)].reduce((n, g) => n + Number(g[1]), 0);
  return Math.min(3, Math.max(0, countAdd(m[2]) - generic));
}

/** A choice ("{W} or {U}", "{G}, {W}, or {U}") adds one of its options, never their sum. */
function countAdd(clause: string): number {
  const options = clause.split(/,?\s+or\s+|,\s+/i);
  return Math.max(...options.map((o) => {
    const symbols = o.match(/\{[WUBRGC]\}/g)?.length ?? 0;
    if (symbols > 0) return symbols;
    const word = /\b(one|two|three|four|five) mana\b/i.exec(o);
    return word ? WORDS[word[1].toLowerCase()] : 0;
  }), 1);
}

function simOf(c: BenchCard, landBackIds: ReadonlySet<string>): Sim {
  const ramp = c.jobs.filter((j) => j.kind === "ramp").map((j) => j.rampKind);
  const type = frontType(c).toLowerCase();
  const land = isLand(c);
  const permanent = !/\b(instant|sorcery)\b/.test(type);
  const tapsText = c.oracleText != null && /\{T\}[^:]*:\s*Add\b/i.test(c.oracleText);
  const taps = land ? manaOf(c.oracleText) : permanent && (ramp.includes("tapsForMana") || tapsText) ? manaOf(c.oracleText) : 0;
  const oneShot = !permanent || /\bsacrifice\b/i.test(c.oracleText ?? "");
  const burstSource = ramp.includes("burstMana") || ramp.includes("makesTreasure");
  // Spent once, whatever its label: a ritual or Treasure maker, or a permanent that sacrifices itself
  // for its mana (Lotus Petal, Jeweled Lotus).
  const once = !land && ((burstSource && oneShot) || (permanent && /\bSacrifice\b[^:]*:\s*Add\b/i.test(c.oracleText ?? "")));
  return {
    id: c.oracleId, card: c, land,
    landBack: !land && landBackIds.has(c.oracleId),
    taps: once ? 0 : taps,
    burst: once ? Math.max(0, (ramp.includes("makesTreasure") ? 1 : manaOf(c.oracleText)) - c.manaValue) : 0,
    fetch: ramp.includes("fetchesLand") && /onto the battlefield/i.test(c.oracleText ?? ""),
    creature: /\bcreature\b/.test(type),
    permanent,
  };
}

/**
 * The cards of a stored list that can take a land drop instead of being cast (`playableAsLand`: a
 * modal DFC with a land back, never a transform card). `BenchCard` carries no layout, so the caller
 * passes these from `DeckProfile.cards`.
 */
export function landBackIdsOf(cards: readonly { oracleId: string; typeLine: string; layout: string }[]): Set<string> {
  return new Set(cards.filter((c) => playableAsLand(c.typeLine, c.layout)).map((c) => c.oracleId));
}

/** A search that puts the card on top of the library: the piece arrives with the next draw. */
const TO_TOP = /\bon top\b/i;

export function killTurn(
  cards: readonly BenchCard[], lines: readonly BenchLine[], landBackIds: ReadonlySet<string> = new Set(),
): KillTurn {
  const deck = body(cards).slice().sort((a, b) => (a.oracleId < b.oracleId ? -1 : a.oracleId > b.oracleId ? 1 : 0));
  const sims = new Map(cards.map((c) => [c.oracleId, simOf(c, landBackIds)]));
  const pieceIds = new Set(lines.flatMap((l) => l.pieceIds));
  const commanders = cards.filter((c) => c.commander);
  const commanderIds = new Set(commanders.map((c) => c.oracleId));
  const byId = new Map(cards.map((c) => [c.oracleId, c]));
  const { targets } = classifySearches(deck);
  const reaches = (tutorId: string, pieceId: string) => {
    const target = targets.get(tutorId);
    const piece = byId.get(pieceId);
    return !!target && !!piece && tutorId !== pieceId
      && tutorReaches(target, { typeLine: piece.typeLine, colorIdentity: [...piece.colorIdentity], cmc: piece.manaValue });
  };
  const library0 = deck.flatMap((c) => Array.from({ length: c.quantity }, () => c.oracleId));
  const next = mulberry32(SEED);
  const wonBy = new Array<number>(MAX_TURN).fill(0);
  const mana: number[][] = Array.from({ length: MAX_TURN }, () => []);

  for (let g = 0; g < GAMES; g++) {
    const { hand, library } = openingHand(library0, sims, next);
    const out: string[] = [];
    // The commanders wait in the command zone: castable, never drawn.
    const zone = new Set(commanderIds);
    let fetchedNext = 0;
    let fetchedLands = 0;
    for (let t = 1; t <= MAX_TURN; t++) {
      draw(hand, library);
      fetchedLands += fetchedNext;
      fetchedNext = 0;
      playLand(hand, out, sims, pieceIds);
      // A creature cast last turn taps now; one cast this turn is added below only if it is not a creature.
      let pool = fetchedLands + out.reduce((n, id) => n + sims.get(id)!.taps, 0);
      mana[t - 1].push(pool);
      if (canWin(lines, hand, out, zone, library, pool, sims, byId, reaches)) {
        wonBy[t - 1]++;
        break;
      }
      // Mana first, cheapest first: a rock taps at once, a creature next turn, a fetch next turn.
      const ramp = hand
        .map((id, i) => ({ id, i, s: sims.get(id)! }))
        .filter(({ s }) => !s.land && ((s.permanent && s.taps > 0) || s.fetch))
        .sort((a, b) => a.s.card.manaValue - b.s.card.manaValue);
      const spent = new Set<number>();
      for (const r of ramp) {
        if (r.s.card.manaValue > pool) continue;
        pool -= r.s.card.manaValue;
        spent.add(r.i);
        if (r.s.fetch) fetchedNext += 1;
        if (r.s.permanent) {
          out.push(r.id);
          if (!r.s.creature) pool += r.s.taps;
        }
      }
      removeAt(hand, spent);
      if (canWin(lines, hand, out, zone, library, pool, sims, byId, reaches)) {
        wonBy[t - 1]++;
        break;
      }
      // Then the closest line's permanent pieces, while they fit, then a search that puts a missing piece on top.
      pool = deployPieces(lines, hand, out, zone, pool, sims);
      searchToTop(lines, hand, out, zone, library, pool, sims, reaches);
    }
  }
  const byTurn: number[] = [];
  let sum = 0;
  for (let t = 0; t < MAX_TURN; t++) {
    sum += wonBy[t];
    byTurn.push(sum / GAMES);
  }
  const half = byTurn.findIndex((p) => p >= 0.5);
  return {
    lines: lines.length,
    byTurn,
    median: lines.length === 0 || half < 0 ? null : half + 1,
    manaByTurn: mana.map(median),
  };
}

function openingHand(library0: readonly string[], sims: Map<string, Sim>, next: () => number): { hand: string[]; library: string[] } {
  for (let attempt = 0; ; attempt++) {
    const library = library0.slice();
    shuffle(library, next);
    const hand = library.splice(0, 7);
    const lands = hand.filter((id) => sims.get(id)!.land || sims.get(id)!.landBack).length;
    if ((lands >= 2 && lands <= 5) || attempt >= 2) {
      // The second mulligan keeps six: the dearest spell goes to the bottom.
      if (attempt >= 2) {
        const worst = hand.reduce((w, id, i) => (sims.get(id)!.land || sims.get(id)!.landBack ? w : w < 0 || sims.get(id)!.card.manaValue > sims.get(hand[w])!.card.manaValue ? i : w), -1);
        library.push(hand.splice(worst < 0 ? 0 : worst, 1)[0]);
      }
      return { hand, library };
    }
  }
}

function draw(hand: string[], library: string[]) {
  const id = library.shift();
  if (id) hand.push(id);
}

/** The turn's one land drop: a land that is a line's piece first, then the one that adds most. */
function playLand(hand: string[], out: string[], sims: Map<string, Sim>, pieceIds: ReadonlySet<string>) {
  let at = -1;
  const rank = (id: string) => (pieceIds.has(id) ? 10 : 0) + sims.get(id)!.taps;
  hand.forEach((id, i) => {
    const s = sims.get(id)!;
    if (s.land && (at < 0 || rank(id) > rank(hand[at]))) at = i;
  });
  // A spell//land that is a line's piece stays a spell.
  if (at < 0) at = hand.findIndex((id) => sims.get(id)!.landBack && !pieceIds.has(id));
  if (at < 0) return;
  const [id] = hand.splice(at, 1);
  // A spell//land back always adds one.
  out.push(sims.get(id)!.land ? id : `${id}#land`);
  if (!sims.has(`${id}#land`)) sims.set(`${id}#land`, { ...sims.get(id)!, id: `${id}#land`, land: true, taps: 1, burst: 0, fetch: false, creature: false, permanent: true });
}

/** What it costs, this turn, to finish one line: null when a piece can be neither cast nor found. */
function lineCost(
  line: BenchLine, hand: readonly string[], out: readonly string[], zone: ReadonlySet<string>, library: readonly string[],
  sims: Map<string, Sim>, byId: Map<string, BenchCard>, reaches: (t: string, p: string) => boolean,
): { cost: number; pieces: string[]; handLeft: string[] } | null {
  let cost = 0;
  const toCast: string[] = [];
  const usedTutors = new Set<number>();
  const handLeft = hand.slice();
  for (const id of line.pieceIds) {
    if (out.includes(id)) continue;
    const card = byId.get(id);
    if (!card) return null;
    if (zone.has(id)) {
      cost += card.manaValue;
      continue;
    }
    const at = handLeft.indexOf(id);
    // A land piece goes out only as the turn's land drop, which `playLand` has already spent.
    if (at >= 0 && card && isLand(card)) return null;
    if (at >= 0) {
      handLeft[at] = "";
      cost += card.manaValue;
      toCast.push(id);
      continue;
    }
    if (!library.includes(id)) return null;
    // The cheapest search in hand that reaches it, each search once.
    let best = -1;
    handLeft.forEach((t, i) => {
      // A search to the top of the library finds the piece for next turn, not this one (`searchToTop`).
      if (!t || usedTutors.has(i) || !reaches(t, id) || TO_TOP.test(sims.get(t)!.card.oracleText ?? "")) return;
      if (best < 0 || sims.get(t)!.card.manaValue < sims.get(handLeft[best])!.card.manaValue) best = i;
    });
    // A land piece found by a search still waits for a land drop, which is spent.
    if (best < 0 || isLand(card)) return null;
    usedTutors.add(best);
    cost += sims.get(handLeft[best])!.card.manaValue + card.manaValue;
    handLeft[best] = "";
    toCast.push(id);
  }
  cost += line.mana.kind === "costs" ? line.mana.value : 0;
  return { cost, pieces: toCast, handLeft };
}

function canWin(
  lines: readonly BenchLine[], hand: readonly string[], out: readonly string[], zone: ReadonlySet<string>, library: readonly string[],
  pool: number, sims: Map<string, Sim>, byId: Map<string, BenchCard>, reaches: (t: string, p: string) => boolean,
): boolean {
  if (lines.length === 0) return false;
  return lines.some((l) => {
    const c = lineCost(l, hand, out, zone, library, sims, byId, reaches);
    if (c === null) return false;
    // Rituals and Treasure left in hand, for what they net, on the winning turn only: never a card the
    // line already spends as a piece or a search.
    const burst = c.handLeft.reduce((n, id) => n + (id ? sims.get(id)!.burst : 0), 0);
    return c.cost <= pool + burst;
  });
}

/** Puts out the closest line's permanent pieces that fit, and returns the mana left. */
function deployPieces(lines: readonly BenchLine[], hand: string[], out: string[], zone: Set<string>, pool: number, sims: Map<string, Sim>): number {
  const ranked = lines
    .map((l) => ({ l, missing: l.pieceIds.filter((id) => !out.includes(id) && !zone.has(id) && !hand.includes(id)).length }))
    .sort((a, b) => a.missing - b.missing);
  for (const { l } of ranked) {
    for (const id of l.pieceIds) {
      if (out.includes(id)) continue;
      const s = sims.get(id);
      if (!s || !s.permanent || s.land || s.card.manaValue > pool) continue;
      if (zone.has(id)) {
        zone.delete(id);
      } else {
        const at = hand.indexOf(id);
        if (at < 0) continue;
        hand.splice(at, 1);
      }
      pool -= s.card.manaValue;
      out.push(id);
    }
    return pool;
  }
  return pool;
}

/**
 * A search that puts a card on top (Vampiric, Mystical, Worldly Tutor), cast when it fits and reaches a
 * piece still in the library of the closest line: the piece goes to the top and arrives with the next draw.
 */
function searchToTop(
  lines: readonly BenchLine[], hand: string[], out: readonly string[], zone: ReadonlySet<string>, library: string[],
  pool: number, sims: Map<string, Sim>, reaches: (t: string, p: string) => boolean,
) {
  const missing = lines
    .map((l) => l.pieceIds.filter((id) => !out.includes(id) && !zone.has(id) && !hand.includes(id)))
    .filter((m) => m.length > 0)
    .sort((a, b) => a.length - b.length)[0];
  if (!missing) return;
  for (const piece of missing) {
    const at = library.indexOf(piece);
    if (at < 0) continue;
    const t = hand.findIndex((id) => TO_TOP.test(sims.get(id)!.card.oracleText ?? "") && reaches(id, piece) && sims.get(id)!.card.manaValue <= pool);
    if (t < 0) continue;
    pool -= sims.get(hand[t])!.card.manaValue;
    hand.splice(t, 1);
    library.splice(at, 1);
    library.unshift(piece);
    return;
  }
}

function removeAt(hand: string[], at: Set<number>) {
  const kept = hand.filter((_, i) => !at.has(i));
  hand.length = 0;
  hand.push(...kept);
}

function median(xs: number[]): number {
  if (xs.length === 0) return 0;
  const s = xs.slice().sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
}

function shuffle(deck: string[], next: () => number) {
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
