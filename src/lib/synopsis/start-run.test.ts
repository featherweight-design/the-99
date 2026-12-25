// `startRun` under the deck row's lock (found/notices-synopsis-stale-list-window): the list the
// write read must still be the live one when the reservation is made, or the write refuses with
// nothing reserved. The lock itself is a fact about two connections, and `probe:synopsis`'s race
// proves it; this proves the refusal comes before the charge.
import { PgDialect } from "drizzle-orm/pg-core";
import type { SQL } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { listFingerprint } from "../profile/fingerprint";
import type { ProfileHead } from "../profile/load";

/** Each awaited select, in order: the locked deck row, then the stored reading. */
const queue: unknown[][] = [];
/** Every `where` clause a select was given, so a test can read the predicate a query emitted. */
const wheres: unknown[] = [];
function chain() {
  const q: Record<string, unknown> = {};
  for (const m of ["from", "for", "limit", "orderBy", "innerJoin"]) q[m] = () => q;
  q.where = (w: unknown) => { wheres.push(w); return q; };
  q.then = (ok: (v: unknown) => unknown, bad: (e: unknown) => unknown) => Promise.resolve(queue.shift() ?? []).then(ok, bad);
  return q;
}
const tx = { select: () => chain(), insert: vi.fn() };
vi.mock("../../db", () => ({ db: { transaction: async (fn: (t: unknown) => unknown) => fn(tx), select: () => chain() } }));
const reserveModelCall = vi.fn();
vi.mock("../model/allowance", () => ({
  reserveModelCall: (...a: unknown[]) => reserveModelCall(...a),
  AllowanceSpentError: class extends Error { constructor(public refused: string) { super(refused); } },
  recordModelUsage: vi.fn(),
  settleModelCall: vi.fn(),
}));
vi.mock("./reaper", () => ({ reapSynopses: async () => {} }));
const liveOffendingIds = vi.fn(async (): Promise<string[]> => []);
vi.mock("../notices/read", async (orig) => ({ ...(await orig<object>()), liveOffendingIds: () => liveOffendingIds() }));
let head: ProfileHead | null = null;
vi.mock("../profile/load", async (orig) => ({ ...(await orig<object>()), readProfileHead: async () => head }));

const { startRun } = await import("./generate");

const HEAD: ProfileHead = {
  deckId: "deck", userId: "user", commanderOracleId: "cmdr", partnerOracleId: null, declaredBracket: null,
  cards: [{ oracleId: "a", quantity: 1 }, { oracleId: "b", quantity: 1 }],
};
const LIST = listFingerprint(HEAD);
const start = () => startRun("deck", "user", LIST, "stub", new Date(), null, true, undefined, undefined, undefined, undefined);

describe("startRun: the list under the lock", () => {
  beforeEach(() => {
    queue.length = 0;
    reserveModelCall.mockReset();
    // Stops the run at the reservation, so reaching it is observable without the rest of the write.
    reserveModelCall.mockResolvedValue({ refused: "allowance" });
    head = HEAD;
  });

  it("reserves when the list is the one the write read", async () => {
    queue.push([{ commander: "cmdr", partner: null }], [{ fingerprint: LIST, profileVersion: 1, dirty: false }]);
    expect(await start()).toEqual({ kind: "allowance" });
    expect(reserveModelCall).toHaveBeenCalledOnce();
  });

  it("refuses, reserving nothing, when a card moved after the reading was read", async () => {
    head = { ...HEAD, cards: [...HEAD.cards, { oracleId: "c", quantity: 1 }] };
    queue.push([{ commander: "cmdr", partner: null }], [{ fingerprint: LIST, profileVersion: 1, dirty: false }]);
    expect(await start()).toEqual({ kind: "no_reading" });
    expect(reserveModelCall).not.toHaveBeenCalled();
  });

  it("refuses when the reading was marked dirty by an edit in between", async () => {
    queue.push([{ commander: "cmdr", partner: null }], [{ fingerprint: LIST, profileVersion: 1, dirty: true }]);
    expect(await start()).toEqual({ kind: "no_reading" });
    expect(reserveModelCall).not.toHaveBeenCalled();
  });

  // The case only the `list` clause catches: an edit AND its re-analysis both landed in between,
  // so the stored reading is clean and describes the live list, but not the list this write read.
  it("refuses when the deck was re-analyzed for the new list in between", async () => {
    head = { ...HEAD, cards: [...HEAD.cards, { oracleId: "c", quantity: 1 }] };
    queue.push([{ commander: "cmdr", partner: null }], [{ fingerprint: listFingerprint(head), profileVersion: 1, dirty: false }]);
    expect(await start()).toEqual({ kind: "no_reading" });
    expect(reserveModelCall).not.toHaveBeenCalled();
  });

  it("refuses when the deck is not the reader's", async () => {
    queue.push([], [{ fingerprint: LIST, profileVersion: 1, dirty: false }]);
    expect(await start()).toEqual({ kind: "no_reading" });
    expect(reserveModelCall).not.toHaveBeenCalled();
  });
});

