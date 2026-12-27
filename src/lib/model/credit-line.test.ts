import { describe, expect, it } from "vitest";
import { localDay, creditsCopy } from "../copy/credits";
import { creditAgain, creditCount, creditFirst, creditLineKind, creditSpent, creditShortStanding, creditStanding, creditTwo, expiringPhrase, type LineAllowance } from "./credit-line";
import { runFunding } from "./allowance-rule";

const at = (h: number, m = 0) => new Date(2026, 9, 17, h, m);
const NOW = new Date("2026-11-14T12:00:00Z");
const base = (over: Partial<LineAllowance> = {}): LineAllowance => ({ used: 1, limit: 5, nextAt: at(14, 1), reopensAt: null, ...over });
const t = (d: Date) => d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });

describe("which line", () => {
  it("L1: nothing bought is the shipped line, byte for byte", () => {
    const a = base();
    expect(creditLineKind(a)).toBe("free");
    expect(creditStanding(a)).toBe(creditsCopy.standing(4, 5, a.nextAt));
    expect(creditFirst(a)).toBe(creditsCopy.first(4, 5, a.nextAt));
    expect(creditAgain(a)).toBe(creditsCopy.again(4, 5, a.nextAt));
  });

  it("L2: a free credit left and paid held counts the paid total once", () => {
    const a = base({ plan: 74, pack: 40, paidUsedToday: 3, paidLimit: 20 });
    expect(creditLineKind(a)).toBe("withPaid");
    expect(creditStanding(a)).toBe(`4 of 5 free · reset at ${t(a.nextAt!)} · 114\u00a0paid`);
    expect(creditFirst(a)).toBe(`Uses a credit. 4 of 5 free · reset at ${t(a.nextAt!)} · 114\u00a0paid.`);
  });

  it("L3: free spent, paid held: the line says the next run uses a paid credit and the press stays live", () => {
    const a = base({ used: 5, reopensAt: at(15), pack: 114, paidUsedToday: 0, paidLimit: 20 });
    expect(creditLineKind(a)).toBe("paidNext");
    expect(creditStanding(a)).toBe(`0 of 5 free · reset at ${t(at(15))} · this run uses 1 of 114\u00a0paid`);
    expect(creditFirst(a)).toBe(`Uses a paid credit. 0 of 5 free · reset at ${t(at(15))} · 114\u00a0paid.`);
    expect(creditAgain(a)).toBe(`Replaces these suggestions and uses a paid credit. 0 of 5 free · reset at ${t(at(15))} · 114\u00a0paid.`);
  });

  it("L4: nothing to spend: the shipped spent line, Get more credits on its own line only while payments are on", () => {
    const a = base({ used: 5, reopensAt: at(14, 1) });
    expect(creditLineKind(a)).toBe("spent");
    expect(creditSpent(a)).toBe(creditsCopy.spent(5, a.reopensAt));
    expect(creditSpent({ ...a, payments: false })).not.toContain(creditsCopy.getMore);
    expect(creditSpent({ ...a, payments: true })).toBe(`${creditsCopy.spent(5, a.reopensAt)}\n${creditsCopy.getMore}`);
  });

  it("L5: paid limit reached, free spent: says the limit, never Get more credits, back at the earlier of free and the limit", () => {
    const a = base({ used: 5, reopensAt: at(18), pack: 94, paidUsedToday: 20, paidLimit: 20, paidBackAt: at(14, 1), payments: true });
    expect(creditLineKind(a)).toBe("limit");
    expect(creditSpent(a)).toBe(`Today’s 20 paid credits are used. 94 more are banked · back at ${t(at(14, 1))}`);
    expect(creditSpent(a)).not.toContain(creditsCopy.getMore);
    // The free credit comes back first.
    expect(creditSpent({ ...a, reopensAt: at(9) })).toContain(`back at ${t(at(9))}`);
    // Every press form is the limit line, not "uses a credit".
    expect(creditFirst(a)).toBe(creditSpent(a));
    expect(creditAgain(a)).toBe(creditSpent(a));
    expect(creditStanding(a)).toBe(creditSpent(a));
  });

  it("L6: paid limit reached, a free credit ready: the free run is not blocked and the line names when paid is back", () => {
    const a = base({ used: 4, nextAt: at(6, 40), pack: 94, paidUsedToday: 20, paidLimit: 20, paidBackAt: at(14, 1) });
    expect(creditLineKind(a)).toBe("limitFree");
    expect(creditStanding(a)).toBe(`1 of 5 free · reset at ${t(at(6, 40))} · paid back at ${t(at(14, 1))} (daily limit)`);
    expect(creditFirst(a)).toBe(`Uses a credit. ${creditStanding(a)}.`);
  });

  it("L8: payments off for the reader: the free-only form, and paid forms if paid is held, never Get more credits", () => {
    const spent = base({ used: 5, payments: false });
    expect(creditSpent(spent)).toBe(creditsCopy.spent(5, spent.nextAt));
    expect(creditStanding(base({ plan: 5, payments: false }))).toContain("· 5\u00a0paid");
  });

  it("the paid limit never closes a line the free allowance can fund (mutation: asking only the paid rule would call this a limit)", () => {
    expect(creditLineKind(base({ used: 0, pack: 3, paidUsedToday: 20, paidLimit: 20, paidBackAt: at(14) }))).toBe("limitFree");
    expect(creditLineKind(base({ used: 0, pack: 3, paidUsedToday: 20, paidLimit: 20 }))).toBe("withPaid");
  });
});

