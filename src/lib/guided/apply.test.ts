import { TransactionRollbackError, type SQL } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";
import { beforeEach, describe, expect, it, vi } from "vitest";

const calls: { op: string; arg?: unknown }[] = [];
let live: string[] = [];
let locked: string[] = [];
let deckRow: { id: string }[] = [{ id: "d" }];

vi.mock("../decks/locks", async () => {
  const { sql } = await import("drizzle-orm");
  return { notLiveLocked: () => sql`not_live_locked`, liveLockedIds: async () => new Set(locked), pruneOrphanLocks: async () => { calls.push({ op: "pruneLocks" }); } };
});
vi.mock("../decks/fill-passes", () => ({ recordFillPass: async (_tx: unknown, args: unknown) => { calls.push({ op: "pass", arg: args }); return "p"; } }));
vi.mock("../decks/prune-proxies", () => ({ pruneOrphanProxies: async () => { calls.push({ op: "pruneProxies" }); } }));

import { applyGuidedDraftIn, applyGuidedPairsIn } from "./apply";

// A transaction stub: the first select is the deck row lock, the second the deck's list.
function tx() {
  let selects = 0;
  const chain = (rows: unknown[]) => {
    const c: Record<string, unknown> = { from: () => c, where: () => c, for: () => Promise.resolve(rows), then: (f: (r: unknown[]) => unknown) => Promise.resolve(rows).then(f) };
    return c;
  };
  return {
    select: () => (selects++ === 0 ? chain(deckRow) : chain(live.map((oracleId) => ({ oracleId, quantity: oracleId === "b" ? 2 : 1, auto: oracleId === "a" })))),
    delete: () => ({ where: () => { calls.push({ op: "delete" }); return Promise.resolve(); } }),
    insert: () => ({ values: (v: unknown) => { calls.push({ op: "insert", arg: v }); return Promise.resolve(); } }),
  } as never;
}

const pair = (cutId: string, addId: string) => ({ cutId, addId });

describe("applyGuidedPairsIn", () => {
  beforeEach(() => { calls.length = 0; live = ["a", "b", "c"]; locked = []; deckRow = [{ id: "d" }]; });

  it("cuts and adds each pair as auto rows, records them as the run's guided pass, then prunes the cut cards' statements", async () => {
    expect(await applyGuidedPairsIn(tx(), "u", "d", [pair("a", "x"), pair("b", "y")], "Elves")).toBe(2);
    expect(calls.map((c) => c.op)).toEqual(["delete", "insert", "pass", "pruneProxies", "pruneLocks"]);
    expect(calls[2].arg).toEqual({
      deckId: "d", kind: "guided", origin: null, strategyLabel: "Elves", openSlots: 0,
      rows: [{ oracleId: "x", quantity: 1 }, { oracleId: "y", quantity: 1 }],
      cuts: [{ addId: "x", cutId: "a", quantity: 1, auto: true }, { addId: "y", cutId: "b", quantity: 2, auto: false }],
    });
    expect(calls[1].arg).toEqual([
      { deckId: "d", oracleId: "x", quantity: 1, auto: true },
      { deckId: "d", oracleId: "y", quantity: 1, auto: true },
    ]);
  });

  it("skips a pair whose cut is gone, locked, or whose add is already in the deck", async () => {
    locked = ["b"];
    expect(await applyGuidedPairsIn(tx(), "u", "d", [pair("gone", "x"), pair("b", "y"), pair("a", "c"), pair("c", "z")])).toBe(1);
    expect(calls[1].arg).toEqual([{ deckId: "d", oracleId: "z", quantity: 1, auto: true }]);
  });

  it("writes nothing when the deck is not the reader's, or nothing applies", async () => {
    deckRow = [];
    expect(await applyGuidedPairsIn(tx(), "u", "d", [pair("a", "x")])).toBe(0);
    deckRow = [{ id: "d" }];
    expect(await applyGuidedPairsIn(tx(), "u", "d", [pair("zz", "x")])).toBe(0);
    expect(calls).toEqual([]);
  });
});

