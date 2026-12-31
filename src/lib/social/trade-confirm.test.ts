import { PgDialect } from "drizzle-orm/pg-core";
import { describe, expect, it } from "vitest";
import { claimQuery, pickHolding, planConfirm, snapshotRoundQuery, swapSnaps } from "./trade-confirm";
import { confirmedBy, rowState, tradedAtOf, TRADE_FOLD_DAYS, type TradeFacts } from "./trade-rules";
import { tradeRowsQuery } from "./trade-reads";
import { settleQuery } from "./trade-settle";

const P = "user_p";
const R = "user_r";
const NOW = new Date("2026-12-04T12:00:00Z");
const held = (oracleId: string, setCode: string, quantity: number, addedAt: Date | null = null, finish: "nonfoil" | "foil" = "nonfoil") =>
  ({ oracleId, setCode, collectorNumber: "1", finish, quantity, addedAt });
const defaults = new Map([["o-new", { setCode: "dmu", collectorNumber: "9", scryfallId: "sf-default" }]]);
const names = new Map([["o-a", "Sol Ring"], ["o-b", "Arcane Signet"], ["o-new", "Cultivate"]]);

describe("planConfirm", () => {
  it("adds what the friend gives at the snapshot's printing and finish, removes the reader's snapshot holding", () => {
    const snaps = [
      { side: "recipient" as const, oracleId: "o-a", setCode: "cmm", collectorNumber: "5", finish: "foil" as const, scryfallId: "sf-a" },
      { side: "proposer" as const, oracleId: "o-b", setCode: "mh2", collectorNumber: "1", finish: "nonfoil" as const, scryfallId: "sf-b" },
    ];
    const out = planConfirm("proposer", snaps, [held("o-b", "mh2", 2), held("o-b", "c21", 5)], defaults, names, new Set());
    expect(out.added).toBe(1);
    expect(out.removed).toBe(1);
    expect(out.fallback).toBe(0);
    expect(out.rows).toContainEqual(expect.objectContaining({ oracleId: "o-a", setCode: "cmm", finish: "foil", quantity: 1, expected: 0, scryfallId: "sf-a" }));
    // the named holding (mh2, qty 2) goes, never the bigger c21 stack
    expect(out.rows).toContainEqual(expect.objectContaining({ oracleId: "o-b", setCode: "mh2", quantity: 1, expected: 2 }));
    expect(out.rows.find((r) => r.setCode === "c21")).toBeUndefined();
  });

  it("falls back to the highest-quantity, oldest holding when the named one is gone, and counts it", () => {
    const snaps = [{ side: "proposer" as const, oracleId: "o-b", setCode: "mh2", collectorNumber: "1", finish: "nonfoil" as const, scryfallId: "sf-b" }];
    const out = planConfirm("proposer", snaps, [held("o-b", "c21", 3, new Date("2026-01-01")), held("o-b", "c20", 3, new Date("2025-01-01"))], defaults, names, new Set());
    expect(out.fallback).toBe(1);
    expect(out.rows).toEqual([expect.objectContaining({ setCode: "c20", quantity: 2, expected: 3 })]);
  });

  it("skips and names a given card the reader no longer owns, and one a deck refused", () => {
    const snaps = [
      { side: "proposer" as const, oracleId: "o-a", setCode: null, collectorNumber: null, finish: null, scryfallId: null },
      { side: "proposer" as const, oracleId: "o-b", setCode: null, collectorNumber: null, finish: null, scryfallId: null },
    ];
    const out = planConfirm("proposer", snaps, [held("o-b", "mh2", 1)], defaults, names, new Set(["o-b"]));
    expect(out.rows).toEqual([]);
    expect(out.skipped.map((s) => s.name).sort()).toEqual(["Arcane Signet", "Sol Ring"]);
  });

  it("adds a legacy card (no snapshot) at its default printing, nonfoil", () => {
    const snaps = [{ side: "recipient" as const, oracleId: "o-new", setCode: null, collectorNumber: null, finish: null, scryfallId: null }];
    const out = planConfirm("proposer", snaps, [], defaults, names, new Set());
    expect(out.rows).toEqual([expect.objectContaining({ oracleId: "o-new", setCode: "dmu", collectorNumber: "9", finish: "nonfoil", quantity: 1, scryfallId: "sf-default" })]);
  });

  it("pickHolding: quantity, then oldest, unknown date last", () => {
    expect(pickHolding([held("o", "a", 1), held("o", "b", 2, new Date("2026-02-01")), held("o", "c", 2, null), held("o", "d", 2, new Date("2026-01-01"))])?.setCode).toBe("d");
  });
});