describe("L7: a cancelled plan within three days", () => {
  const exp = (days: number) => new Date(NOW.getTime() + days * 86_400_000);
  const a = (days: number | null) => base({ used: 5, reopensAt: at(15), plan: 74, planExpiring: 74, paidUsedToday: 0, paidLimit: 20, planExpiresAt: days === null ? null : exp(days) });

  it("appends the phrase to the L2 and L3 forms", () => {
    expect(creditStanding(a(2), NOW)).toMatch(/ · 74 plan credits expire Nov 16$/);
    expect(creditFirst({ ...a(2), used: 1 }, NOW)).toMatch(/ · 74 plan credits expire Nov 16\.$/);
  });

  it("warns at three days and not before, never for a plan that is not cancelled, never once it has lapsed", () => {
    expect(expiringPhrase(a(3), NOW)).not.toBeNull();
    expect(expiringPhrase(a(3.01), NOW)).toBeNull();
    expect(expiringPhrase(a(null), NOW)).toBeNull();
    expect(expiringPhrase(a(-1), NOW)).toBeNull();
  });

  it("warns with the credits that lapse on the date, not the whole plan balance", () => {
    expect(expiringPhrase({ ...a(2), plan: 120, planExpiring: 60 }, NOW)).toMatch(/^60 plan credits expire /);
  });

  it("never warns for packs", () => {
    expect(expiringPhrase({ ...a(1), plan: 0, planExpiring: 0, pack: 40 }, NOW)).toBeNull();
  });

  it("matches the pattern CreditsText colours", () => {
    expect(creditsCopy.expiringPattern.test(creditCount(a(1), NOW))).toBe(true);
    expect(creditsCopy.expiring(1, exp(1))).toMatch(/^1 plan credit expires /);
  });
});

