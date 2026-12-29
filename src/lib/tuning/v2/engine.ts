import type { z } from "zod";

import type { ModelErrorClass, ModelUsage } from "../../model/client";
import type { EvidencePack } from "../evidence";
import { buildPromptV2, type PromptV2Stage } from "../prompt";
import { OFF_INDEX_POSITION_BASE, OWNED_OFF_INDEX_MAX, OWNED_SHORTLIST_MAX } from "../limits";
import { fitLineV2, lineSchemaV2, suggestedChangesV2ReplySchema } from "../response-schema";
import { deckTakes, quotableOf, validateSuggestions, type Drop, type Mend, type ResolvedCard, type ValidatedSuggestion } from "../validate";
import { asksFewerCombos, protectedCombo } from "../combo-guard";
import { protectedFocus } from "../cuts-evidence";
import { cheapReturns, protectedPlan, revealHits } from "../plan-line";
import { unsupportedKeyword, withOwnHit } from "../card-facts";
import { presentationFailures } from "../presentation";
import {
  LOOK_EFFORT, LOOK_MODEL, LOOK_REPLY_TOKENS, LOOK_TIMEOUT_MS, fitReason, lookSchema, lookVerdictOf, lookVerdicts, prepareLook, type LookRead,
} from "../second-look";
import { aimDrops, type BracketAim } from "./bracket-aim";
import { chargeFor, type Charge } from "./charge";
import { askFor, cutPlanFor, replyCeilingFor } from "./count";
import { escapeRegExp } from "../quote-match";
import { reasonFor, refillShortfall } from "./refill";
import { mendReason } from "./mend-reason";
import { shortReasonFrom } from "./short-reason";
import { lineStream } from "./stream-lines";
import { asksWhy, buildWhyPrompt, checkWhy, WHY_EFFORT, WHY_MODEL, WHY_REPLY_TOKENS, whySchema, type V2Why } from "./why";

/**
 * Suggested changes v2's run (spec 2026-10-27 §5; plan PR 2 with the handoff's H1, H2, H3). Model-agnostic: the caller
 * injects `callModel`, so this module holds the ORDER of the calls and what each line must pass, and nothing about
 * transport, the ledger or the database.
 *
 * 1. Call 1 asks ceil(1.5N) additions. Each line is validated the moment it completes in the stream (H1) and kept up to
 *    the ask. With `readCards`, the kept lines of each call get the second look (`second-look.ts`) and `onLine` fires for
 *    those that stand, in order; the additions' look runs beside the cut call. Without it `onLine` fires per kept line.
 * 2. As soon as call 1 settles (H2), the cut call starts, asked ceil(1.5 min(N, K1)) for call 1's K1 kept additions
 *    (`cutPlanFor`) and shown them as "Coming in", IN PARALLEL with the additions refill when call 1 kept fewer than N
 *    (asked the shortfall, what the look dropped included, told what was kept and what was rejected and why, `reasonFor`). A call 1 that kept nothing has
 *    nothing to cut for: its refill runs alone, and only if that keeps additions does a cut call follow, sized to them
 *    (`cutPlanFor`, spec §5.1a). Nothing kept at all skips the cut call, and the run is `ungrounded`.
 * 3. The cut list's target is min(N, the additions finally kept); a cut list short of it (the refill brought more
 *    additions than call 1 kept, or cuts dropped) refills once.
 *
 * An owned-only run whose pool is complete (the shortlist, `ownedCandidatesComplete`, under `OWNED_SHORTLIST_MAX`, and the
 * off-index tier, `ownedOffIndexComplete`, under its room, and the cards found by what they do not cut) holds every owned card that fits: once each
 * of them is kept or dropped, the additions list is `poolExhausted`, no refill is asked (there is nothing left to ask
 * for), and a short list is the player's limit, not the model's shortfall (`charge.ts`, `report.ts`).
 *
 * A failed or malformed cut call ends the cuts (plan P4): the additions stand, the run is refunded (`cutsFailed`).
 * Each call's deadline is the smaller of its own cap and what the run's budget has left (P2); a call the budget cannot
 * fit is not made, and the report says `budgetReached`.
 *
 * Duplicates are dropped ACROSS calls and lists (spec §5.2) by oracle id; a line past its list's ask is ignored (a reply
 * that runs over keeps its first ask-many valid lines). With a bracket choice and a `bracketAfter` reader, a line that
 * breaks Keep or Down is dropped as `bracketAim` (`aimDrops`), a restriction the player chose (`charge.ts`). A line that
 * breaks Keep alone stays when the other half of a swap makes up for it (`madeUpBy`).
 *
 * An owned-only run's additions list puts the index tier (the commander's index cards and the focus candidates) before
 * the off-index tier (`pack.ownedOffIndex`), whatever order the model answered in, and keeps the model's order inside
 * each tier (`additionPosition`). The prompt asks it to prefer the first list, and a paid eval showed it does not always.
 */

/** `why` is the why-these-cards call (`v2/why.ts`), made once both lists are final; `look` is the second look (`second-look.ts`),
 *  made over each list, and again over what its refill added, before those lines are saved. Neither writes a line. */
export type V2Stage = "additions" | "additionsRefill" | "cuts" | "cutsRefill" | "why" | "look";
export type V2Side = "add" | "cut";