describe("a different printing changed hands (P5)", () => {
  const snap = (side: "proposer" | "recipient", oracleId: string) => ({ side, oracleId, setCode: "cmm", collectorNumber: "5", finish: "nonfoil" as const, scryfallId: "sf" });
  const catalog = new Map([["o-a|mh2|1", { scryfallId: "sf-mh2", finishes: ["nonfoil", "foil"] }]]);
  it("adds the printing named, takes the reader's named holding, and leaves every other card as it was", () => {
    const snaps = [snap("recipient", "o-a"), snap("proposer", "o-b"), snap("recipient", "o-c")];
    const out = swapSnaps("proposer", snaps, { add: { "o-a": "mh2|1|foil", "o-b": "mh2|1|foil" }, remove: { "o-b": "c21|3|nonfoil" } }, catalog);
    expect(out?.map((s) => [s.oracleId, s.setCode, s.collectorNumber, s.finish])).toEqual([["o-a", "mh2", "1", "foil"], ["o-b", "c21", "3", "nonfoil"], ["o-c", "cmm", "5", "nonfoil"]]);
    expect(out?.[0].scryfallId).toBe("sf-mh2");
  });
  it("is null for a printing coming in that does not exist, or is not made in that finish", () => {
    expect(swapSnaps("proposer", [snap("recipient", "o-a")], { add: { "o-a": "zzz|1|foil" }, remove: {} }, catalog)).toBeNull();
    expect(swapSnaps("proposer", [snap("recipient", "o-a")], { add: { "o-a": "mh2|1|etched" }, remove: {} }, catalog)).toBeNull();
  });
});

describe("the trade confirm reads", () => {
  const facts = (o: Partial<TradeFacts> = {}): TradeFacts => ({
    status: "traded", proposerUserId: P, recipientUserId: R, round: 1, createdAt: new Date("2026-11-20T00:00:00Z"), endedByUserId: null,
    proposerMarkedAt: new Date("2026-12-03T00:00:00Z"), recipientMarkedAt: new Date("2026-12-03T06:00:00Z"), ...o,
  });

  it("Traded reached at the second mark; unconfirmed waits on the reader until the fold, then stops", () => {
    expect(tradedAtOf(facts())?.toISOString()).toBe("2026-12-03T06:00:00.000Z");
    expect(rowState(facts(), P, NOW, false).waitsOnYou).toBe(true);
    const late = new Date(Date.parse("2026-12-03T06:00:00Z") + TRADE_FOLD_DAYS * 86_400_000 + 1);
    expect(rowState(facts(), P, late, false).waitsOnYou).toBe(false);
  });

  it("a confirmed side stops waiting; the other still does", () => {
    const t = facts({ proposerConfirmedAt: NOW });
    expect(confirmedBy(t, P)).toBe(true);
    expect(rowState(t, P, NOW, false).waitsOnYou).toBe(false);
    expect(rowState(t, R, NOW, false).waitsOnYou).toBe(true);
  });
});

