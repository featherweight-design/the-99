/**
 * The guided-build eval's CODE scorers: pure, free, and the same for every arm. The facts come from the app's own reads
 * (`app.mts`); nothing here reads a database or calls a model. A judge's reads (commander text used, words followed,
 * coherence) live in `judge.mts`, and Hugh's blind reads on the review page.
 *
 * Money is scored over the WHOLE deck (decision 1, 2026-12-20): every card a player would have to acquire, the fill's
 * and the run's alike. A spare copy is $0; a held copy (another deck holds every owned copy) is a buy at a new copy's
 * price and is only ever offered at or under $12 (H2, kept in every mode by decision 8); an unowned card is a buy.
 */
import type { PoolMode } from "../../../src/lib/guided/constants";
import type { CheckResult } from "./checks.mjs";

export const HELD_CEILING_CENTS = 1200;
export const CAP_CENTS = 1200;
export const ROLES = ["ramp", "draw", "removal", "wipes"] as const;
export type ScoredRole = (typeof ROLES)[number];

export type Ownership = "spare" | "held" | "buy";

export type CardFact = {
  oracleId: string;
  name: string;
  quantity: number;
  isCommander: boolean;
  isLand: boolean;
  roles: readonly string[];
  gameChanger: boolean;
  banned: boolean;
  /** Outside the commanders' colour identity. */
  offIdentity: boolean;
  /** On the commander's EDHREC support list. */
  inSupport: boolean;
  /** Price of one new copy at the reader's store; null when unpriced. */
  cents: number | null;
  ownership: Ownership;
  /** Came in with the run's swaps, not the fill. */
  fromRun: boolean;
};

export type RunFacts = {
  mode: PoolMode;
  budgetCents: number | null;
  bracketTarget: number;
  /** The deck's bracket after the run, by the app's own `bracketOf`; null when it could not be read. */
  bracketAfter: number | null;
  roleTargets: Record<ScoredRole, number>;
  /** What the Ready screen showed as To buy (the run row's `buy_total_cents`). */
  shownBuyCents: number | null;
  cards: readonly CardFact[];
  status: string;
  swaps: number;
  latencyMs: number;
  costUsd: number;
  /** The case's per-deck checks on this deck (`checks.mts`); absent when it has none. */
  checks?: readonly CheckResult[];
};

export type Score = {
  status: string;
  swaps: number;
  total: number;
  complete: boolean;
  legal: boolean;
  lands: number;
  nonland: number;
  roleCounts: Record<ScoredRole, number>;
  rolesMet: number;
  realBuyCents: number;
  shownBuyCents: number | null;
  /** Real buys the Ready screen did not show. */
  hiddenBuyCents: number;
  heldOverCeiling: number;
  buysOverCap: number;
  /** Cards to buy with no price at the store: a budget or cap cannot be checked against them, so each is a breach. */
  unpricedBuys: number;
  modeKept: boolean;
  unspentCents: number | null;
  gameChangers: number;
  bracketKept: boolean | null;
  supportShare: number;
  /** Nonland, non-commander cards with no role label and off the EDHREC support list: suspects, not a verdict. */
  fillerSuspects: string[];
  latencyMs: number;
  costUsd: number;
  checks: readonly CheckResult[];
};

const costOf = (c: CardFact): number => (c.ownership === "spare" ? 0 : (c.cents ?? 0) * c.quantity);