/** One streamed call, as the engine asks for it. PR 3 adapts `client.ts`'s `callModel` to this. */
export type V2CallRequest = {
  stage: V2Stage;
  /** How many lines this call asks for (its prompt's count): the staged stub answers exactly that many. */
  ask: number;
  system: string;
  /** The user message's cached prefix, the deck's evidence: byte for byte the same on every call of a run, so the transport
   *  sends it as a cached block (`client.ts`'s `cachedUser`) and calls 2 to 4 read it, and `system`, at 0.1x. Absent on
   *  the why call, whose system message and prefix differ from the list calls', so it could read none of their cache. */
  cachedUser?: string;
  /** The rest of the user message: this call's own step (`buildPromptV2`). */
  user: string;
  schema: z.ZodTypeAny;
  maxTokens: number;
  deadlineMs: number;
  stream: true;
  /** The call's model, when it is not the run's (`TUNING_MODEL`): the why call's is `WHY_MODEL`. */
  model?: string;
  /** The call's reasoning effort, when it is not the run's (`TUNING_EFFORT`): the why call's is `WHY_EFFORT`. */
  effort?: "low" | "medium" | "high";
};
export type V2CallOutcome = { ok: true; usage?: ModelUsage } | { ok: false; errorClass: ModelErrorClass; usage?: ModelUsage };
/** The reply's text deltas as they arrive, and the call's outcome once it ends (`ok` only for a reply that parsed whole). */
export type V2CallModel = (req: V2CallRequest) => { deltas: AsyncIterable<string>; outcome: Promise<V2CallOutcome> };

/** One call's own deadline cap (the eval's figure, spec §10). */
export const V2_CALL_CAP_MS = 300_000;
/** A call with less of the budget left than this is not made: it could not finish, and would bill for nothing. */
export const V2_MIN_CALL_MS = 15_000;

/** A kept line: the validated suggestion and the card as the model spelled it (the refill names it back). */
export type V2Line = ValidatedSuggestion & { card: string };

export type V2CallReport = {
  stage: V2Stage;
  ask: number;
  ok: boolean;
  errorClass?: ModelErrorClass;
  usage?: ModelUsage;
  ms: number;
  /** Line objects the stream completed, kept or not. */
  lines: number;
  kept: number;
  /** Line objects that did not parse, or failed the line's shape. */
  malformed: number;
};

/** The longest reason a line shows (`lineSchema`). */
const REASON_MAX = lineSchemaV2.shape.rationale.maxLength!;

/** Where an off-index addition's positions start: past any list's ask (`askFor(20)` is 30), so every index-tier line
 *  sorts first by `position`, the order every reader of a run's lines takes (`tuning-read.ts`, `apply-set.ts`). */
export { OFF_INDEX_POSITION_BASE };

/**
 * A kept line's `position` and its index in `kept`: an index-tier line counts the index-tier lines before it, an
 * off-index line `OFF_INDEX_POSITION_BASE` plus the off-index lines before it. A stable partition by tier: every
 * index-tier line before every off-index one, each tier in the order its lines were kept. Lines are saved in
 * parts, so the order is settled here, by the key, rather than by moving lines already written; what a look drops is closed
 * up as its part is saved (`save`).
 */
export function additionPosition(kept: readonly Pick<V2Line, "position">[], offIndex: boolean): { position: number; at: number } {
  const tier = kept.filter((l) => (l.position >= OFF_INDEX_POSITION_BASE) === offIndex).length;
  const position = (offIndex ? OFF_INDEX_POSITION_BASE : 0) + tier;
  const after = kept.findIndex((l) => l.position > position);
  return { position, at: after < 0 ? kept.length : after };
}

export type V2List = {
  kept: V2Line[];
  drops: Drop[];
  /** What the list had to reach: N for additions, min(N, kept additions) for cuts. */
  target: number;
  refilled: boolean;
  /** Lines that arrived once the list already held its ask (spec §5.2), ignored. Most are not validated (the list was
   *  full when they arrived), so this counts arrivals past the ask, not lines that would have passed. */
  overAsk: number;
  /** Some call on this list returned fewer lines than it asked for (`charge.ts`: a short list with it is refunded). */
  underProduced: boolean;
  /** Additions only: an owned-only run's whole pool, every owned list (complete, so every owned card that fits), was
   *  kept or dropped. No card is left to ask for, so the list is short by the player's own limit (`charge.ts`). */
  poolExhausted: boolean;
};

export type V2Report = {
  additions: V2List;
  cuts: V2List & { skipped: boolean };
  calls: V2CallReport[];
  callCount: number;
  cutsFailed: { errorClass: ModelErrorClass } | null;
  budgetReached: boolean;
  strippedCites: number;
  /** Lines whose reason the second look corrected. */
  reworded: number;
  /** Lines kept without a badly worded sentence. */
  mended: Mend[];
  charge: Charge;
  /** Why these cards, checked against both final lists (`checkWhy`); null when none was asked or it failed. */
  why: V2Why | null;
};

export type RunToward = {
  name: string; line: string | null;
  coming: readonly { oracleId: string; name: string; why: string }[];
  keep: readonly { oracleId: string; name: string }[];
};

export type RunV2Args = {
  callModel: V2CallModel;
  pack: EvidencePack;
  /** The player's count, `MIN_COUNT` to `MAX_COUNT`, or how many cards a strategy brings in. */
  n: number;
  /** The player's words for this run, or empty. Sent and validated as the pack's `notes` (`buildPromptV2`). */
  request: string;
  aim: BracketAim | null;
  /** A strategy the run is aimed at: its missing cards come in as given, each with its reason, so only cuts are asked for, one for each.
   *  `keep` are its cards the deck already runs, which no cut takes. `n` is `coming`'s length. */
  toward?: RunToward;
  resolveName: (name: string) => ResolvedCard | null;
  /** The brackets the deck permits with this one line (`bracketAfter` in `bracket-shift.ts`); absent, no line is checked. */
  bracketAfter?: (side: V2Side, line: ValidatedSuggestion) => number[] | null | Promise<number[] | null>;
  /** The brackets the deck permits with this cut out and this addition in; absent, every line is judged alone. */
  pairAfter?: (cutOracleId: string, addOracleId: string) => number[] | null | Promise<number[] | null>;
  /** For an addition: the lowest bracket any deck holding the card can be (`aimDrops`' Down rule); absent, none is read. */
  cardFloor?: (side: V2Side, line: ValidatedSuggestion) => number | null | Promise<number | null>;
  /** The player is past the day's free misses, so a run that finds nothing keeps a credit (`misses.ts`). */
  missCosts?: boolean;
  budgetMs: number;
  now?: () => number;
  callCapMs?: number;
  minCallMs?: number;
  onLine?: (side: V2Side, line: V2Line) => void | Promise<void>;
  /** The card facts the second look reads the lines against. With it, `onLine` hears a line only once its look is done, so a
   *  player never picks a card that then goes; absent, no look is made and `onLine` hears each line as it is kept. */
  readCards?: LookRead;
  /** A list is in: its last call ended (or was skipped). */
  onListIn?: (side: V2Side) => void | Promise<void>;
  /** The cut call is about to ask for `ask` cuts: the figure the wait's "asked for" states (plan PR 7, follow-up c). */
  onCutAsk?: (ask: number) => void | Promise<void>;
};