// THE FREE METHOD-CHANGE REWRITE (plan 7.4, audit rules 1 and 11): reserved as a `system` call,
// capped at two per deck per contract, and decided under the deck's lock. A refused free press
// falls through to the PLAYER path, reuse check and allowance included.
describe("startRun: the free method-change rewrite", () => {
  const free = () => startRun("deck", "user", LIST, "stub", new Date(), null, true, 0, false, 8, "free");
  const run = (status: string, ok: boolean) => ({ status, content: ok ? { verdicts: [{ section: "overview", status: "ok" }] } : null });
  /** deck row, stored reading, then the free-run count (the queue is read in this order). */
  const lock = (runs: ReturnType<typeof run>[]) => {
    queue.push([{ commander: "cmdr", partner: null }], [{ fingerprint: LIST, profileVersion: 1, dirty: false }], runs);
  };

  beforeEach(() => {
    queue.length = 0;
    reserveModelCall.mockReset();
    tx.insert.mockReset();
    tx.insert.mockReturnValue({ values: () => ({ returning: async () => [{ id: "run-1" }] }) });
    reserveModelCall.mockResolvedValue({ id: "call-1" });
    head = HEAD;
  });

  it("reserves the first attempt as a system call, which skips the reuse check", async () => {
    lock([]);
    queue.push([{ id: "sentinel-reuse-row" }]);
    expect(await free()).toEqual({ kind: "started", runId: "run-1", callId: "call-1" });
    expect(reserveModelCall).toHaveBeenCalledWith(tx, "user", "synopsis", "stub", expect.any(Date), "system", 1);
    // A reuse check would have consumed the sentinel: the system path never makes one.
    expect(queue).toHaveLength(1);
  });

  it("reserves the second attempt after a failed first one", async () => {
    lock([run("done", false)]);
    await free();
    expect(reserveModelCall.mock.calls[0][5]).toBe("system");
  });

  // The cap: a third attempt is not free. It becomes the PAID rewrite, which reserves under the
  // player's allowance and bypasses reuse for any overview below the new contract.
  // The cap, from a stale press: the tab shown "free" must never become a charge.
  it("refuses a THIRD free attempt, whatever the two settled as, reserving and charging nothing", async () => {
    lock([run("done", false), run("pending", false)]);
    expect(await free()).toEqual({ kind: "free_gone" });
    expect(reserveModelCall).not.toHaveBeenCalled();
  });

  it("a press that already knew the tries were spent is the paid fallback, under the player's allowance", async () => {
    lock([run("done", false), run("done", false)]);
    queue.push([]);
    const paid = await startRun("deck", "user", LIST, "stub", new Date(), null, true, 0, false, 8, "paid");
    expect(reserveModelCall.mock.calls[0][5]).toBe("player");
    expect(paid.kind).toBe("started");
  });

  it("the paid fallback is still the player's: a spent allowance refuses it", async () => {
    lock([run("done", false), run("done", false)]);
    reserveModelCall.mockResolvedValue({ refused: "allowance" });
    expect(await startRun("deck", "user", LIST, "stub", new Date(), null, true, 0, false, 8, "paid")).toEqual({ kind: "allowance" });
  });

  it("the paid fallback hands back an overview a concurrent rewrite already wrote at the new contract", async () => {
    lock([run("done", false), run("done", false)]);
    queue.push([{ id: "syn-new" }], [{ id: "syn-new", content: { verdicts: [] } }]);
    expect((await startRun("deck", "user", LIST, "stub", new Date(), null, true, 0, false, 8, "paid")).kind).toBe("reused");
  });

  it("the paid rewrite's reuse check only counts an overview already at contract 13, so an 11 or 12 row never blocks it", async () => {
    lock([run("done", false), run("done", false)]);
    queue.push([]);
    wheres.length = 0;
    await startRun("deck", "user", LIST, "stub", new Date(), null, true, 0, false, 8, "paid");
    const dialect = new PgDialect();
    const reuse = wheres.map((w) => dialect.sqlToQuery(w as SQL)).find((q) => /"contract_version" >= \$/.test(q.sql));
    expect(reuse, "the reuse query carries a contract_version >= predicate").toBeDefined();
    expect(reuse!.params).toContain(13);
  });

  it("a rewrite that produced an overview since the press read it returns that overview, reserving nothing", async () => {
    lock([run("done", true)]);
    queue.push([{ id: "syn-new", content: { verdicts: [] } }]);
    expect((await free()).kind).toBe("reused");
    expect(reserveModelCall).not.toHaveBeenCalled();
  });

  it("does so for a section retry too, even with the allowance spent", async () => {
    lock([run("done", true)]);
    queue.push([{ id: "syn-new", content: { verdicts: [] } }]);
    reserveModelCall.mockResolvedValue({ refused: "allowance" });
    const retry = await startRun("deck", "user", LIST, "stub", new Date(), "syn-old", false, 0, false, 8, "free");
    expect(retry.kind).toBe("reused");
    expect(reserveModelCall).not.toHaveBeenCalled();
  });

  it("a press that never asked for a free run never reads the count", async () => {
    queue.push([{ commander: "cmdr", partner: null }], [{ fingerprint: LIST, profileVersion: 1, dirty: false }], []);
    await start();
    expect(reserveModelCall.mock.calls[0][5]).toBe("player");
    // Only the reuse check read after the reservation, not the free-run count.
    expect(queue).toHaveLength(0);
  });
});

