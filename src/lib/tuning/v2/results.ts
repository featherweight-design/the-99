import { CARD_TYPE_GROUP_ORDER, type CardTypeGroup } from "../../decks/grouping";
import { ROLE_ORDER, type MixRole } from "../../decks/mix";
import type { LineItem, V2Ask } from "../state";
import { OFF_INDEX_POSITION_BASE } from "../limits";
import type { ShortReason, ValidationReport } from "../validate";
import { aimDrops, reachesAim, type BracketAim } from "./bracket-aim";
import { askFor } from "./count";

/**
 * Suggested changes v2's results (plan 2026-10-27, UI PR 6; the handoff's Results, Short-Run, Wait and Apply boards), the
 * parts that are arithmetic. Pure and client-safe: how many a side may pick, the bar's tally and its state, the bracket
 * outcome of the picked set, the grouping and its heads, and what a short run says about itself.
 */

/** From N = 4 a side groups (README item 3); 5 a side or fewer stays flat. */
export const GROUP_FROM_N = 4;
export const groupsAt = (n: number) => n >= GROUP_FROM_N;
/** The smallest count asked for a why these cards (handoff overview_stages §2: 12+ changes, N = 6). The one constant;
 *  `v2/why.ts` reads it from here so the client can draw the held box without the prompt module. */
export const WHY_MIN_N = 6;
export const whyAt = (n: number) => n >= WHY_MIN_N;

/**
 * Whether a list from a run asked for each list strongest first is in that order as drawn. Not the additions of a run aimed at
 * a strategy, whose cards came in the strategy's own order, nor owned cards from outside the index, which sort last wherever the
 * run put them. A refill's cards follow the first call's, which chose first. Pure.
 */
export function inImpactOrder(side: "add" | "cut", rows: readonly Pick<LineItem, "position">[], toward: boolean): boolean {
  if (rows.length < 2) return false;
  return side === "cut" || (!toward && rows.every((l) => l.position < OFF_INDEX_POSITION_BASE));
}

/** The size the tool keeps a deck at. */
export const AT_SIZE = 99;

/** A line still open for a set: not applied, not settled, and still makeable. */
export const isOpen = (l: LineItem) => l.verdict === "pending" && l.applies;

/**
 * How many of each side the next set can take: N, or fewer when a list came back short (every count follows the shorter
 * list, README item 6), counted over the lines still open. While the run is still being made, N alone: neither list is
 * known yet, and a pick made early is never undone for the player.
 */
export function pickCap(n: number, lines: readonly LineItem[], finished: boolean): number {
  if (!finished) return n;
  const open = lines.filter(isOpen);
  return Math.min(n, open.filter((l) => l.side === "add").length, open.filter((l) => l.side === "cut").length);
}

export type Tally = { adds: number; cuts: number; total: number; equal: boolean };

export function tally(picked: readonly LineItem[]): Tally {
  const adds = picked.filter((l) => l.side === "add").length;
  const cuts = picked.length - adds;
  return { adds, cuts, total: AT_SIZE + adds - cuts, equal: adds === cuts };
}

/**
 * The picked set's bracket outcome, by the lines' own figures (each line's `bracketAfter` is the deck's permits with it
 * alone, `bracket-shift.ts`). Keep, or no aim: the set keeps the bracket, except a Keep
 * pick whose own figure leaves it (half of a swap), which the server's read settles (`needsSetRead`). Up:
 * reached when a picked addition brings the target within reach (`reachesAim`, the shipped flag's rule). Down: reached
 * when a picked line takes the deck's lowest permitted bracket to the target or under it.
 *
 * Otherwise single-line flags settle the set only while it holds at most one line a side: an addition can only raise the bracket
 * and a cut only lower it, so a pair's bracket lies between its two lines' own. Past that, lines add up in ways no single
 * flag shows (two Game Changers, each inside a bracket-3 deck's allowance alone, over it together), and the client has no
 * classifier for the whole set: the bar asks the server for the set's own permits (`readSetPermits`) and passes them as
 * `setPermits`, which then decide. Without them no outcome is claimed (null), never a false one. Nor is a reach claimed from
 * the lines alone when the pair's other line moves the bracket too.
 */
export type BracketOutcome =
  | { kind: "stays"; bracket: number }
  | { kind: "reached"; from: number; to: number }
  | { kind: "missed"; from: number; aim: BracketAim };

/**
 * Whether a picked set's outcome needs the server's read of the whole set: more than one line a side, or, on Keep, a line
 * whose own figure leaves the bracket kept at. The run keeps such a cut when an addition makes up for it (`engine.ts`
 * `madeUpBy`), so what the pair does depends on which addition is picked beside it.
 */
export function needsSetRead(aim: V2Ask["bracket"], picked: readonly LineItem[]): boolean {
  return picked.filter((l) => l.side === "add").length > 1 || picked.filter((l) => l.side === "cut").length > 1
    || (aim?.choice === "keep" && picked.some((l) => aimDrops(aim, l.side, l.bracketAfter)));
}