describe("welcome credits on the line (D2, Line-and-Chip W1 to W6)", () => {
  const EXP = new Date("2026-11-20T12:00:00Z");
  const near = new Date(EXP.getTime() - 2 * 86_400_000);
  // Outside the warning window, so W1 to W3 read the same on any day the suite runs (the real clock reaches EXP's
  // three days in 2026).
  const far = new Date(EXP.getTime() - 10 * 86_400_000);
  const day = (d: Date) => d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  const w = (over: Partial<LineAllowance> = {}) =>
    base({ used: 0, limit: 1, nextAt: null, welcome: 15, welcomeExpiresAt: EXP, paidUsedToday: 0, paidLimit: 20, ...over });

  it("W1: a free credit left, welcome held: its own segment, never paid", () => {
    expect(creditStanding(w(), far)).toBe("1 of 1 free · 15 welcome");
    expect(creditFirst(w(), far)).toBe("Uses a credit. 1 of 1 free · 15 welcome.");
  });

  it("W2: free spent, the run takes a welcome credit: L3's form, and first says so", () => {
    const a = w({ used: 1, reopensAt: at(2, 1) });
    expect(creditLineKind(a)).toBe("paidNext");
    expect(creditStanding(a, far)).toBe(`0 of 1 free · reset at ${t(at(2, 1))} · this run uses 1 of 15 welcome`);
    expect(creditFirst(a, far)).toBe(`Uses a welcome credit. 0 of 1 free · reset at ${t(at(2, 1))} · 15 welcome.`);
    expect(creditAgain(a, far)).toBe(`Replaces these suggestions and uses a welcome credit. 0 of 1 free · reset at ${t(at(2, 1))} · 15 welcome.`);
  });

  it("W3: welcome and paid held, in spend order; paid is held less welcome, a gift still counted in it", () => {
    const a = w({ used: 1, reopensAt: at(2, 1), welcome: 9, pack: 38, gift: 2 });
    expect(creditStanding(a, far)).toBe(`0 of 1 free · reset at ${t(at(2, 1))} · this run uses 1 of 9 welcome · 40 paid`);
    expect(creditCount({ ...a, used: 0, reopensAt: null }, far)).toBe("1 of 1 free · 9 welcome · 40 paid");
  });

  it("W4 above 10: a 2-credit run the free credits fund keeps an expiring lot's warning (SC-Cost E)", () => {
    const soon = w({ used: 0, limit: 5, reopensAt: null, welcome: 9 });
    expect(creditTwo(soon, runFunding(soon, 2), near)!.count).toBe(`5 of 5 free, 3 after this run · 9 welcome · 9 welcome credits expire ${day(EXP)}.`);
  });

  it("W4: within three days the welcome tail, in the reader's own day, after the lots (and before a plan's, G5)", () => {
    const a = w({ used: 1, reopensAt: at(2, 1), welcome: 9 });
    expect(creditStanding(a, near)).toBe(`0 of 1 free · reset at ${t(at(2, 1))} · this run uses 1 of 9 welcome · 9 welcome credits expire ${day(EXP)}`);
    expect(creditFirst(a, near)).toMatch(/ · 9 welcome credits expire [A-Z][a-z]{2} \d{1,2}\.$/);
    // Four days out, used up, or with no date: no tail.
    expect(creditStanding(a, new Date(EXP.getTime() - 4 * 86_400_000))).not.toContain("expire");
    expect(creditStanding({ ...a, welcomeExpiresAt: null }, near)).not.toContain("expire");
    const both = { ...a, plan: 74, planExpiring: 74, planExpiresAt: new Date(EXP.getTime() - 86_400_000) };
    expect(creditStanding(both, near)).toMatch(/ · 9 welcome credits expire [A-Z][a-z]{2} \d{1,2} · 74 plan credits expire Nov 19$/);
    expect(creditsCopy.welcomeExpiringPattern.exec(creditStanding(a, near))?.[1]).toBe(`9 welcome credits expire ${day(EXP)}`);
    expect(creditsCopy.welcomeExpiring(1, EXP)).toBe(`1 welcome credit expires ${day(EXP)}`);
  });

  it("W5: welcome used up and nothing else held: the shipped L4, no trace of the lot", () => {
    const a = w({ used: 1, reopensAt: at(2, 1), welcome: 0, payments: true });
    expect(creditLineKind(a)).toBe("spent");
    expect(creditSpent(a)).toBe(`${creditsCopy.spent(1, at(2, 1))}\n${creditsCopy.getMore}`);
  });

  it("W6: the paid limit names welcome among what is banked", () => {
    const a = w({ used: 1, reopensAt: at(2, 1), welcome: 9, pack: 21, paidUsedToday: 20, paidBackAt: at(2, 1) });
    expect(creditLineKind(a)).toBe("limit");
    expect(creditSpent(a)).toBe(`Today’s 20 credit runs are used. 9 welcome and 21 paid are banked · back at ${t(at(2, 1))}`);
    expect(creditSpent({ ...a, pack: 0 })).toBe(`Today’s 20 credit runs are used. 9 welcome credits are banked · back at ${t(at(2, 1))}`);
  });

  it("a paid run after the welcome lot is spent is a paid run again", () => {
    const a = w({ used: 1, reopensAt: at(2, 1), welcome: 0, pack: 40 });
    expect(creditStanding(a)).toBe(`0 of 1 free · reset at ${t(at(2, 1))} · this run uses 1 of 40 paid`);
    expect(creditFirst(a)).toMatch(/^Uses a paid credit\. /);
  });
});

