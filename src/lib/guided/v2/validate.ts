import { FAST_MANA_LIMIT, GAME_CHANGER_LIMIT } from "../../bracket/rules";
import { withoutStrayClose } from "../../model/stray-close";
import type { WordsChip } from "../../words/rules";
import type { PoolMode } from "../constants";
import { hasWord } from "./commander-read";
import type { DraftPoolCard } from "./pool";
import { DRAFT_REASON_MAX, type DraftReply } from "./prompt";

/**
 * Guided build v2's draft, checked (plan phase 2b). PURE. The model's ranked list goes in; the cards the deck will hold come out,
 * with every countable rule applied in code: only pool cards, each once; Keep cards always in; the bracket's Game Changer and fast
 * mana ceilings (D6); the budget over the whole deck (D1); the land count set from the drafted curve, and the ranked list cut to
 * fit it, never cutting a card the model named as a win condition or the player kept.
 */

export type DraftPick = { oracleId: string; name: string; role: string; reason: string; cents: number; land: boolean; protected: boolean;
  /** A strategy's card the draft named as a win condition: kept either way, so `protected` alone does not say it (`isWinCon`). */
  win?: true };
/** A win condition of the draft's: a pick protected for being one, not for being kept. */
export const isWinCon = (p: DraftPick, c: DraftPoolCard | undefined): boolean => p.protected && (!c?.keep || p.win === true);
export type DraftDropRule = "notInPool" | "duplicate" | "gameChanger" | "fastMana" | "budget" | "trimmed" | "combo" | "cardCap";
export type DraftDrop = { name: string; rule: DraftDropRule };

export type DraftChecked = {
  picks: DraftPick[];
  /** Lands the mana base adds (basics and duals), the drafted utility lands not counted. */
  landsToAdd: number;
  /** Nonland slots the draft could not fill: the fill tops them up. */
  short: number;
  drops: DraftDrop[];
  /** What the picks cost the player; the lands' share of a budget is what is left of it. */
  spentCents: number;
  plan: string[] | null;
  /** Kept picks left out of the land count as revealed, never cast (Ready's lands line). */
  reveals: number;
};

export const LANDS_MIN = 26;
export const LANDS_MAX = 40;
/** A lands-lean chip moves the count this far. */
export const LANDS_LEAN = 2;
/** Cards left out of the land count, at most: those drafted as "reveal", then an uncast commander's big cards, together. */
export const REVEAL_UNCOUNTED_MAX = 8;
/** With an `uncast` commander, nonland cards of this mana value or more count as revealed, not cast: each leaves the curve and takes a land's slot (at most `REVEAL_UNCOUNTED_MAX` of them, never below `LANDS_MIN`). */
export const UNCAST_MV_MIN = 7;
/**
 * A card a commander puts into play for free (the read's `freeKinds`) weighs at most this for the land count: a mid-curve card,
 * since the deck mostly pays for the commander, not the card, and casts one now and then. Above 3, so a free card never turns into cheap
 * ramp (Kaalia, 2026-12-21: 40 lands at an average mana value of 4.4
 * by the earlier fit, 39 by today's, about 36 with this).
 */
export const FREE_MV = 3.5;

/**
 * Lands for the cards a deck casts: rises gently with the curve, falls with cheap ramp. Fitted to one player's twenty decks
 * (2026-12-22): about 36 lands at an average mana value of 3 beside 8 cheap ramp, 1.6 more for each point of curve, one fewer for
 * each three more cheap ramp. The earlier fit, from two decks, added eight lands a point and ran mid-curve decks 2 to 5 lands high. Held to 26-40.
 */
export function landCountFor(nonland: readonly { cmc: number; roles: readonly string[] }[], lean: "fewer" | "more" | null): number {
  if (nonland.length === 0) return 36;
  const avg = nonland.reduce((s, c) => s + c.cmc, 0) / nonland.length;
  const ramp = nonland.filter((c) => c.roles.includes("ramp") && c.cmc <= 3).length;
  const base = Math.round(33.6 + 1.6 * avg - 0.3 * ramp);
  const leaned = base + (lean === "fewer" ? -LANDS_LEAN : lean === "more" ? LANDS_LEAN : 0);
  return Math.min(LANDS_MAX, Math.max(LANDS_MIN, leaned));
}

const clip = (s: string) => [...withoutStrayClose(s.replace(/\s+/g, " "))].slice(0, DRAFT_REASON_MAX).join("");

/** The reply's plan as stored: three non-blank stages, each capped; else null. */
function planOf(plan: DraftReply["plan"]): string[] | null {
  if (!Array.isArray(plan) || plan.length !== 3 || !plan.every((s) => s.trim() !== "")) return null;
  return plan.map((s) => [...withoutStrayClose(s)].slice(0, 300).join(""));
}

