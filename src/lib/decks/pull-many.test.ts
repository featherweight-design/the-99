import { beforeEach, describe, expect, it, vi } from "vitest";

// Pull these (held copies P2): which decks it locks, which pulls it passes by, when it refuses, and how its Undo puts
// every card back or none. The pull's own guards are `pullInTx`'s and the undo's checks `undoPullInTx`'s, mocked here.

const SOURCE = "c-elves";
const ASKING = "m-thranduil";
const OTHER = "x-other";

const fx = vi.hoisted(() => ({
  decks: [] as { id: string; name: string }[],
  locked: [] as string[][],
  pulls: new Map<string, { ok: true } | { ok: false; message: string; skip?: string }>(),
  undos: new Map<string, boolean>(),
  undone: [] as string[],
  undoArgs: [] as Record<string, unknown>[],
  claims: new Map<string, { id: string; name: string }[]>(),
  claimsThrow: false,
}));

vi.mock("../../db", () => {
  const chain = () => {
    const c: Record<string, unknown> = {};
    for (const k of ["from", "where"]) c[k] = () => c;
    c.then = (ok: (v: unknown) => unknown) => Promise.resolve(fx.decks).then(ok);
    return c;
  };
  return { db: { select: () => chain(), transaction: async (fn: (tx: unknown) => unknown) => fn({}) } };
});
vi.mock("./availability-query", () => ({
  loadAvailability: vi.fn(async (_u: string, opts: { oracleIds: string[] }) => {
    if (fx.claimsThrow) throw new Error("read failed");
    return new Map(opts.oracleIds.map((id) => [id, {
      claims: (fx.claims.get(id) ?? [{ id: SOURCE, name: "Elves" }]).map((d) => ({ ...d, mature: true })),
    }]));
  }),
}));
vi.mock("./pull", () => ({
  lockDecksInOrder: vi.fn(async (_tx: unknown, ids: string[]) => { fx.locked.push([...ids]); return ids; }),
  pullInTx: vi.fn(async (_tx: unknown, a: { oracleId: string }) => {
    const r = fx.pulls.get(a.oracleId) ?? { ok: true };
    return r.ok ? { ok: true, draft: { quantity: 1, auto: false }, versionId: "v3", release: "2026-12-19T00:00:00.000Z", printing: null } : r;
  }),
}));
vi.mock("./pull-undo", () => ({
  undoPullInTx: vi.fn(async (_tx: unknown, p: { oracleId: string }) => {
    fx.undoArgs.push(p);
    if (fx.undos.get(p.oracleId) === false) return { ok: false, deckName: "Elves" };
    fx.undone.push(p.oracleId);
    return { ok: true };
  }),
}));

import { PULL_MANY_MAX, pullManyFromDeck, undoPullMany } from "./pull-many";
import { deckRefusalCopy } from "../copy/deck-versioning";

const USER = "u1";
const card = (oracleId: string) => ({
  oracleId, draft: { quantity: 1, auto: false }, versionId: "v3", release: "2026-12-19T00:00:00.000Z", printing: null,
});

beforeEach(() => {
  fx.decks = [{ id: SOURCE, name: "Elves" }, { id: ASKING, name: "Thranduil" }];
  fx.locked = [];
  fx.pulls = new Map();
  fx.undos = new Map();
  fx.undone = [];
  fx.undoArgs = [];
  fx.claims = new Map();
  fx.claimsThrow = false;
});