describe("the weekly free credit (reward credits)", () => {
  const on = new Date("2027-02-04T19:00:00Z");
  const week = (over: Partial<LineAllowance> = {}): LineAllowance => ({ used: 0, limit: 3, nextAt: null, reopensAt: null, weekly: true, ...over });
  const out = (over: Partial<LineAllowance> = {}) => week({ used: 3, nextAt: on, reopensAt: on, ...over });

  it("names this week's credits, then what is held", () => {
    expect(creditFirst(week())).toBe("Uses a credit. 3 free this week.");
    expect(creditFirst(week({ earned: 2 }))).toBe("Uses a credit. 3 free this week · 2 earned.");
  });

  it("names the lot the next run takes, and the day the free one comes back, never a time", () => {
    expect(creditFirst(out({ earned: 2 }))).toBe(`Uses an earned credit. 2 earned · next free credit ${localDay(on)}.`);
    expect(creditFirst(week({ limit: 0, welcome: 7, earned: 2 }))).toBe("Uses a welcome credit. 7 welcome · 2 earned.");
    expect(creditFirst(out())).toBe(creditsCopy.weekly.spent(on));
  });

  it("at the day's limit, never calls an earned credit paid", () => {
    const a = out({ welcome: 7, earned: 2, paidLimit: 20, paidUsedToday: 20, paidBackAt: on });
    expect(creditSpent(a)).toContain("Today’s 20 credit runs are used. Banked: 7 welcome · 2 earned");
  });

  it("a run of two says what it leaves of the week's, and why a lone free one stays unspent", () => {
    expect(creditTwo(week(), runFunding(week(), 2))).toEqual({ lead: "Uses 2 free credits.", why: null, count: "3 free this week, 1 after this run." });
    const one = week({ used: 1, nextAt: on, earned: 2 });
    expect(creditTwo(one, runFunding(one, 2))!.count).toBe("2 free this week, 0 after this run · 2 earned.");
    const last = week({ used: 2, nextAt: on, earned: 2 });
    expect(creditTwo(last, runFunding(last, 2))).toEqual({ lead: "Uses 2 earned credits.", why: creditsCopy.weekly.noMix, count: "1 free this week · 2 earned." });
  });

  it("too few for a run of two names the day the next one comes back", () => {
    expect(creditShortStanding(week({ used: 2, nextAt: on }))).toBe(`1 free this week · next free credit ${localDay(on)}`);
    expect(creditShortStanding(out({ earned: 1 }))).toBe(`1 earned · next free credit ${localDay(on)}`);
  });

  it("says two earned credits for a run of two", () => {
    expect(creditTwo(out({ earned: 3 }), { source: "paid", units: 2 })?.why).toBeNull();
    expect(creditTwo(out({ earned: 3 }), { source: "paid", units: 2 })?.lead).toBe("Uses 2 earned credits.");
  });
});

