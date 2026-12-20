import { describe, expect, it } from "vitest";

import { planRuns, CASES } from "./cases.mjs";
import { failedScore, scoreRun, summarize, type CardFact, type RunFacts } from "./score.mjs";

const card = (over: Partial<CardFact> & { name: string }): CardFact => ({
  oracleId: over.name, quantity: 1, isCommander: false, isLand: false, roles: [], gameChanger: false, banned: false,
  offIdentity: false, inSupport: true, cents: 100, ownership: "spare", fromRun: false, ...over,
});

const facts = (cards: CardFact[], over: Partial<RunFacts> = {}): RunFacts => ({
  mode: "budget", budgetCents: 20_000, bracketTarget: 3, bracketAfter: 3,
  roleTargets: { ramp: 1, draw: 1, removal: 1, wipes: 1 }, shownBuyCents: 0, cards, status: "done", swaps: 12,
  latencyMs: 30_000, costUsd: 0.07, ...over,
});

const deck = (extra: CardFact[] = []): CardFact[] => [
  card({ name: "Cmdr", isCommander: true }),
  card({ name: "Forest", isLand: true, quantity: 35 }),
  card({ name: "Ramp", roles: ["ramp"] }), card({ name: "Draw", roles: ["draw"] }),
  card({ name: "Kill", roles: ["removal"] }), card({ name: "Wipe", roles: ["wipes"] }),
  ...extra,
  ...Array.from({ length: 60 - extra.length }, (_, i) => card({ name: `Body ${i}` })),
];

describe("scoreRun", () => {
  it("counts the whole deck, commander included, and every role target", () => {
    const s = scoreRun(facts(deck()));
    expect(s.total).toBe(100);
    expect(s.complete).toBe(true);
    expect(s.lands).toBe(35);
    expect(s.rolesMet).toBe(4);
  });

  it("prices held and unowned cards as buys, spare as $0, and reports what To buy hid", () => {
    const s = scoreRun(facts(deck([card({ name: "Held", ownership: "held", cents: 800 }), card({ name: "New", ownership: "buy", cents: 7_800 })]), { shownBuyCents: 800 }));
    expect(s.realBuyCents).toBe(8_600);
    expect(s.hiddenBuyCents).toBe(7_800);
    expect(s.modeKept).toBe(true);
    expect(s.unspentCents).toBe(11_400);
  });

  it("breaks the money rule for a held copy over $12 even inside the budget (decision 8)", () => {
    const s = scoreRun(facts(deck([card({ name: "Dear held", ownership: "held", cents: 1_500 })])));
    expect(s.heldOverCeiling).toBe(1);
    expect(s.modeKept).toBe(false);
  });

  it("holds Buy some to every card under $12 and Only cards I own to no buys", () => {
    expect(scoreRun(facts(deck([card({ name: "Pricey", ownership: "buy", cents: 1_300 })]), { mode: "cap", budgetCents: null })).modeKept).toBe(false);
    expect(scoreRun(facts(deck([card({ name: "Cheap", ownership: "buy", cents: 50 })]), { mode: "owned", budgetCents: null })).modeKept).toBe(false);
    expect(scoreRun(facts(deck(), { mode: "owned", budgetCents: null })).modeKept).toBe(true);
  });

  it("counts an unpriced card to buy as a breach in Buy some and Budget, never as $0 that passes", () => {
    const unpriced = card({ name: "Unpriced", ownership: "buy", cents: null });
    expect(scoreRun(facts(deck([unpriced]))).modeKept).toBe(false);
    const cap = scoreRun(facts(deck([unpriced]), { mode: "cap", budgetCents: null }));
    expect(cap.unpricedBuys).toBe(1);
    expect(cap.modeKept).toBe(false);
  });

  it("flags unlabelled cards off the support list as filler suspects", () => {
    const s = scoreRun(facts(deck([card({ name: "Ferenginar", inSupport: false })])));
    expect(s.fillerSuspects).toEqual(["Ferenginar"]);
  });

  it("calls a banned or off-identity card illegal", () => {
    expect(scoreRun(facts(deck([card({ name: "Bad", banned: true })]))).legal).toBe(false);
    expect(scoreRun(facts(deck([card({ name: "Off", offIdentity: true })]))).legal).toBe(false);
  });
});

describe("summarize", () => {
  it("rolls an arm up without throwing on an empty or failed set", () => {
    expect(summarize([]).runs).toBe("0");
    const failed = { ...scoreRun(facts(deck())), status: "failed" };
    expect(summarize([failed]).finished).toBe("0%");
  });

  it("keeps a run that never produced a deck in the denominator", () => {
    const rolled = summarize([scoreRun(facts(deck())), failedScore("allowance")]);
    expect(rolled.runs).toBe("2");
    expect(rolled.finished).toBe("50%");
  });
});

describe("planRuns", () => {
  it("runs every case in every mode, and the worded cases twice", () => {
    const runs = planRuns(CASES);
    const worded = CASES.filter((c) => c.words).length;
    expect(runs).toHaveLength(CASES.length * 3 + worded * 3);
    expect(new Set(runs.map((r) => `${r.caseId}/${r.mode}/${r.withWords}`)).size).toBe(runs.length);
  });
});