/**
 * An owned-only run's whole pool, every owned list, when it is COMPLETE: the index tier (focus cards included) holds every card
 * that qualifies (`ownedCandidatesComplete`) and is under `OWNED_SHORTLIST_MAX`, and the off-index tier ran out of ranked
 * cards below its room (`ownedOffIndexComplete`; a tier that filled its room is the top of a longer list), with the two
 * together under `OWNED_SHORTLIST_MAX` and the second under `OWNED_OFF_INDEX_MAX`. Null for any other run, or a pool that
 * may be the top of a longer list.
 */
export function completeOwnedPool(
  pack: Pick<EvidencePack, "limits" | "ownedCandidates" | "ownedCandidatesComplete" | "ownedOffIndex" | "ownedOffIndexComplete" | "ownedByJob" | "ownedByJobCut">,
): { oracleId: string; name: string }[] | null {
  const first = pack.ownedCandidates;
  const offIndex = pack.ownedOffIndex ?? [];
  if (!pack.limits.ownedOnly || !first || !pack.ownedCandidatesComplete || !pack.ownedOffIndexComplete || pack.ownedByJobCut) return null;
  const pool = [...first, ...offIndex];
  if (first.length >= OWNED_SHORTLIST_MAX || offIndex.length >= OWNED_OFF_INDEX_MAX || pool.length >= OWNED_SHORTLIST_MAX) return null;
  // The cards found by what they do have their own room (`OWNED_BY_JOB_MAX`), so they count toward the pool, not its caps.
  // The Maybeboard is not part of it: the model is told to judge every card there and leave out what does not fit, so one it
  // never named was still weighed, and a refill would only ask again.
  return [...pool, ...(pack.ownedByJob ?? [])];
}