describe("one-sided confirm: a row after the reader's own mark", () => {
  const one = (o: Partial<TradeFacts> = {}): TradeFacts => ({
    status: "accepted", proposerUserId: P, recipientUserId: R, round: 1, createdAt: new Date("2026-11-20T00:00:00Z"), endedByUserId: null,
    proposerMarkedAt: new Date("2026-12-04T00:00:00Z"), recipientMarkedAt: null, ...o,
  });

  it("waits on the marker until they confirm, then stops; the friend's row is the friend marking", () => {
    expect(rowState(one(), P, NOW, false)).toEqual({ state: "youMarked", waitsOnYou: true, byYou: true });
    expect(rowState(one({ proposerConfirmedAt: NOW }), P, NOW, false).waitsOnYou).toBe(false);
    expect(rowState(one(), R, NOW, false).state).toBe("themMarked");
  });

  it("folds 3 days after the reader's own mark, not the friend's", () => {
    const late = new Date(Date.parse("2026-12-04T00:00:00Z") + TRADE_FOLD_DAYS * 86_400_000 + 1);
    expect(rowState(one(), P, late, false).waitsOnYou).toBe(false);
    expect(rowState(one({ recipientMarkedAt: null }), R, late, false).waitsOnYou).toBe(true);
  });
});

describe("SQL shapes", () => {
  const dialect = new PgDialect();
  const flat = (q: ReturnType<typeof claimQuery>) => dialect.sqlToQuery(q).sql.replace(/\s+/g, " ");

  it("a claim needs the reader's OWN mark on an accepted or traded trade, so a rescinded trade claims nothing", () => {
    const q = flat(claimQuery("user_p", "t1", "c1"));
    expect(q).toContain("ctr.status in ('accepted', 'traded')");
    expect(q).toMatch(/ctr\.proposer_user_id = \$\d+ and ctr\.proposer_marked_at is not null and ctr\.proposer_confirmed_at is null/);
    expect(q).toMatch(/ctr\.recipient_user_id = \$\d+ and ctr\.recipient_marked_at is not null and ctr\.recipient_confirmed_at is null/);
    expect(q).not.toContain("'rescinded'");
  });

  it("the settle records a write that landed even when a rescind won the race after the claim", () => {
    const q = flat(settleQuery("user_p", "t1", NOW, true, "c1"));
    expect(q).toContain("str.status in ('accepted', 'traded', 'rescinded')");
    expect(q).toMatch(/str\.proposer_marked_at is not null and str\.proposer_confirmed_at is null/);
    expect(q).toMatch(/str\.recipient_marked_at is not null and str\.recipient_confirmed_at is null/);
  });
  it("the snapshot reads the giver's own holdings by the card's side, with qualified aliases", () => {
    const { sql: text } = dialect.sqlToQuery(snapshotRoundQuery("t1", 2));
    expect(text).toContain("case when sc.side = 'proposer' then str.proposer_user_id else str.recipient_user_id end");
    expect(text).toContain("order by sc.side, sc.oracle_id, ci.quantity desc, ci.added_at asc nulls last");
    expect(text).toContain("stc.side = sh.side and stc.oracle_id = sh.oracle_id");
    // A printing the offer named is never written over.
    expect(text).toContain("stc.set_code is null");
  });

  it("the Trades history joins the viewer's friendship, ignores the clear columns, pages by cursor and qualifies its card subquery", () => {
    const now = new Date("2026-12-04T00:00:00Z");
    const first = dialect.sqlToQuery(tradeRowsQuery("user_v", null, now, { cursor: null })).sql;
    expect(first).toMatch(/lfl\.user_id = \$\d+/);
    expect(first).toContain("ltc.trade_id = ltr.id and ltc.round = ltr.round");
    expect(first).not.toContain("proposer_cleared_at");
    expect(first).toContain("order by ltr.created_at desc, ltr.id desc");
    expect(first).not.toContain("(ltr.created_at, ltr.id) <");
    const cursor = { createdAt: "2026-11-01T00:00:00.000000Z", id: "11111111-1111-4111-8111-111111111111" };
    expect(dialect.sqlToQuery(tradeRowsQuery("user_v", null, now, { cursor })).sql).toContain("(ltr.created_at, ltr.id) <");
    // The Friends pages' read still hides what the reader cleared.
    expect(dialect.sqlToQuery(tradeRowsQuery("user_v", null, now)).sql).toContain("proposer_cleared_at");
  });
});