export function checkDraft(reply: DraftReply, pool: readonly DraftPoolCard[], opts: {
  /** The deck's body: 99, or 98 beside a partner. */
  body: number;
  bracket: 1 | 2 | 3 | 4 | 5;
  mode: PoolMode;
  budgetCents: number | null;
  /** What the mana base will cost at most, reserved from a budget before the picks spend it. */
  landReserveCents: number;
  chips: readonly WordsChip[];
  /** Cards taken out to break a two-card combo below bracket 4 (`run.ts`); a Keep card is never taken out, a strategy's only when nothing else breaks it. */
  banned?: ReadonlySet<string>;
  /** The commander read says the commander gets value from cards it never casts: its most expensive cards leave the curve and take a land's slot each. */
  uncast?: boolean;
  /** The read's `freeKinds`: cards of those kinds weigh `FREE_MV` at most for the land count. */
  freeKinds?: readonly string[];
  /** Over-cap cards code's bracket route adds (`run.ts`): the only way one reaches the deck. */
  overCapOk?: ReadonlySet<string>;
}): DraftChecked {
  const drops: DraftDrop[] = [];
  const wins = new Set(reply.winCons);
  const seen = new Set<string>();
  const ranked: DraftPick[] = [];
  const pick = (c: DraftPoolCard, role: string, reason: string, isWin: boolean) =>
    ranked.push({ oracleId: c.oracleId, name: c.name, role: clip(role) || "utility", reason: clip(reason), cents: c.cents, land: c.land, protected: c.keep || isWin, ...(c.strategy && isWin ? { win: true } : {}) });
  // Keep cards lead, whatever the model ranked: the player asked for them by name.
  for (const [i, c] of pool.entries()) {
    if (!c.keep) continue;
    seen.add(c.oracleId);
    // A strategy's card is in the draft's plan like any other: the draft says what it does and whether it wins.
    if (!c.strategy) { pick(c, "keep", "", false); continue; }
    if (opts.banned?.has(c.oracleId)) { drops.push({ name: c.name, rule: "combo" }); continue; }
    const line = reply.cards.find((l) => l.n === i + 1);
    pick(c, line?.role || c.roles[0] || "utility", line?.reason ?? "", wins.has(i + 1));
  }
  for (const line of reply.cards) {
    const c = pool[line.n - 1];
    if (!c) { drops.push({ name: `#${line.n}`, rule: "notInPool" }); continue; }
    if (c.overCap && !c.keep && !opts.overCapOk?.has(c.oracleId)) { if (!seen.has(c.oracleId)) drops.push({ name: c.name, rule: "cardCap" }); seen.add(c.oracleId); continue; }
    if (opts.banned?.has(c.oracleId) && (!c.keep || c.strategy)) { if (!seen.has(c.oracleId)) drops.push({ name: c.name, rule: "combo" }); seen.add(c.oracleId); continue; }
    if (seen.has(c.oracleId)) {
      if (!c.keep) drops.push({ name: c.name, rule: "duplicate" });
      else ranked.find((p) => p.oracleId === c.oracleId)!.reason ||= clip(line.reason);
      continue;
    }
    seen.add(c.oracleId);
    pick(c, line.role, line.reason, wins.has(line.n));
  }

  // The bracket's ceilings, in rank order: the first ones ranked stay.
  const gcMax = opts.bracket >= 5 ? Infinity : GAME_CHANGER_LIMIT[opts.bracket as 1 | 2 | 3 | 4];
  const fastMax = opts.bracket >= 5 ? Infinity : opts.bracket === 4 ? FAST_MANA_LIMIT[4] : 0;
  const byId = new Map(pool.map((p) => [p.oracleId, p]));
  let gcs = 0;
  let fast = 0;
  const inBracket = ranked.filter((p) => {
    const c = byId.get(p.oracleId)!;
    if (c.fastMana && fast >= fastMax && !c.keep) { drops.push({ name: p.name, rule: "fastMana" }); return false; }
    if (c.gameChanger && gcs >= gcMax && !c.keep) { drops.push({ name: p.name, rule: "gameChanger" }); return false; }
    if (c.fastMana) fast += 1;
    if (c.gameChanger) gcs += 1;
    return true;
  });

  // Lands from the curve of the nonland cards the deck will most likely hold, set twice so the cut list and the count agree.
  const lean = opts.chips.find((c) => c.rule.kind === "lands")?.rule;
  const leanOf = lean && lean.kind === "lands" ? lean.lean : null;
  const nonland = inBracket.filter((p) => !p.land);
  const draftedLands = inBracket.filter((p) => p.land);
  // A card drafted to be revealed, never cast (role "reveal") is no part of the curve the lands pay for; a handful at most, so
  // the role cannot talk a deck out of its lands.
  // Only picks that can make the deck use up the cap, so a cut reveal card cannot keep a kept one in the count.
  const reachable = nonland.slice(0, opts.body - LANDS_MIN);
  const uncastPicks = opts.uncast ? reachable.filter((p) => p.role !== "reveal" && byId.get(p.oracleId)!.cmc >= UNCAST_MV_MIN) : [];
  const revealIds = new Set([...reachable.filter((p) => p.role === "reveal"), ...uncastPicks].slice(0, REVEAL_UNCOUNTED_MAX).map((p) => p.oracleId));
  const kinds = opts.freeKinds ?? [];
  const isFree = (c: DraftPoolCard) => c.cmc > FREE_MV && kinds.some((k) => hasWord(c.typeLine, k));
  // A free card past `FREE_MV` weighs it; at 3.5 it is never cheap ramp (`landCountFor` counts ramp at 3 or less).
  const facts = (list: readonly DraftPick[]) => list.filter((p) => !revealIds.has(p.oracleId)).map((p) => byId.get(p.oracleId)!)
    .map((c) => (isFree(c) ? { ...c, cmc: FREE_MV } : c));
  // An uncast commander's big card takes a land's slot: the deck casts the rest, and a hand that holds it is not short of mana (a
  // player's Yuriko deck: 26 lands beside 7 revealed cards, where its cast curve alone would run 35). Only those code picked by
  // mana value: a card the draft tags "reveal" may still be put into play, and the commander is cast all the same.
  const slotIds = new Set(uncastPicks.map((p) => p.oracleId).filter((id) => revealIds.has(id)));
  const landsFor = (list: readonly DraftPick[]) => {
    const cast = landCountFor(facts(list), leanOf);
    return { cast, lands: Math.max(LANDS_MIN, cast - list.filter((p) => slotIds.has(p.oracleId)).length) };
  };
  let count = landsFor(nonland.slice(0, opts.body - 36));
  count = landsFor(nonland.slice(0, opts.body - count.lands));
  let lands = count.lands;
  /** Lands the big cards took, at most what the floor let them take. */
  const taken = count.cast - count.lands;
  const utility = draftedLands.slice(0, Math.max(0, lands - 20));
  for (const p of draftedLands.slice(utility.length)) drops.push({ name: p.name, rule: "trimmed" });
  const slots = opts.body - lands;

  // The cut: a prefix of the ranked nonland list, with every protected card in it (each one in place of the lowest-ranked unprotected).
  let kept = nonland.slice(0, slots);
  const late = nonland.slice(slots).filter((p) => p.protected);
  for (const p of late) {
    const at = kept.map((k) => k.protected).lastIndexOf(false);
    if (at < 0) break;
    kept = [...kept.slice(0, at), ...kept.slice(at + 1), p];
  }

  // A budget covers the whole deck (D1): the mana base's share is held back, then the lowest-ranked unprotected buys go first.
  if (opts.mode === "budget" && opts.budgetCents !== null) {
    let room = opts.budgetCents - opts.landReserveCents - utility.reduce((s, p) => s + p.cents, 0);
    // Protected cards are paid for first, so an unprotected buy ranked above a win condition cannot spend its share.
    for (const p of kept) if (p.protected) room -= p.cents;
    const keepIds = new Set(kept.filter((p) => p.protected).map((p) => p.oracleId));
    for (const p of kept) {
      if (p.protected) continue;
      if (p.cents === 0 || p.cents <= room) { room -= p.cents; keepIds.add(p.oracleId); }
    }
    for (const p of kept.filter((k) => !keepIds.has(k.oracleId))) drops.push({ name: p.name, rule: "budget" });
    // A big card the budget lets go gives back the land it took: its slot is empty, so the deck stays its size.
    lands += Math.min(taken, kept.filter((k) => slotIds.has(k.oracleId) && !keepIds.has(k.oracleId)).length);
    kept = kept.filter((k) => keepIds.has(k.oracleId));
  }
  const keptIds = new Set(kept.map((k) => k.oracleId));
  for (const p of nonland) if (!keptIds.has(p.oracleId) && !drops.some((d) => d.name === p.name)) drops.push({ name: p.name, rule: "trimmed" });

  const picks = [...kept, ...utility];
  return {
    picks,
    landsToAdd: lands - utility.length,
    short: Math.max(0, opts.body - lands - kept.length),
    drops,
    spentCents: picks.reduce((s, p) => s + p.cents, 0),
    plan: planOf(reply.plan),
    reveals: kept.filter((p) => revealIds.has(p.oracleId)).length,
  };
}