describe("applyGuidedDraftIn", () => {
  type Row = { oracleId: string; quantity: number; auto: boolean };
  // The deck row (commander, partner), then the deck's list; the writes run on a savepoint whose delete answers `deleted` and
  // whose insert answers `inserted` (null: everything asked for), as the guarded writes would.
  function draftTx(rows: Row[], opts: { deck?: unknown[]; deleted?: (ids: string[]) => string[]; inserted?: string[] | null; copies?: number } = {}) {
    let selects = 0;
    const chain = (out: unknown[]) => {
      const c: Record<string, unknown> = { from: () => c, where: () => c, for: () => Promise.resolve(out), then: (f: (r: unknown[]) => unknown) => Promise.resolve(out).then(f) };
      return c;
    };
    let asked: string[] = [];
    const sp = {
      select: () => ({ from: () => ({ where: () => Promise.resolve([{ copies: opts.copies ?? 0 }]) }) }),
      delete: () => ({ where: (w: SQL) => ({ returning: () => { calls.push({ op: "delete", arg: new PgDialect().sqlToQuery(w.getSQL()).sql }); return Promise.resolve((opts.deleted ?? ((ids) => ids))(asked).map((oracleId) => ({ oracleId }))); } }) }),
      insert: () => ({ values: (v: { oracleId: string }[]) => ({ onConflictDoNothing: () => ({ returning: () => {
        calls.push({ op: "insert", arg: v });
        return Promise.resolve(v.filter((r) => !opts.inserted || opts.inserted.includes(r.oracleId)).map((r) => ({ oracleId: r.oracleId })));
      } }) }) }),
      rollback: () => { throw new TransactionRollbackError(); },
    };
    return {
      select: () => (selects++ === 0 ? chain(opts.deck ?? [{ id: "d", commander: "cmdr", partner: null }]) : chain(rows)),
      transaction: async (fn: (s: typeof sp) => Promise<unknown>) => {
        // Every cut the plan asks for: read off the rows the deck holds that the draft leaves out.
        asked = rows.map((r) => r.oracleId);
        try { return await fn(sp); } catch (err) { calls.push({ op: "rolledBack" }); throw err; }
      },
    } as never;
  }
  const auto = (oracleId: string, quantity = 1): Row => ({ oracleId, quantity, auto: true });
  const draftCard = (oracleId: string, quantity = 1, land = false) => ({ oracleId, quantity, land, role: null, reason: null });

  beforeEach(() => { calls.length = 0; locked = []; });

  it("lands the draft over the untouched fill as one guided pass whose cuts Undo puts back", async () => {
    const fill = [auto("a"), auto("b"), auto("forest", 97)];
    const out = await applyGuidedDraftIn(draftTx(fill), "u", "d", { start: fill, kept: [], draft: [draftCard("a"), draftCard("x"), draftCard("forest", 97, true)] }, "Elves");
    expect(out).toEqual({ added: 1, cut: 1, trimmed: [], heldBack: [] });
    expect(calls.map((c) => c.op)).toEqual(["delete", "insert", "pruneProxies", "pruneLocks", "pass"]);
    expect(calls[1].arg).toEqual([{ deckId: "d", oracleId: "x", quantity: 1, auto: true }]);
    expect(calls[4].arg).toEqual({
      deckId: "d", kind: "guided", origin: null, strategyLabel: "Elves", openSlots: 0,
      rows: [{ oracleId: "x", quantity: 1 }], cuts: [{ addId: "x", cutId: "b", quantity: 1, auto: true }],
    });
  });

  it("deletes only the planned cuts: app cards at the copies the plan saw, not locked", async () => {
    const fill = [auto("a"), auto("b"), auto("forest", 97)];
    await applyGuidedDraftIn(draftTx(fill), "u", "d", { start: fill, kept: [], draft: [draftCard("a"), draftCard("x"), draftCard("forest", 97, true)] });
    const where = calls.find((c) => c.op === "delete")?.arg as string;
    expect(where).toBe('("deck_cards"."deck_id" = $1 and "deck_cards"."auto" = $2 and not_live_locked and ("deck_cards"."quantity" = $3 and "deck_cards"."oracle_id" in ($4)))');
  });

  it("makes no delete when the plan cuts nothing", async () => {
    // An empty start: the draft only adds, and an empty or() must never reach the delete as "every app card".
    const out = await applyGuidedDraftIn(draftTx([]), "u", "d", { start: [], kept: [], draft: [draftCard("x")] });
    expect(out?.added).toBe(1);
    expect(calls.some((c) => c.op === "delete")).toBe(false);
  });

  it("writes nothing when a hand-add during the wait would carry the deck past its body", async () => {
    const fill = [auto("a"), auto("b"), auto("forest", 97)];
    const out = await applyGuidedDraftIn(draftTx(fill, { copies: 100 }), "u", "d", { start: fill, kept: [], draft: [draftCard("a"), draftCard("x"), draftCard("forest", 97, true)] });
    expect(out).toEqual({ added: 0, cut: 0, trimmed: [], heldBack: [] });
    expect(calls.map((c) => c.op)).toContain("rolledBack");
    expect(calls.some((c) => c.op === "pass")).toBe(false);
  });

  it("leaves the deck's commander out of a draft that names it", async () => {
    const fill = [auto("a"), auto("forest", 97)];
    await applyGuidedDraftIn(draftTx(fill), "u", "d", { start: fill, kept: [], draft: [draftCard("cmdr"), draftCard("x"), draftCard("forest", 97, true)] });
    expect(calls.find((c) => c.op === "insert")?.arg).toEqual([{ deckId: "d", oracleId: "x", quantity: 1, auto: true }]);
  });

  it("pairs a cut whose add lost the race with an add that landed", async () => {
    const fill = [auto("a"), auto("b"), auto("forest", 97)];
    const out = await applyGuidedDraftIn(draftTx(fill, { inserted: ["y"] }), "u", "d", {
      start: fill, kept: [], draft: [draftCard("x"), draftCard("y"), draftCard("forest", 97, true)],
    });
    expect(out).toMatchObject({ added: 1, cut: 2 });
    const pass = calls.find((c) => c.op === "pass")!.arg as { rows: unknown; cuts: { addId: string; cutId: string }[] };
    expect(pass.rows).toEqual([{ oracleId: "y", quantity: 1 }]);
    expect(pass.cuts).toEqual([{ addId: "y", cutId: "a", quantity: 1, auto: true }, { addId: "y", cutId: "b", quantity: 1, auto: true }]);
  });

  it("rolls the savepoint back when a planned cut changed under the run, so the deck never passes its body", async () => {
    const fill = [auto("a"), auto("b"), auto("forest", 97)];
    const out = await applyGuidedDraftIn(draftTx(fill, { deleted: () => ["a"] }), "u", "d", {
      start: fill, kept: [], draft: [draftCard("x"), draftCard("y"), draftCard("forest", 97, true)],
    });
    expect(out).toMatchObject({ added: 0, cut: 0 });
    expect(calls.map((c) => c.op)).toEqual(["delete", "rolledBack"]);
  });

  it("rolls the savepoint back and records nothing when every add lost the race", async () => {
    const fill = [auto("a"), auto("forest", 98)];
    const out = await applyGuidedDraftIn(draftTx(fill, { inserted: [] }), "u", "d", { start: fill, kept: [], draft: [draftCard("x"), draftCard("forest", 98, true)] });
    expect(out).toEqual({ added: 0, cut: 0, trimmed: [], heldBack: [] });
    expect(calls.map((c) => c.op)).toEqual(["delete", "insert", "rolledBack"]);
  });

  it("writes nothing when no add fits, and reports it", async () => {
    const fill = [auto("a")];
    const out = await applyGuidedDraftIn(draftTx([...fill, { oracleId: "mine", quantity: 98, auto: false }]), "u", "d", { start: fill, kept: ["a"], draft: [draftCard("x"), draftCard("y")] });
    expect(out).toEqual({ added: 0, cut: 0, trimmed: ["y", "x"], heldBack: [] });
    expect(calls).toEqual([]);
  });

  it("answers null and writes nothing when the deck is not the reader's", async () => {
    expect(await applyGuidedDraftIn(draftTx([], { deck: [] }), "u", "d", { start: [], kept: [], draft: [draftCard("x")] })).toBeNull();
    expect(calls).toEqual([]);
  });
});