describe("pullManyFromDeck", () => {
  it("pulls every card in one transaction, locking every party once, in sorted order", async () => {
    fx.claims.set("b", [{ id: SOURCE, name: "Elves" }, { id: OTHER, name: "Other" }]);
    const r = await pullManyFromDeck({ userId: USER, sourceDeckId: SOURCE, askingDeckId: ASKING, oracleIds: ["a", "b", "c", "a"] });
    expect(r.ok && r.pulled.map((p) => p.oracleId)).toEqual(["a", "b", "c"]);
    expect(r.ok && r.deckName).toBe("Elves");
    expect(fx.locked).toEqual([[SOURCE, ASKING, OTHER].sort()]);
  });

  it("passes by a card the pull refuses (locked, commander) and counts only what moved", async () => {
    fx.pulls.set("b", { ok: false, message: "locked" });
    fx.pulls.set("c", { ok: false, message: deckRefusalCopy.isCommander });
    const r = await pullManyFromDeck({ userId: USER, sourceDeckId: SOURCE, askingDeckId: ASKING, oracleIds: ["a", "b", "c"] });
    expect(r.ok && r.pulled.map((p) => p.oracleId)).toEqual(["a"]);
  });

  it("refuses with the first refusal when nothing moved", async () => {
    fx.pulls.set("a", { ok: false, message: "locked" });
    fx.pulls.set("b", { ok: false, message: deckRefusalCopy.isCommander });
    expect(await pullManyFromDeck({ userId: USER, sourceDeckId: SOURCE, askingDeckId: ASKING, oracleIds: ["a", "b"] }))
      .toEqual({ ok: false, message: "locked" });
  });

  it("refuses a deck that is not the reader's before any lock, and a pull from itself", async () => {
    fx.decks = [{ id: ASKING, name: "Thranduil" }];
    expect(await pullManyFromDeck({ userId: USER, sourceDeckId: SOURCE, askingDeckId: ASKING, oracleIds: ["a"] }))
      .toEqual({ ok: false, message: deckRefusalCopy.deckNotFound });
    expect(await pullManyFromDeck({ userId: USER, sourceDeckId: ASKING, askingDeckId: ASKING, oracleIds: ["a"] }))
      .toEqual({ ok: false, message: deckRefusalCopy.pullFromSelf });
    expect(fx.locked).toEqual([]);
  });

  it("refuses an empty or oversized ask", async () => {
    const many = Array.from({ length: PULL_MANY_MAX + 1 }, (_, i) => `o${i}`);
    for (const oracleIds of [[], many]) {
      expect((await pullManyFromDeck({ userId: USER, sourceDeckId: SOURCE, askingDeckId: ASKING, oracleIds })).ok).toBe(false);
    }
    expect(fx.locked).toEqual([]);
  });

  it("still locks the two decks when the claimant read fails", async () => {
    fx.claimsThrow = true;
    await pullManyFromDeck({ userId: USER, sourceDeckId: SOURCE, askingDeckId: ASKING, oracleIds: ["a"] });
    expect(fx.locked).toEqual([[SOURCE, ASKING].sort()]);
  });
});

describe("undoPullMany", () => {
  it("puts every card back, newest pull first", async () => {
    const r = await undoPullMany({ userId: USER, sourceDeckId: SOURCE, askingDeckId: ASKING, pulled: [card("a"), card("b")] });
    expect(r.ok).toBe(true);
    expect(fx.undone).toEqual(["b", "a"]);
    expect(fx.locked).toEqual([[SOURCE, ASKING].sort()]);
  });

  it("locks every claimant the pull locked, and reads no deck or reader from the token", async () => {
    fx.claims.set("a", [{ id: SOURCE, name: "Elves" }, { id: OTHER, name: "Other" }]);
    const forged = { ...card("a"), sourceDeckId: "z-foreign", userId: "u2", askingDeckId: "z-foreign" };
    const r = await undoPullMany({ userId: USER, sourceDeckId: SOURCE, askingDeckId: ASKING, pulled: [forged] });
    expect(r.ok && r.claimants).toEqual([SOURCE, ASKING, OTHER].sort());
    expect(fx.locked).toEqual([[SOURCE, ASKING, OTHER].sort()]);
    expect(fx.undoArgs[0]).toMatchObject({ userId: USER, sourceDeckId: SOURCE, askingDeckId: ASKING });
  });

  it("refuses, naming the deck, when any card cannot go back", async () => {
    fx.undos.set("a", false);
    expect(await undoPullMany({ userId: USER, sourceDeckId: SOURCE, askingDeckId: ASKING, pulled: [card("a"), card("b")] }))
      .toEqual({ ok: false, deckName: "Elves" });
  });

  it("refuses a malformed token without locking anything", async () => {
    for (const bad of [{ oracleId: "a" }, { ...card("a"), draft: { quantity: 0, auto: false } }, null]) {
      expect(await undoPullMany({ userId: USER, sourceDeckId: SOURCE, askingDeckId: ASKING, pulled: [bad] }))
        .toEqual({ ok: false, deckName: null });
    }
    expect(fx.locked).toEqual([]);
  });

  it("refuses a deck that is not the reader's", async () => {
    fx.decks = [{ id: SOURCE, name: "Elves" }];
    expect(await undoPullMany({ userId: USER, sourceDeckId: SOURCE, askingDeckId: ASKING, pulled: [card("a")] }))
      .toEqual({ ok: false, deckName: null });
  });
});