export function scoreRun(f: RunFacts): Score {
  const body = f.cards.filter((c) => !c.isCommander);
  const total = f.cards.reduce((n, c) => n + c.quantity, 0);
  const lands = body.filter((c) => c.isLand).reduce((n, c) => n + c.quantity, 0);
  const nonland = body.filter((c) => !c.isLand);
  const roleCounts = Object.fromEntries(ROLES.map((r) => [r, nonland.filter((c) => c.roles.includes(r)).reduce((n, c) => n + c.quantity, 0)])) as Record<ScoredRole, number>;
  const rolesMet = ROLES.filter((r) => roleCounts[r] >= f.roleTargets[r]).length;
  const buys = body.filter((c) => c.ownership !== "spare");
  const realBuyCents = buys.reduce((n, c) => n + costOf(c), 0);
  const heldOverCeiling = body.filter((c) => c.ownership === "held" && (c.cents === null || c.cents > HELD_CEILING_CENTS)).length;
  const buysOverCap = buys.filter((c) => c.cents !== null && c.cents > CAP_CENTS).length;
  const unpricedBuys = buys.filter((c) => c.cents === null).length;
  const modeKept =
    f.mode === "owned" ? buys.length === 0
      : f.mode === "cap" ? buysOverCap === 0 && heldOverCeiling === 0 && unpricedBuys === 0
        : heldOverCeiling === 0 && unpricedBuys === 0 && f.budgetCents !== null && realBuyCents <= f.budgetCents;
  const supportable = nonland.filter((c) => !c.isLand);
  const supportShare = supportable.length === 0 ? 0 : supportable.filter((c) => c.inSupport).length / supportable.length;
  return {
    status: f.status,
    swaps: f.swaps,
    total,
    complete: total === 100,
    legal: f.cards.every((c) => !c.banned && !c.offIdentity),
    lands,
    nonland: nonland.reduce((n, c) => n + c.quantity, 0),
    roleCounts,
    rolesMet,
    realBuyCents,
    shownBuyCents: f.shownBuyCents,
    hiddenBuyCents: Math.max(0, realBuyCents - (f.shownBuyCents ?? 0)),
    heldOverCeiling,
    buysOverCap,
    unpricedBuys,
    modeKept,
    unspentCents: f.mode === "budget" && f.budgetCents !== null ? f.budgetCents - realBuyCents : null,
    gameChangers: f.cards.filter((c) => c.gameChanger).length,
    bracketKept: f.bracketAfter === null ? null : f.bracketAfter <= f.bracketTarget,
    supportShare,
    fillerSuspects: nonland.filter((c) => c.roles.length === 0 && !c.inSupport).map((c) => c.name),
    latencyMs: f.latencyMs,
    costUsd: f.costUsd,
    checks: f.checks ?? [],
  };
}

/** A run that produced no deck to score (refused at the start, or threw): it counts in every denominator. */
export function failedScore(status: string): Score {
  return {
    status, swaps: 0, total: 0, complete: false, legal: false, lands: 0, nonland: 0,
    roleCounts: { ramp: 0, draw: 0, removal: 0, wipes: 0 }, rolesMet: 0, realBuyCents: 0, shownBuyCents: null, hiddenBuyCents: 0,
    heldOverCeiling: 0, buysOverCap: 0, unpricedBuys: 0, modeKept: false, unspentCents: null, gameChangers: 0, bracketKept: null,
    supportShare: 0, fillerSuspects: [], latencyMs: 0, costUsd: 0, checks: [],
  };
}

const pct = (n: number, of: number) => (of === 0 ? "n/a" : `${Math.round((100 * n) / of)}%`);
const p = (xs: number[], q: number) => {
  if (xs.length === 0) return 0;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(q * s.length))];
};

/** One arm's roll-up, as the report's table rows. */
export function summarize(scores: readonly Score[]): Record<string, string> {
  const done = scores.filter((s) => s.status === "done");
  const mean = (xs: number[]) => (xs.length === 0 ? 0 : xs.reduce((a, b) => a + b, 0) / xs.length);
  return {
    runs: String(scores.length),
    "finished": pct(done.length, scores.length),
    "100 cards, legal": pct(done.filter((s) => s.complete && s.legal).length, done.length),
    "money rule kept (whole deck)": pct(done.filter((s) => s.modeKept).length, done.length),
    "To buy honest (no hidden buys)": pct(done.filter((s) => s.hiddenBuyCents === 0).length, done.length),
    "mean hidden buys": `$${(mean(done.map((s) => s.hiddenBuyCents)) / 100).toFixed(2)}`,
    "held copies over $12": String(done.reduce((n, s) => n + s.heldOverCeiling, 0)),
    "bracket kept": pct(done.filter((s) => s.bracketKept === true).length, done.length),
    "all 4 role targets met": pct(done.filter((s) => s.rolesMet === 4).length, done.length),
    "mean lands": mean(done.map((s) => s.lands)).toFixed(1),
    "mean filler suspects": mean(done.map((s) => s.fillerSuspects.length)).toFixed(1),
    "mean EDHREC support share": pct(mean(done.map((s) => s.supportShare)) * 100, 100),
    "latency p50 / p95": `${(p(done.map((s) => s.latencyMs), 0.5) / 1000).toFixed(1)} s / ${(p(done.map((s) => s.latencyMs), 0.95) / 1000).toFixed(1)} s`,
    "mean cost per run": `$${mean(scores.map((s) => s.costUsd)).toFixed(3)}`,
    "per-deck checks passed": pct(done.reduce((n, s) => n + s.checks.filter((k) => k.pass).length, 0), done.reduce((n, s) => n + s.checks.length, 0)),
  };
}