export function bracketOutcome(
  permits: readonly number[], aim: V2Ask["bracket"], picked: readonly LineItem[], setPermits?: readonly number[] | null,
  declared: number | null = null,
): BracketOutcome | null {
  if (permits.length === 0) return null;
  const low = Math.min(...permits);
  if (needsSetRead(aim, picked)) {
    const set = setPermits ? outcomeOfSet(low, aim, setPermits) : null;
    return set ? named(set, declared, permits, setPermits!) : null;
  }
  // What the deck permits after the picks, as far as the lines' own figures say: a line with no figure leaves the
  // bracket where it was, so only the figured ones narrow it. A stay or a miss names the declaration only while every
  // one of them still permits it; a reach names it as where the deck came from, whatever the picks do.
  const after = picked.flatMap((l) => (l.bracketAfter === null ? [] : [l.bracketAfter]));
  const from = shownBracket(declared, permits, low);
  const held = shownBracket(declared, permits.filter((b) => after.every((a) => a.includes(b))), low);
  if (!aim || aim.choice === "keep") return { kind: "stays", bracket: held };
  const reaches = (l: LineItem) => aim.choice === "up"
    ? reachesAim(aim, l.side, l.bracketAfter)
    : l.bracketAfter !== null && l.bracketAfter.length > 0 && Math.min(...l.bracketAfter) <= aim.target;
  if (!picked.some(reaches)) return { kind: "missed", from: held, aim };
  return picked.filter((l) => l.bracketAfter !== null).length === 1 ? { kind: "reached", from, to: aim.target } : null;
}

/**
 * The bracket an outcome names for the deck: the one the player declared while `holding` holds it (a deck read as a
 * range, `[1,2]`, declared Core reads "stays 2 · Core", never the range's floor), else `fallback`, the bracket the
 * outcome's own rules computed. Only the figure drawn moves. Pure.
 */
function shownBracket(declared: number | null, holding: readonly number[], fallback: number): number {
  return declared !== null && holding.includes(declared) ? declared : fallback;
}

/** A set's outcome named by `shownBracket`. A stay and a miss both read "bracket stays …", so each names the declaration
 *  only while the set's own permits still hold it; a reach names it as the deck's starting point. Pure. */
function named(o: BracketOutcome, declared: number | null, permits: readonly number[], setPermits: readonly number[]): BracketOutcome {
  const kept = permits.filter((b) => setPermits.includes(b));
  if (o.kind === "stays") return { kind: "stays", bracket: shownBracket(declared, kept, o.bracket) };
  if (o.kind === "missed") return { ...o, from: shownBracket(declared, kept, o.from) };
  return { ...o, from: shownBracket(declared, permits, o.from) };
}

/**
 * The outcome from the whole set's own permits. Keep, or no aim: stays while the set leaves the lowest bracket where it was
 * (else no claim). Up: reached when the set permits the target. Down: reached when the set's lowest bracket is the target
 * or under it. A missed aim is claimed only while the lowest bracket stays put: "missed" says the deck stays where it was,
 * and a set that moves it short of the aim (4 aiming at 2, landing on 3) claims nothing. Pure.
 */
export function outcomeOfSet(from: number, aim: V2Ask["bracket"], setPermits: readonly number[]): BracketOutcome | null {
  if (setPermits.length === 0) return null;
  const to = Math.min(...setPermits);
  if (!aim || aim.choice === "keep") return to === from ? { kind: "stays", bracket: from } : null;
  const reached = aim.choice === "up" ? setPermits.includes(aim.target) : to <= aim.target;
  if (reached) return { kind: "reached", from, to: aim.target };
  return to === from ? { kind: "missed", from, aim } : null;
}

export type Grouping = "type" | "role";

export type LineGroup = {
  key: string;
  lines: LineItem[];
  /** By type: the deck's count of the group; by role: what the deck has of the role. Null with no figure (a role-less group). */
  have: number | null;
  /** By role: the role's target; null by type and for a role-less group. */
  target: number | null;
  /** Where this side's picks in the group take the figure: added for additions, taken away for cuts. Null with no pick
   *  in the group, or no figure to move. */
  withPicks: number | null;
};

/**
 * One side's lines under the deck page's grouping (README item 3): By type in the deck page's order with the deck's own
 * count, By role in the shelf order with what the deck has of each. Lines keep the run's order inside a group. A line
 * with no shelf role (or a v2 line read before its type was) falls in the last group.
 */
export function groupLines(
  lines: readonly LineItem[],
  by: Grouping,
  figures: { typeCounts: Partial<Record<CardTypeGroup, number>>; roles: readonly { role: string; have: number; target: number }[] },
  isPicked: (l: LineItem) => boolean,
): LineGroup[] {
  const order: string[] = by === "type" ? [...CARD_TYPE_GROUP_ORDER] : [...ROLE_ORDER, "other"];
  const keyOf = (l: LineItem): string => (by === "type" ? l.typeGroup ?? "Other" : (l.role as MixRole | null | undefined) ?? "other");
  const out: LineGroup[] = [];
  for (const key of order) {
    const rows = lines.filter((l) => keyOf(l) === key);
    if (rows.length === 0) continue;
    const role = by === "role" ? figures.roles.find((r) => r.role === key) : undefined;
    const have = by === "type" ? figures.typeCounts[key as CardTypeGroup] ?? 0 : role ? role.have : null;
    const moved = rows.filter(isPicked).reduce((n, l) => n + (l.side === "add" ? 1 : -1), 0);
    out.push({
      key,
      lines: rows,
      have,
      target: role ? role.target : null,
      withPicks: have !== null && rows.some(isPicked) ? have + moved : null,
    });
  }
  return out;
}