const SWAP_WORDS = /\b(?:swap\w*|switch\w*|replac\w*|trad(?:e|es|ing)|exchang\w*|sub(?:bing|stitut\w*)?|cut(?:s|ting)?|remov\w*|drop(?:s|ping)?|tak(?:e|ing) out|instead of|in place of|upgrad\w*)\b/i;
/** Words just before a name that ask for it to stay ("keep Gamble", "don't cut Gamble"). */
const STAYS = /\b(?:keep|keeping|leave|leaving|not|never|don't|without)\b[^,]{0,25}$/i;
/** A phone keyboard types curly quotes; the catalog's names hold straight ones. */
const straight = (text: string) => text.replace(/[\u2018\u2019]/g, "'");

/**
 * The deck cards the player's request asks to swap out: named in a sentence that asks for a swap or a cut, and not asked to
 * stay. Never a commander, a locked card or a Key card, whose cut the validator drops, unless the Key card carries the deck's plan. A name counts whole and case-blind, a
 * two-faced card by its front as well, and a legend by the name before its comma ("cut Kiki-Jiki").
 */
export function swappedOutByRequest(pack: Pick<EvidencePack, "cards" | "strategy" | "wins">, request: string): string[] {
  const text = straight(request);
  const inPlan = new Set((pack.wins?.parts ?? []).flatMap((p) => p.cards).map((c) => c.oracleId));
  const keys = new Set((pack.strategy?.keyCards ?? []).filter((k) => !inPlan.has(k.oracleId)).map((k) => k.name));
  const asked = (name: string) => [...text.matchAll(new RegExp(`(?<![\\w'])${escapeRegExp(straight(name))}(?!\\w)`, "gi"))].some((m) => {
    const before = text.slice(0, m.index).split(/[.!?;\n]/).at(-1)!;
    const after = text.slice(m.index + m[0].length).split(/[.!?;\n]/)[0];
    return !STAYS.test(before) && (SWAP_WORDS.test(before) || SWAP_WORDS.test(after));
  });
  return pack.cards
    .filter((c) => !c.commander && !c.locked && !keys.has(c.name) && (asked(c.name) || asked(c.name.split(" // ")[0]) || asked(c.name.split(", ")[0])))
    .map((c) => c.oracleId);
}

export async function runV2(args: RunV2Args): Promise<V2Report> {
  const now = args.now ?? Date.now;
  const callCap = args.callCapMs ?? V2_CALL_CAP_MS;
  const minCall = args.minCallMs ?? V2_MIN_CALL_MS;
  const start = now();
  const n = args.n;
  const swapOut = swappedOutByRequest(args.pack, args.request);
  const askedOut = new Set(swapOut);
  // A Key card the player asked out by name is one no longer: only the plan's can be (`swappedOutByRequest`).
  const keyCards = args.pack.strategy?.keyCards.filter((k) => !askedOut.has(k.oracleId)) ?? [];
  const strategy = args.pack.strategy && (args.pack.strategy.steps.length > 0 || keyCards.length > 0) ? { ...args.pack.strategy, keyCards } : null;
  // A Down aim asks for the cards that hold the bracket up to go, and a two-card combo is one of them.
  const fewerCombos = args.aim?.choice === "down" || asksFewerCombos(args.request) || asksFewerCombos(args.pack.intent);
  const pieces = args.pack.combos?.pieces ?? null;
  const strategyKept = (args.toward?.keep ?? [])
    .filter((c) => !askedOut.has(c.oracleId) && !(fewerCombos && pieces?.get(c.oracleId) === "assembled"));
  const strategyNames = new Set(strategyKept.map((c) => c.name));
  // The expensive cards held to be revealed stay on Proposed cuts' terms: unless named to go, or unless they leave too little to cut.
  const loose = args.pack.cards.filter((c) => !c.commander && !c.locked && !keyCards.some((k) => k.oracleId === c.oracleId));
  const hits = protectedFocus({
    carriers: new Set(revealHits(args.pack.cards.filter((c) => c.commander).map((c) => c.text ?? "").join("\n"), loose.map((c) => ({ ...c, mv: c.mv ?? 0 }))).filter((id) => !askedOut.has(id))),
    candidates: loose, needed: askFor(n),
  });
  const returns = protectedFocus({
    carriers: new Set(cheapReturns(args.pack.cards.filter((c) => !c.commander).map((c) => ({ ...c, mv: c.mv ?? Number.POSITIVE_INFINITY }))).filter((id) => !askedOut.has(id))),
    candidates: loose.filter((c) => !hits.includes(c.oracleId)), needed: askFor(n),
  });
  const planKept = [...new Set([...hits, ...returns, ...protectedPlan({ plan: args.pack.wins, pieces, fewerCombos, exempt: askedOut }), ...strategyKept.map((c) => c.oracleId)])];
  const keptIds = new Set([...keyCards.map((k) => k.oracleId), ...planKept]);
  const pack: EvidencePack = {
    ...args.pack,
    notes: args.request.trim() === "" ? null : args.request,
    strategy,
    ...(planKept.length > 0 ? { planKept } : {}),
    ...(hits.length > 0 ? { hitsKept: args.pack.cards.filter((c) => hits.includes(c.oracleId)).map((c) => c.name) } : {}),
    ...(returns.length > 0 ? { returnsKept: args.pack.cards.filter((c) => returns.includes(c.oracleId)).map((c) => c.name) } : {}),
    ...(args.toward ? { toward: { name: args.toward.name, line: args.toward.line, kept: strategyKept.map((c) => c.name) } } : {}),
    comboKept: protectedCombo({
      pieces,
      candidates: args.pack.cards.filter((c) => !c.commander && !c.locked && !keptIds.has(c.oracleId)),
      needed: args.toward ? n : askFor(n),
      fewerCombos,
      exempt: askedOut,
    }),
  };
  // The cards above an addition has already been kept against, and the cuts `rejudgeCuts` looks at again.
  const roomTaken = new Set<string>();
  // The other half of each kept line that holds the bracket only as half of a swap, by the line's own id (`madeUpBy`).
  const leansOn = new Map<string, string>();
  const heldCuts: { v: ValidatedSuggestion; card: string; after: number[] | null; here: V2CallReport; drop: Drop }[] = [];

  const used = new Set<string>();
  const calls: V2CallReport[] = [];
  let budgetReached = false;
  let strippedCites = 0;
  let reworded = 0;
  const mended: Mend[] = [];
  // Kept lines waiting on their look, by oracle id: not saved, so not shown.
  const held: Record<V2Side, Set<string>> = { add: new Set(), cut: new Set() };
  let cutsFailed: V2Report["cutsFailed"] = null;
  const additions: V2List = { kept: [], drops: [], target: n, refilled: false, overAsk: 0, underProduced: false, poolExhausted: false };
  const cuts: V2List & { skipped: boolean } = {
    kept: [], drops: [], target: 0, refilled: false, overAsk: 0, underProduced: false, poolExhausted: false, skipped: false,
  };
  const idOf = (line: V2Line) => (line.addOracleId ?? line.cutOracleId)!;
  const listOf = (side: V2Side) => (side === "add" ? additions : cuts);
  const caps: Record<V2Side, number> = { add: askFor(n), cut: 0 };
  // The owned pool's second tier, by id; empty for every run but an owned-only one that found such cards.
  const offIndexIds = new Set((pack.ownedOffIndex ?? []).map((c) => c.oracleId));

  /**
   * Keep only (run 77eea9f4: "swap Gamble for another Game Changer"): the other half of a swap that holds the bracket a line
   * would leave on its own, or null. A deck's one Game Changer reads below bracket 3 once cut, unless a kept addition is
   * another; a fourth one reads above it, unless a card the player asked to swap out goes for it, and each such card makes
   * room for one addition only. The results bar reads the picked set whole.
   */
  async function madeUpBy(side: V2Side, line: ValidatedSuggestion): Promise<string | null> {
    if (args.aim?.choice !== "keep" || !args.pairAfter) return null;
    const partners = side === "cut" ? additions.kept.map((l) => l.addOracleId!) : swapOut.filter((id) => !roomTaken.has(id));
    for (const id of partners) {
      const after = side === "cut" ? await args.pairAfter(line.cutOracleId!, id) : await args.pairAfter(id, line.addOracleId!);
      if (!aimDrops(args.aim, side, after)) return id;
    }
    return null;
  }

  /** Puts a line that passed on its list and saves it. */
  async function keep(side: V2Side, v: ValidatedSuggestion, card: string, after: number[] | null, here?: V2CallReport) {
    const list = listOf(side);
    used.add((v.addOracleId ?? v.cutOracleId)!);
    const placed = side === "add"
      ? additionPosition(list.kept, v.addOracleId !== null && offIndexIds.has(v.addOracleId))
      : { position: list.kept.length, at: list.kept.length };
    const kept: V2Line = { ...v, bracketAfter: after, position: placed.position, card };
    list.kept.splice(placed.at, 0, kept);
    if (here) here.kept += 1;
    if (args.readCards) held[side].add(idOf(kept));
    else await args.onLine?.(side, kept);
  }

  /** Checks the lines a list is holding, then saves what stands, in the list's order. */
  async function release(side: V2Side) {
    if (held[side].size === 0) return;
    if (side === "cut") await dropUnpairedCuts();
    await look(side);
    await save(side);
  }

  /** Saves the lines a list is holding, in the list's order. */
  async function save(side: V2Side) {
    const waiting = held[side];
    const list = listOf(side);
    // A dropped line leaves a gap, and a refill's line must not take a saved line's number: each tier is counted again. Saved
    // lines come first in theirs and were counted the same way, so theirs do not move.
    const counts = { index: 0, offIndex: 0 };
    list.kept = list.kept.map((l) => ({
      ...l, position: l.position >= OFF_INDEX_POSITION_BASE ? OFF_INDEX_POSITION_BASE + counts.offIndex++ : counts.index++,
    }));
    for (const line of list.kept.filter((l) => waiting.has(idOf(l)))) {
      waiting.delete(idOf(line));
      await args.onLine?.(side, line);
    }
  }

  /** A cut kept because an addition made up for its bracket, where the additions' look has since dropped that addition: it stays
   *  only if another one does. Counted as the look's doing, never as the player's bracket limit (`RESTRICTION_RULES`). */
  async function dropUnpairedCuts() {
    const kept = new Set(additions.kept.map(idOf));
    for (const line of cuts.kept.filter((l) => held.cut.has(idOf(l)))) {
      const id = idOf(line);
      const partner = leansOn.get(id);
      if (partner === undefined || kept.has(partner)) continue;
      const next = await madeUpBy("cut", line);
      if (next !== null) leansOn.set(id, next);
      else takeOff("cut", line, "secondLook");
    }
  }

  /** Takes a held line off its list. Its id stays in `used`, so a refill cannot bring it back. */
  function takeOff(side: V2Side, line: V2Line, rule: Drop["rule"]) {
    const list = listOf(side);
    held[side].delete(idOf(line));
    list.kept = list.kept.filter((l) => l !== line);
    list.drops.push({ rule, side, position: line.position, name: line.card });
    // The card it was to go in for is free for another addition.
    if (side === "add") roomTaken.delete(leansOn.get(idOf(line)) ?? "");
  }

  /** The second look over the lines a list is holding; the cuts are read against every addition kept. A failed look changes nothing. */
  async function look(side: V2Side) {
    const list = listOf(side);
    const refs = (lines: readonly V2Line[]) => lines.map((l) => ({ oracleId: idOf(l), reason: l.rationale }));
    const waiting = refs(list.kept.filter((l) => held[side].has(idOf(l))));
    const prepared = await prepareLook({
      read: args.readCards!, commanderIds: pack.commanders.map((c) => c.oracleId), deck: pack.cards, request: pack.notes, intent: pack.intent, wins: pack.wins,
      reasonMax: REASON_MAX,
      ...(side === "add" ? { adds: waiting, cuts: [], leaving: askedOut } : { adds: refs(additions.kept), cuts: waiting, leaving: new Set(cuts.kept.map(idOf)), addsChecked: true, gone: additions.drops.flatMap((d) => (d.rule === "secondLook" && d.name ? [d.name] : [])) }),
    });
    if (prepared === null) return;
    const { facts, ...prompt } = prepared;
    // A look that cannot be made (the caller stopped the run's calls) is a failed look: the lines are saved as they stand.
    const reply = lookSchema.safeParse(await smallCall(
      { stage: "look", schema: lookSchema, maxTokens: LOOK_REPLY_TOKENS, model: LOOK_MODEL, effort: LOOK_EFFORT, ...prompt }, LOOK_TIMEOUT_MS,
    ).catch(() => null));
    if (!reply.success) return;
    const verdicts = lookVerdicts(reply.data, side === "add" ? "in" : "out");
    for (const line of list.kept.filter((l) => held[side].has(idOf(l)))) {
      // The look names a card as the catalog does, which is how its line was listed to it.
      const verdict = lookVerdictOf(verdicts, facts.get(idOf(line))?.name ?? line.card);
      if (!verdict) continue;
      // What the player asked to take out goes, whatever it gives the deck.
      if (verdict.fix === "drop" && verdict.missed && (askedOut.has(idOf(line)) || (fewerCombos && pieces?.has(idOf(line))))) continue;
      const fixed = verdict.fix === "reword" ? withReason(side, line, verdict.reason) : null;
      if (fixed) {
        reworded += 1;
        list.kept = list.kept.map((l) => (l === line ? fixed : l));
      } else {
        takeOff(side, line, "secondLook");
      }
    }
  }

  /**
   * The line with its corrected reason, held to the rules a first reason is; null when the correction breaks one. Its citations
   * stay: each held against the facts, and only a note's needed the first wording. A count needs no denominator unless it counts
   * games, since a correction restates card text ("draws two cards").
   */
  function withReason(side: V2Side, line: V2Line, reason: string): V2Line | null {
    const fitted = fitReason(reason, REASON_MAX);
    const card = args.resolveName(line.card);
    if (fitted === null || card === null) return null;
    const claims = { allowStronger: side === "cut", ofDeck: true, cardText: card.oracleText, cardName: line.card };
    const check = (t: string) => presentationFailures(t, quotableOf(pack), claims);
    const mended = mendReason(fitted, (t) => check(t).broken.some((rule) => rule !== "denominator" || /\bgames?\b/i.test(t)) || unsupportedKeyword(t, card, pack.cards, fitted) !== null);
    if (mended === null) return null;
    const { text } = check(mended.reason);
    return { ...line, rationale: side === "add" ? withOwnHit(text, card.oracleText, REASON_MAX) : text, rationaleShort: shortReasonFrom(text) };
  }

  /**
   * The cuts dropped for the bracket, judged again once the additions refill is in: it streams beside the cut call, so the
   * card that makes up for a cut may be kept only after the cut was dropped. One that now holds is kept past the list's ask.
   */
  async function rejudgeCuts() {
    for (const { v, card, after, here, drop } of heldCuts.splice(0)) {
      const partner = used.has(v.cutOracleId!) ? null : await madeUpBy("cut", v);
      if (partner === null) continue;
      leansOn.set(v.cutOracleId!, partner);
      cuts.drops.splice(cuts.drops.indexOf(drop), 1);
      await keep("cut", v, card, after, here);
    }
  }

  /** Brings in the strategy's cards, in its order. Theirs are our own checked reasons, so no look reads them; the bracket the player
   *  chose still leaves one out. */
  async function bringIn(toward: RunToward) {
    const lines = await Promise.all(toward.coming.map(async ({ oracleId, name, why }, position) => {
      const v: ValidatedSuggestion = { addOracleId: oracleId, cutOracleId: null, rationale: why, rationaleShort: shortReasonFrom(why), evidence: [], position, bracketAfter: null };
      const [after, floor] = await Promise.all([args.bracketAfter?.("add", v) ?? null, args.aim ? args.cardFloor?.("add", v) ?? null : null]);
      return { v, name, position, after, floor };
    }));
    for (const { v, name, position, after, floor } of lines) {
      const oracleId = v.addOracleId!;
      const drop = (rule: Drop["rule"]) => additions.drops.push({ rule, side: "add", position, name });
      const card = args.resolveName(name);
      if (card === null || card.oracleId !== oracleId || !deckTakes(card, pack)) { drop("addNotLegal"); continue; }
      if (args.aim && aimDrops(args.aim, "add", after, floor)) {
        const room = await madeUpBy("add", v);
        if (room === null) { drop("bracketAim"); continue; }
        leansOn.set(oracleId, room);
        roomTaken.add(room);
      }
      await keep("add", v, name, after);
    }
    await save("add");
  }

  /** One line, the moment it completes: shape, the validator's rules (v2), duplicates across everything kept, the aim. */
  async function take(side: V2Side, raw: unknown, position: number, here: V2CallReport) {
    here.lines += 1;
    // Text over a cap is fitted and a degenerate short reason rebuilt from the rationale, so the line keeps its card.
    const parsed = lineSchemaV2.safeParse(fitLineV2(raw));
    if (!parsed.success) {
      here.malformed += 1;
      return;
    }
    const list = listOf(side);
    if (list.kept.length >= caps[side]) {
      list.overAsk += 1;
      return;
    }
    const line = parsed.data;
    const r = validateSuggestions({
      response: side === "add" ? { additions: [line], cuts: [] } : { additions: [], cuts: [line] },
      pack,
      resolveName: args.resolveName,
      v2: true,
    });
    strippedCites += r.strippedCites;
    const drop = (d: Omit<Drop, "side" | "position">) => list.drops.push({ ...d, side, position, name: d.name ?? line.card });
    if (r.kept.length === 0) {
      for (const d of r.drops) drop(d);
      return;
    }
    const own = side === "add" ? withOwnHit(r.kept[0].rationale, args.resolveName(line.card)?.oracleText, REASON_MAX) : r.kept[0].rationale;
    const v = { ...r.kept[0], rationale: own };
    const id = (v.addOracleId ?? v.cutOracleId)!;
    if (used.has(id)) return drop({ rule: "duplicate" });
    const after = args.bracketAfter ? await args.bracketAfter(side, v) : null;
    const floor = args.aim && args.cardFloor ? await args.cardFloor(side, v) : null;
    let room: string | null = null;
    if (args.aim && aimDrops(args.aim, side, after, floor)) {
      room = await madeUpBy(side, v);
      if (room === null) {
        drop({ rule: "bracketAim" });
        if (side === "cut") heldCuts.push({ v, card: line.card, after, here, drop: list.drops.at(-1)! });
        return;
      }
    }
    // Re-checked after the await: a parallel call may have filled the list or taken the card meanwhile.
    if (used.has(id)) return drop({ rule: "duplicate" });
    if (list.kept.length >= caps[side]) {
      list.overAsk += 1;
      return;
    }
    if (room !== null) leansOn.set(id, room);
    if (side === "add" && room !== null) roomTaken.add(room);
    mended.push(...r.mended.map((m) => ({ ...m, position })));
    await keep(side, v, line.card, after, here);
  }

  /** One streamed call, or null when the budget cannot fit it. */
  async function run(stage: V2Stage, side: V2Side, prompt: PromptV2Stage): Promise<V2CallReport | null> {
    const left = args.budgetMs - (now() - start);
    if (left < minCall) {
      budgetReached = true;
      return null;
    }
    const deadlineMs = Math.min(callCap, left);
    const { system, cachedUser, user } = buildPromptV2(pack, prompt);
    const here: V2CallReport = { stage, ask: prompt.ask, ok: false, ms: 0, lines: 0, kept: 0, malformed: 0 };
    calls.push(here);
    const t = now();
    const call = args.callModel({
      stage, ask: prompt.ask, system, cachedUser, user,
      // One schema for all four calls: it is part of the prompt-cache key (`suggestedChangesV2ReplySchema`).
      schema: suggestedChangesV2ReplySchema,
      maxTokens: replyCeilingFor(prompt.ask),
      deadlineMs,
      stream: true,
    });
    const parser = lineStream();
    let position = 0;
    let streamFailed = false;
    // Only the STREAM failing is the call's failure. A line's validation or save (`take`, its `onLine`) throwing is the
    // app's: the call's outcome is still settled (so nothing is left unhandled), then the error goes to the caller, which
    // fails the run rather than charging for lines it never saved.
    const deltas = call.deltas[Symbol.asyncIterator]();
    try {
      for (;;) {
        let next: IteratorResult<string>;
        try {
          next = await deltas.next();
        } catch {
          streamFailed = true;
          break;
        }
        if (next.done) break;
        for (const raw of parser.push(next.value)) await take(side, raw, position++, here);
      }
    } catch (error) {
      await deltas.return?.().catch(() => undefined);
      await call.outcome.catch(() => undefined);
      throw error;
    }
    const outcome: V2CallOutcome = await call.outcome.catch(() => ({ ok: false as const, errorClass: "upstream_busy" as const }));
    const end = parser.end();
    here.ms = now() - t;
    here.malformed += end.malformed;
    if (here.lines + end.malformed < prompt.ask) listOf(side).underProduced = true;
    if (outcome.usage) here.usage = outcome.usage;
    // The reply closed whole, but the client's whole-reply parse failed it on a constraint each line is checked for here
    // (a line with an empty rationale, more lines than the cap). Every line was already judged one by one, so the call
    // stands and only those lines are lost; failing it would refund the run over one bad line. All eight malformed
    // attempts M1 recorded were a single empty `rationaleShort` in an otherwise complete reply, which no longer fails
    // either parse: both rebuild it from the rationale (`withShortReason`).
    const judgedWhole = !outcome.ok && outcome.errorClass === "malformed" && end.complete;
    here.ok = (outcome.ok || judgedWhole) && !streamFailed && end.complete;
    // A shape-invalid line, or a call that failed or was cut off, is the model's shortfall: a short list it touched is
    // refunded (`charge.ts`), however many restriction drops sit beside it.
    if (here.malformed > 0 || !here.ok) listOf(side).underProduced = true;
    if (!here.ok) {
      here.errorClass = outcome.ok ? "malformed" : outcome.errorClass;
      // A call cut off by what the budget left it, rather than by its own cap, is the budget's doing.
      if (here.errorClass === "timeout" && deadlineMs < callCap) budgetReached = true;
    }
    return here;
  }

  const gameChangersIn = (list: V2List) => new Set(list.kept.filter((l) => args.resolveName(l.card)?.gameChanger).map((l) => l.card));
  const names = (list: V2List) => list.kept.map((l) => l.card);
  const rejected = (list: V2List) => list.drops.map((d) => ({ card: d.name ?? "?", reason: d.rule === "planCard" && strategyNames.has(d.name ?? "") ? "the strategy the player is moving toward uses it" : reasonFor(d) }));

  /**
   * Whether an owned-only run has used its whole pool, every owned list: the pool is complete (`completeOwnedPool`), and each
   * of its cards was kept or dropped on the additions side. A drop is matched by the card it resolves to, else by the
   * name the model wrote.
   */
  function poolExhausted(): boolean {
    if (args.toward) return false;
    const pool = completeOwnedPool(pack);
    if (!pool) return false;
    const seen = new Set<string>(additions.kept.map((l) => l.addOracleId).filter((id): id is string => id !== null));
    const names = new Set<string>();
    for (const d of additions.drops) {
      if (!d.name) continue;
      names.add(d.name.toLowerCase());
      const id = args.resolveName(d.name)?.oracleId;
      if (id) seen.add(id);
    }
    return pool.every((c) => seen.has(c.oracleId) || names.has(c.name.toLowerCase()));
  }

  /** The additions refill: one call for the shortfall below N, told what stands and what fell. None when the owned pool
   *  is spent: every card it could name is already kept or rejected. */
  async function refillAdditions() {
    additions.poolExhausted = poolExhausted();
    if (additions.poolExhausted) return;
    const short = refillShortfall(additions.kept.length, n, additions.refilled);
    if (short === 0) return;
    additions.refilled = true;
    await run("additionsRefill", "add", { list: "additions", n, ask: short, aim: args.aim, refill: { kept: names(additions), rejected: rejected(additions) } });
  }

  /** What the additions of these names are for, in their own reasons. */
  const whyOf = (cards: readonly string[]) => additions.kept.filter((l) => cards.includes(l.card)).map((l) => ({ card: l.card, words: l.rationale }));

  /** The cut call, asked `ask`, shown `comingIn`; true when it ended well. */
  async function cutCall(ask: number, comingIn: string[]): Promise<boolean> {
    caps.cut = ask;
    await args.onCutAsk?.(ask);
    const r = await run("cuts", "cut", { list: "cuts", n, ask, aim: args.aim, comingIn, comingInFor: whyOf(comingIn), comingInGameChangers: gameChangersIn(additions) });
    if (r === null) return false;
    if (!r.ok) cutsFailed = { errorClass: r.errorClass! };
    return r.ok;
  }

  async function refillCuts() {
    cuts.target = Math.min(n, additions.kept.length);
    const short = refillShortfall(cuts.kept.length, cuts.target, cuts.refilled);
    if (short === 0) return;
    cuts.refilled = true;
    caps.cut = Math.max(caps.cut, cuts.kept.length + short);
    await run("cutsRefill", "cut", { list: "cuts", n, ask: short, aim: args.aim, comingIn: names(additions), comingInFor: whyOf(names(additions)), comingInGameChangers: gameChangersIn(additions), refill: { kept: names(cuts), rejected: rejected(cuts) } });
  }

  try {
    if (args.toward) await bringIn(args.toward);
    else await run("additions", "add", { list: "additions", n, ask: askFor(n), aim: args.aim });

    if (args.toward) {
      await args.onListIn?.("add");
      const k = additions.kept.length;
      cuts.target = k;
      cuts.skipped = k === 0;
      // One cut for each card coming in, and none to spare: the player picks which swaps to make.
      const ok = k > 0 && await cutCall(k, names(additions));
      await release("cut");
      if (ok) {
        await refillCuts();
        await release("cut");
      }
    } else if (additions.kept.length === 0) {
      // Nothing to cut for yet: the refill runs alone, and a cut call follows only for what it keeps (spec §5.1a).
      await refillAdditions();
      await release("add");
      await args.onListIn?.("add");
      if (additions.kept.length === 0) {
        cuts.skipped = true;
      } else {
        const plan = cutPlanFor(n, additions.kept.length);
        cuts.target = plan.target;
        const ok = await cutCall(plan.ask, names(additions));
        await release("cut");
        if (ok) {
          await refillCuts();
          await release("cut");
        }
      }
    } else {
      // H2: the cut call starts now, beside any additions refill; "Coming in" is what call 1 kept, and the cut ask is sized
      // to it (ceil(1.5 min(N, K1)), `cutPlanFor`), taken before the refill can add to the list. `refillCuts` tops the cuts
      // up to min(N, the final K) once both are in.
      const comingIn = names(additions);
      const k1 = additions.kept.length;
      // Both branches settle before an error goes up, so neither is still writing lines after the caller has finalized
      // the run (a save that throws in one branch must not leave the other streaming into a run already settled).
      const [adds, cut] = await Promise.allSettled([
        // The look runs beside the cut call too, so checking the additions adds nothing to the run's length. What it drops is
        // made up by the refill, whose own lines are then checked.
        release("add").then(refillAdditions).then(() => release("add")).then(() => args.onListIn?.("add")),
        cutCall(cutPlanFor(n, k1).ask, comingIn),
      ]);
      if (adds.status === "rejected") throw adds.reason;
      if (cut.status === "rejected") throw cut.reason;
      if (cut.value && additions.refilled) await rejudgeCuts();
      if (additions.kept.length === 0) {
        // The look took every addition: the run has nothing to offer, and cuts chosen for those cards are not shown alone.
        cuts.kept = [];
        cuts.skipped = true;
      } else {
        await release("cut");
        if (cut.value) {
          await refillCuts();
          await release("cut");
        }
      }
    }
  } catch (error) {
    // The run is failing: what it kept is saved unchecked, with no further paid call, so it stays readable (plan P4).
    await save("add").catch(() => undefined);
    if (additions.kept.length > 0) await save("cut").catch(() => undefined);
    throw error;
  }
  cuts.target = Math.min(n, additions.kept.length);
  additions.poolExhausted = poolExhausted();
  await args.onListIn?.("cut");

  const charge = chargeFor({
    additions: {
      kept: additions.kept.length, target: additions.target, drops: additions.drops, underProduced: additions.underProduced,
      poolExhausted: additions.poolExhausted,
    },
    cuts: { kept: cuts.kept.length, target: cuts.target, drops: cuts.drops, underProduced: cuts.underProduced },
    cutsFailed: cutsFailed !== null,
    budgetReached,
    // A run that asked the model nothing (the bracket left out every card of its strategy) is never one of the player's misses.
    missCosts: args.missCosts && calls.length > 0,
  });
  const why = await whyCall();
  return { additions, cuts, calls, callCount: calls.length, cutsFailed, budgetReached, strippedCites, reworded, mended, charge, why };

  /**
   * Why these cards: one small call once both lists are final, shown the kept rows (`v2/why.ts`). Its failure, or a reply
   * that fails its checks, costs the run nothing but the box: the lists and the charge stand.
   */
  async function whyCall(): Promise<V2Why | null> {
    if (!asksWhy({ n, adds: additions.kept.length, cuts: cuts.kept.length, cutsFailed: cutsFailed !== null })) return null;
    const reply = await smallCall({
      stage: "why", schema: whySchema, maxTokens: WHY_REPLY_TOKENS, model: WHY_MODEL, effort: WHY_EFFORT,
      ...buildWhyPrompt({ commanders: pack.commanders.map((c) => c.name), request: pack.notes, adds: additions.kept, cuts: cuts.kept }),
    }, callCap);
    return reply === null ? null : checkWhy(reply, additions.kept, cuts.kept, quotableOf(pack));
  }

  /** A call that writes no line (why, look): its whole reply as JSON, or null when the budget cannot fit it or it failed. */
  async function smallCall(req: Pick<V2CallRequest, "stage" | "system" | "user" | "schema" | "maxTokens" | "model" | "effort">, cap: number): Promise<unknown> {
    const left = args.budgetMs - (now() - start);
    if (left < minCall) return null;
    const here: V2CallReport = { stage: req.stage, ask: 0, ok: false, ms: 0, lines: 0, kept: 0, malformed: 0 };
    calls.push(here);
    const t = now();
    const call = args.callModel({ ...req, ask: 0, deadlineMs: Math.min(cap, left), stream: true });
    let text = "";
    try {
      for await (const delta of call.deltas) text += delta;
    } catch {
      // A broken stream is the call's failure, settled below.
    }
    const outcome: V2CallOutcome = await call.outcome.catch(() => ({ ok: false as const, errorClass: "upstream_busy" as const }));
    here.ms = now() - t;
    if (outcome.usage) here.usage = outcome.usage;
    if (!outcome.ok) {
      here.errorClass = outcome.errorClass;
      return null;
    }
    try {
      const reply: unknown = JSON.parse(text);
      here.ok = true;
      return reply;
    } catch {
      here.errorClass = "malformed";
      return null;
    }
  }
}