describe("a run costing 2 credits (Small items 7, SC-Cost B, D, E)", () => {
  const two = (a: LineAllowance) => creditTwo(a, runFunding(a, 2), NOW);

  it("a 1-credit run keeps the shipped line", () => {
    const a = base();
    expect(creditTwo(a, runFunding(a, 1), NOW)).toBeNull();
  });

  it("B: welcome credits fund it, and the line counts them in the shipped form", () => {
    expect(two({ used: 0, limit: 1, nextAt: null, reopensAt: null, welcome: 15 })).toEqual({
      lead: "Uses 2 welcome credits.",
      why: creditsCopy.two.whyLot,
      count: "1 of 1 free · 15 welcome.",
    });
  });

  it("D: paid credits fund it", () => {
    expect(two({ used: 0, limit: 1, nextAt: null, reopensAt: null, pack: 8 })).toEqual({
      lead: "Uses 2 paid credits.",
      why: creditsCopy.two.whyLot,
      count: "1 of 1 free · 8\u00a0paid.",
    });
  });

  it("E: the free allowance holds 2, and the line says what the run leaves, in credits", () => {
    expect(two({ used: 0, limit: 5, nextAt: null, reopensAt: null })).toEqual({
      lead: "Uses 2 free credits.",
      why: null,
      count: "5 of 5 left, 3 after this run.",
    });
    expect(two(base({ used: 0 }))!.count).toBe(`5 of 5 left, 3 after this run · reset at ${t(at(14, 1))}.`);
    // With lots held it extends `withPaid`'s `N of M free` form, and their segment follows.
    expect(two({ used: 0, limit: 5, nextAt: null, reopensAt: null, welcome: 15 })!.count).toBe("5 of 5 free, 3 after this run · 15 welcome.");
  });

  it("an again-press keeps the shipped Replaces wording, at 2 credits", () => {
    const a: LineAllowance = { used: 0, limit: 1, nextAt: null, reopensAt: null, welcome: 15 };
    expect(creditTwo(a, runFunding(a, 2), NOW, true)!.lead).toBe("Replaces these suggestions and uses 2 welcome credits.");
    const e: LineAllowance = { used: 0, limit: 5, nextAt: null, reopensAt: null };
    expect(creditTwo(e, runFunding(e, 2), NOW, true)!.lead).toBe("Replaces these suggestions and uses 2 free credits.");
  });

  it("E with today's paid limit shut: the shipped limitFree count, never the lots as spendable", () => {
    const back = at(9, 30);
    const a: LineAllowance = { used: 0, limit: 5, nextAt: null, reopensAt: null, pack: 8, paidUsedToday: 20, paidLimit: 20, paidBackAt: back };
    expect(creditLineKind(a)).toBe("limitFree");
    expect(two(a)).toEqual({
      lead: "Uses 2 free credits.",
      why: null,
      count: `${creditsCopy.limitFree(5, 5, null, back)}.`,
    });
    expect(two(a)!.count).not.toContain("paid.");
  });

  it("draws nothing for a run that cannot start: the surface says why", () => {
    expect(two({ used: 0, limit: 1, nextAt: null, reopensAt: null })).toBeNull();
    expect(two({ used: 1, limit: 1, nextAt: null, reopensAt: null })).toBeNull();
  });
});

describe("SC-Cost C's last line (creditShortStanding)", () => {
  it("is N of M free, with a reset only while a credit counts and lots only while held", () => {
    expect(creditShortStanding({ used: 0, limit: 1, nextAt: null, reopensAt: null }, NOW)).toBe("1 of 1 free");
    expect(creditShortStanding(base({ used: 4 }), NOW)).toBe(`1 of 5 free · reset at ${t(at(14, 1))}`);
  });

  it("says the paid limit when it is shut with lots held (L6), never the lots as spendable", () => {
    const back = at(9, 30);
    const a: LineAllowance = { used: 0, limit: 1, nextAt: null, reopensAt: null, pack: 8, paidUsedToday: 20, paidLimit: 20, paidBackAt: back };
    expect(runFunding(a, 2)).toEqual({ source: "short", units: 2, freeHoldsOne: true });
    expect(creditShortStanding(a, NOW)).toBe(creditsCopy.limitFree(1, 1, null, back));
  });
});