/** What a finished run says about a list that came back under N (Short-Run), or whose cut call failed (plan P4). */
export type ShortFacts =
  /** `bound`: the player's bracket choice is what left no cut. */
  | { kind: "noCuts"; bound?: true }
  /** `exhausted`: an owned-only run used every owned card that fits (`V2RunReport.poolExhausted`), so the additions are
   *  short because nothing more is owned, not because the run dropped cards. */
  | { kind: "bound"; side: "add" | "cut"; found: number; reason: ShortReason; dropped: number; exhausted: boolean }
  /** No limit explains the gap, and the run was charged by the swaps it left (`charge.ts`). */
  | { kind: "short"; side: "add" | "cut"; found: number }
  /** A run from before that, given back whole. */
  | { kind: "refunded"; side: "add" | "cut"; found: number };

export function shortFacts(n: number, lines: readonly LineItem[], report: ValidationReport | null): ShortFacts | null {
  const v2 = report?.v2;
  const adds = lines.filter((l) => l.side === "add").length;
  const cuts = lines.length - adds;
  // No cuts, credits back (plan P4): the call failed, or it kept none (`chargeFor`'s `noCuts`), by the bracket choice or not.
  if (v2?.cutsFailed) return { kind: "noCuts" };
  const charge = v2?.charge;
  if (charge?.why === "noCuts") {
    return charge.short !== "run" && v2?.shortReason?.cut === "bracketAim" ? { kind: "noCuts", bound: true } : { kind: "noCuts" };
  }
  // The shorter list is the one every count follows (`pickCap`): with both short, the head names that one.
  const side: "add" | "cut" | null = cuts < adds && cuts < n ? "cut" : adds < n ? "add" : null;
  if (side === null) return null;
  const found = side === "add" ? adds : cuts;
  const reason = v2?.shortReason?.[side] ?? null;
  if (charge?.outcome === "spent" && charge.short === "run") return { kind: "short", side, found };
  if (reason === null || charge?.outcome === "refunded" || report?.refunded) return { kind: "refunded", side, found };
  const dropped = (report?.drops ?? []).filter((d) => d.rule === reason && (d.side === undefined || d.side === side)).length;
  return { kind: "bound", side, found, reason, dropped, exhausted: side === "add" && reason === "notOwned" && v2?.poolExhausted === true };
}

/**
 * What the cuts list was asked for: the cut call's stored ask, else (a run from before it was stored, or a cut call not yet
 * started) ceil(1.5N). The cut call asks ceil(1.5 min(N, K)) for the K additions it was shown (call 1's, or the refill's
 * when call 1 kept none, §5.1a), so a run whose first additions call came back short asked fewer, and the stored ask is
 * what states it. Runs from before the ask was stored asked ceil(1.5N) whenever call 1 kept a line.
 */
export function cutAskOf(n: number, stored: number | undefined): number {
  return stored ?? askFor(n);
}

/**
 * The wait's last word on a run that ended with a list under what it asked for but not under N (Wait E: "Cuts came up 3
 * short of 15"): the side, by how many, and why. The why is the run's own `shortReason` for the side when it stored one,
 * `ownedExhausted` for additions from an owned-only run that used every owned card that fits, else the restriction with
 * the most drops on that side, else none.
 */
export function shortOfAsk(n: number, lines: readonly LineItem[], report: ValidationReport | null):
  { side: "add" | "cut"; short: number; asked: number; reason: ShortReason | "ownedExhausted" | null } | null {
  const adds = lines.filter((l) => l.side === "add").length;
  const cuts = lines.length - adds;
  const v2 = report?.v2;
  const askAdd = v2?.toward ? n : askFor(v2?.target?.add ?? n);
  const askCut = cutAskOf(n, v2?.cutAsk ?? (v2?.toward ? n : undefined));
  const side = cuts < askCut ? "cut" : adds < askAdd ? "add" : null;
  if (side === null || (side === "cut" && cuts === 0)) return null;
  const asked = side === "add" ? askAdd : askCut;
  const short = asked - (side === "add" ? adds : cuts);
  if (side === "add" && v2?.poolExhausted) return { side, short, asked, reason: "ownedExhausted" };
  const stored = v2?.shortReason?.[side] ?? null;
  if (stored !== null) return { side, short, asked, reason: stored };
  const drops = (report?.drops ?? []).filter((d) => d.side === side);
  const order: ShortReason[] = ["overCap", "offSet", "notOwned", "bracketAim"];
  let reason: ShortReason | null = null;
  let most = 0;
  for (const r of order) {
    const k = drops.filter((d) => d.rule === r).length;
    if (k > most) { reason = r; most = k; }
  }
  return { side, short, asked, reason };
}