// The legality check under the lock (deck notices HANDOFF §6): an illegal deck's write is withheld
// before anything is reserved.
describe("startRun: the legality check under the lock", () => {
  const startIt = () => startRun("deck", "user", LIST, "stub", new Date(), null, true, 0, false, undefined, null);

  beforeEach(() => {
    queue.length = 0;
    reserveModelCall.mockReset();
    reserveModelCall.mockResolvedValue({ refused: "allowance" });
    liveOffendingIds.mockReset();
    liveOffendingIds.mockResolvedValue(["banned"]);
    head = HEAD;
  });

  it("withholds the write when the deck holds an illegal card, and reserves nothing", async () => {
    queue.push([{ commander: "cmdr", partner: null }], [{ fingerprint: LIST, profileVersion: 1, dirty: false }]);
    expect(await startIt()).toEqual({ kind: "illegal" });
    expect(liveOffendingIds).toHaveBeenCalledOnce();
    expect(reserveModelCall).not.toHaveBeenCalled();
  });
});

describe("startRun: a rewrite for the player's note", () => {
  const forNote = (moved: boolean) => startRun("deck", "user", LIST, "stub", new Date(), null, true, 0, false, 13, null, 1, { note: " Go wide. ", replaces: moved ? new Date("2026-12-25T10:00:00Z") : null });
  const values = vi.fn(() => ({ returning: async () => [{ id: "run-1" }] }));
  const lock = () => queue.push([{ commander: "cmdr", partner: null }], [{ fingerprint: LIST, profileVersion: 1, dirty: false }]);
  beforeEach(() => {
    queue.length = 0;
    wheres.length = 0;
    head = HEAD;
    liveOffendingIds.mockReset();
    liveOffendingIds.mockResolvedValue([]);
    values.mockClear();
    reserveModelCall.mockReset();
    reserveModelCall.mockResolvedValue({ id: "call-1" });
    tx.insert.mockReset();
    tx.insert.mockReturnValue({ values });
  });
  const reuse = () => wheres.map((w) => new PgDialect().sqlToQuery(w as SQL)).find((q) => q.sql.includes("win_note"));

  it("counts only an overview written from this very note since the one it replaces, and stamps the note on the run", async () => {
    lock();
    queue.push([]);
    expect((await forNote(true)).kind).toBe("started");
    expect(reuse()?.sql).toMatch(/btrim\(coalesce\("deck_synopses"\."win_note", ''\)\) = \$/);
    expect(reuse()?.params).toContain("Go wide.");
    // Going back to an earlier note must not find the overview written from it before: the press would write nothing, every time.
    expect(reuse()?.sql).toMatch(/"deck_synopses"\."created_at" > \$/);
    expect(values).toHaveBeenCalledWith(expect.objectContaining({ winNote: " Go wide. " }));
  });

  it("hands back the one a concurrent press already wrote from it", async () => {
    lock();
    queue.push([{ id: "syn-new" }], [{ id: "syn-new", content: { verdicts: [] } }]);
    expect((await forNote(true)).kind).toBe("reused");
    expect(values).not.toHaveBeenCalled();
  });

  it("asks nothing about the note when it did not move", async () => {
    lock();
    queue.push([]);
    await forNote(false);
    expect(reuse()).toBeUndefined();
  });
});
