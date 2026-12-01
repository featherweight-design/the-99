// What `setTable` and `reseatTable` do with the seat notice (Rule 0 revisions, item 6), against a fake transaction that answers each
// read in the order the code makes it: only a NEW player is queued, a staying seat keeps its `noticeSeenAt`, the setter's own seat is
// born seen, a removed seat pushes nothing, and the kick comes after the commit.
import { PgDialect } from "drizzle-orm/pg-core";
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ state: { committed: false }, kicked: [] as { user: string; afterCommit: boolean }[], tx: null as unknown }));
vi.mock("../../db", async (orig) => ({
  ...(await orig<typeof import("../../db")>()),
  db: {
    transaction: async (fn: (tx: unknown) => Promise<unknown>) => {
      const out = await fn(m.tx);
      m.state.committed = true;
      return out;
    },
  },
}));
vi.mock("../push/kick", () => ({ kickPush: (user: string) => m.kicked.push({ user, afterCommit: m.state.committed }) }));

import { ruleZeroResultSeats, ruleZeroSeats, ruleZeroSeen, ruleZeroTables } from "../../db/schema";
import { reseatTable, setFriendsTable, setSeatDeck, setTable, tableSetup } from "./rule-zero";

const dialect = new PgDialect();
const TABLE = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const POD = "7a1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const P_SETTER = "11111111-1111-4111-8111-111111111111";
const P_STAY = "22222222-2222-4222-8222-222222222222";
const P_NEW = "33333333-3333-4333-8333-333333333333";
const SEEN_SETTER = new Date("2026-10-31T20:00:00.000Z");
const SEEN_STAY = new Date("2026-10-31T21:00:00.000Z");
const CHANGED = new Date("2026-10-31T19:00:00.000Z");

type Write = { table: unknown; values?: Record<string, unknown>[] };

/** `selects` are answered in call order; an `execute` answers by what it is; every insert, delete and outbox write is recorded. */
function fakeTx(selects: unknown[][]) {
  const queue = [...selects];
  const selectCalls: { fields: Record<string, unknown>; lock: string | null }[] = [];
  const inserts: Write[] = [];
  const deletes: Write[] = [];
  const outbox: unknown[] = [];
  /** Every lock taken, in order: a select's `for` mode by its call index, or an advisory lock by its key. */
  const locks: string[] = [];
  const thenable = (result: unknown, onValues?: (v: Record<string, unknown>[]) => void, onFor?: (mode: string) => void) => {
    const c: Record<string, unknown> = { then: (res: (v: unknown) => unknown, rej: (e: unknown) => unknown) => Promise.resolve(result).then(res, rej) };
    for (const name of ["from", "innerJoin", "leftJoin", "where", "orderBy", "limit", "returning"]) c[name] = () => c;
    c.for = (mode: string) => { onFor?.(mode); return c; };
    c.values = (v: Record<string, unknown>[]) => { onValues?.(v); return c; };
    return c;
  };
  const tx = {
    select: (fields: Record<string, unknown>) => {
      const call = { fields, lock: null as string | null };
      selectCalls.push(call);
      const index = selectCalls.length - 1;
      return thenable(queue.shift() ?? [], undefined, (mode) => { call.lock = mode; locks.push(`select ${index} ${mode}`); });
    },
    delete: (table: unknown) => { deletes.push({ table }); return thenable([]); },
    insert: (table: unknown) => {
      const w: Write = { table };
      inserts.push(w);
      return thenable(table === ruleZeroTables ? [{ id: TABLE }] : [], (v) => { w.values = v; });
    },
    execute: async (s: Parameters<PgDialect["sqlToQuery"]>[0]) => {
      const q = dialect.sqlToQuery(s);
      if (q.sql.includes("pg_advisory_xact_lock")) { locks.push(`advisory ${String(q.params[0])}`); return { rows: [] }; }
      if (q.sql.includes("extract(epoch")) return { rows: [{ ms: "1000" }] };
      if (q.sql.includes('select t.pod_id as "podId"')) return { rows: [{ podId: null }] };
      if (q.sql.includes('into "push_outbox"') || q.sql.includes("push_outbox")) { outbox.push(q.params[0]); return { rows: [{ id: "row" }] }; }
      return { rows: [] };
    },
  };
  m.tx = tx;
  return { selectCalls, inserts, deletes, outbox, locks };
}

const asks = (...members: string[]) => members.map((member) => ({ member, deck: null }));
const profile = (userId: string, publicId: string) => ({ userId, publicId });

beforeEach(() => {
  m.state.committed = false;
  m.kicked.length = 0;
});

describe("reseatTable and the seat notice", () => {
  // setter, stay and gone sit now; the new asks keep setter and stay, add newbie, drop gone.
  const reseatSelects = (publicIds: [string, string][]) => [
    [{ podId: POD }], [{ id: POD }], [{ id: TABLE }], [{ userId: "setter" }],
    [
      { userId: "setter", deckId: null, changedAt: CHANGED, noticeSeenAt: SEEN_SETTER },
      { userId: "stay", deckId: null, changedAt: CHANGED, noticeSeenAt: SEEN_STAY },
      { userId: "gone", deckId: null, changedAt: CHANGED, noticeSeenAt: null },
    ],
    publicIds.map(([u, p]) => profile(u, p)),
    publicIds.map(([u, p]) => profile(u, p)),
    publicIds.filter(([u]) => u !== "setter").map(([u]) => ({ userId: u })),
  ];

  it("reads the seats FOR UPDATE, queues a push only for a new player, keeps a staying seat's notice, and kicks after the commit", async () => {
    const f = fakeTx(reseatSelects([["setter", P_SETTER], ["stay", P_STAY], ["newbie", P_NEW]]));
    expect(await reseatTable("setter", TABLE, asks(P_SETTER, P_STAY, P_NEW))).toEqual({ kind: "reseated" });
    const before = f.selectCalls.find((c) => "noticeSeenAt" in c.fields);
    expect(before?.lock).toBe("update");
    expect(f.outbox).toEqual(["newbie"]);
    const seatInsert = f.inserts.find((w) => w.table === ruleZeroSeats)!;
    const byUser = new Map(seatInsert.values!.map((v) => [v.userId, v]));
    expect(byUser.get("setter")!.noticeSeenAt).toBe(SEEN_SETTER);
    expect(byUser.get("stay")!.noticeSeenAt).toBe(SEEN_STAY);
    expect(byUser.get("stay")!.changedAt).toBe(CHANGED);
    expect(byUser.get("newbie")!.noticeSeenAt).toBeNull();
    expect(m.kicked).toEqual([{ user: "newbie", afterCommit: true }]);
  });

  it("pushes nothing when a seat is only removed, and clears the removed player's seen row", async () => {
    const f = fakeTx(reseatSelects([["setter", P_SETTER], ["stay", P_STAY]]));
    expect(await reseatTable("setter", TABLE, asks(P_SETTER, P_STAY))).toEqual({ kind: "reseated" });
    expect(f.outbox).toEqual([]);
    expect(m.kicked).toEqual([]);
    // Ruling (b): a reseat keeps the stored result, which holds the seats the game was played at.
    expect(f.deletes.map((d) => d.table)).toEqual([ruleZeroSeats, ruleZeroSeen]);
    expect(f.deletes.some((d) => d.table === ruleZeroResultSeats)).toBe(false);
  });

  // The setter holds D_OLD and stays with stay; the last answer is the setter's own-deck check.
  const D_OLD = "44444444-4444-4444-8444-444444444444";
  const D_NEW = "55555555-5555-4555-8555-555555555555";
  const repickSelects = (deckRows: unknown[]) => {
    const s: unknown[][] = reseatSelects([["setter", P_SETTER], ["stay", P_STAY]]);
    s[4] = [
      { userId: "setter", deckId: D_OLD, changedAt: CHANGED, noticeSeenAt: SEEN_SETTER },
      { userId: "stay", deckId: null, changedAt: CHANGED, noticeSeenAt: SEEN_STAY },
    ];
    return [...s, deckRows];
  };
  const setterRow = (f: ReturnType<typeof fakeTx>) => f.inserts.find((w) => w.table === ruleZeroSeats)!.values!.find((v) => v.userId === "setter")!;

  it("re-picks a staying seat's deck: the new deck, a new change time, the notice kept, no push", async () => {
    const f = fakeTx(repickSelects([{ id: D_NEW, userId: "setter" }]));
    expect(await reseatTable("setter", TABLE, [{ member: P_SETTER, deck: D_NEW }, { member: P_STAY, deck: null }])).toEqual({ kind: "reseated" });
    const row = setterRow(f);
    expect(row.deckId).toBe(D_NEW);
    expect(row.changedAt).toEqual(new Date(1000));
    expect(row.noticeSeenAt).toBe(SEEN_SETTER);
    expect(f.outbox).toEqual([]);
  });

  it("keeps a staying seat untouched when the ask names the deck it holds, without re-checking it", async () => {
    const f = fakeTx(repickSelects([]));
    expect(await reseatTable("setter", TABLE, [{ member: P_SETTER, deck: D_OLD }, { member: P_STAY, deck: null }])).toEqual({ kind: "reseated" });
    const row = setterRow(f);
    expect(row.deckId).toBe(D_OLD);
    expect(row.changedAt).toBe(CHANGED);
  });

  it("refuses a re-pick of a deck the player cannot sit with, and writes no seat", async () => {
    const f = fakeTx(repickSelects([]));
    expect(await reseatTable("setter", TABLE, [{ member: P_SETTER, deck: D_NEW }, { member: P_STAY, deck: null }])).toEqual({ kind: "refused", reason: "deck" });
    expect(f.inserts.some((w) => w.table === ruleZeroSeats)).toBe(false);
  });
});

describe("setTable and the seat notice", () => {
  it("writes the setter's own seat seen and the others' unseen, queues only the others, and kicks after the commit", async () => {
    const f = fakeTx([
      [{ id: POD }], [{ userId: "setter" }], [],
      [profile("setter", P_SETTER), profile("friend", P_STAY)],
      [{ userId: "friend" }],
    ]);
    const out = await setTable("setter", POD, asks(P_SETTER, P_STAY), "America/New_York");
    expect(out).toEqual({ kind: "set", tableId: TABLE });
    const seatInsert = f.inserts.find((w) => w.table === ruleZeroSeats)!;
    const byUser = new Map(seatInsert.values!.map((v) => [v.userId, v]));
    expect(byUser.get("setter")!.noticeSeenAt).toBeInstanceOf(Date);
    expect(byUser.get("friend")!.noticeSeenAt).toBeNull();
    expect(f.outbox).toEqual(["friend"]);
    expect(m.kicked).toEqual([{ user: "friend", afterCommit: true }]);
  });
});

// A pod-less table (friends table, life tracker entry A3) has no pod row: its setter's advisory lock stands in for it
// (`friendsTableLock`), and it is set and reseated through `setFriendsTable`, never the pod-table writers.
describe("a pod-less table at the pod-table writers", () => {
  it("reseatTable refuses it as not found, locks nothing and writes nothing", async () => {
    const f = fakeTx([[{ podId: null, setBy: "setter" }]]);
    expect(await reseatTable("setter", TABLE, asks(P_SETTER, P_STAY))).toEqual({ kind: "refused", reason: "notFound" });
    expect(f.selectCalls).toHaveLength(1);
    expect(f.locks).toEqual([]);
    expect(f.inserts).toEqual([]);
    expect(f.deletes).toEqual([]);
  });

  it("setSeatDeck takes the setter's lock, then the table, then the deck", async () => {
    const DECK = "44444444-4444-4444-8444-444444444444";
    const f = fakeTx([[{ podId: null, setBy: "host" }], [{ id: TABLE }], []]);
    expect(await setSeatDeck("friend", TABLE, DECK)).toBe("refused");
    expect(f.locks).toEqual(["advisory rule_zero_friends:host", "select 1 update", "select 2 key share"]);
    expect(f.inserts).toEqual([]);
  });

  it("tableSetup draws no pod setup for it", async () => {
    const f = fakeTx([]);
    expect(await tableSetup("setter", TABLE)).toBeNull();
    expect(f.selectCalls).toHaveLength(0);
  });
});

describe("setFriendsTable", () => {
  const you = (deck: string | null = null) => ({ kind: "you", deck });
  const friend = (publicId: string, deck: string | null = null) => ({ kind: "friend", publicId, deck });

  it("refuses a malformed pick list before reading anything", async () => {
    const f = fakeTx([]);
    const refused = { kind: "refused", reason: "invalid" };
    expect(await setFriendsTable("setter", [you()], "UTC")).toEqual(refused);
    expect(await setFriendsTable("setter", [you(), you()], "UTC")).toEqual(refused);
    expect(await setFriendsTable("setter", [friend(P_STAY), friend(P_NEW)], "UTC")).toEqual(refused);
    expect(await setFriendsTable("setter", [you(), friend(P_STAY), friend(P_STAY)], "UTC")).toEqual(refused);
    expect(await setFriendsTable("setter", [you(), { kind: "guest", key: "g", name: "Sam" }], "UTC")).toEqual(refused);
    expect(await setFriendsTable("setter", [you(), friend("nope")], "UTC")).toEqual(refused);
    expect(await setFriendsTable("setter", [you("nope"), friend(P_STAY)], "UTC")).toEqual(refused);
    // Six seats at most (F6, the tracker's own), the viewer's among them: six read on, seven refuse before any lock.
    const six = ["1", "2", "3", "4", "5", "6"].map((d) => friend(`${d}${P_STAY.slice(1)}`));
    expect(await setFriendsTable("setter", [you(), ...six.slice(0, 5)], "UTC")).not.toEqual(refused);
    expect(await setFriendsTable("setter", [you(), ...six], "UTC")).toEqual(refused);
    expect(f.locks.filter((l) => l.startsWith("advisory"))).toHaveLength(1);
  });

  it("sets a new pod-less table under the setter's lock, deleting only the setter's own tables past their keep window", async () => {
    const f = fakeTx([
      [{ publicId: P_SETTER }], [],
      [profile("setter", P_SETTER), profile("friend", P_STAY)],
      [{ userId: "friend" }],
    ]);
    expect(await setFriendsTable("setter", [you(), friend(P_STAY)], "America/New_York")).toEqual({ kind: "set", tableId: TABLE });
    expect(f.locks).toEqual(["advisory rule_zero_friends:setter", "select 3 share"]);
    expect(f.deletes.map((d) => d.table)).toEqual([ruleZeroTables]);
    const tableInsert = f.inserts.find((w) => w.table === ruleZeroTables)!;
    expect(tableInsert.values).toMatchObject({ podId: null, setBy: "setter" });
    const seatInsert = f.inserts.find((w) => w.table === ruleZeroSeats)!;
    expect(seatInsert.values!.map((v) => [v.userId, v.seat])).toEqual([["setter", 1], ["friend", 2]]);
    expect(f.outbox).toEqual(["friend"]);
    expect(m.kicked).toEqual([{ user: "friend", afterCommit: true }]);
  });

  it("refuses a seat that is not the setter's friend, and one unfriended under the lock, writing nothing", async () => {
    const stranger = fakeTx([[{ publicId: P_SETTER }], [], [profile("setter", P_SETTER)]]);
    expect(await setFriendsTable("setter", [you(), friend(P_STAY)], "UTC")).toEqual({ kind: "refused", reason: "notMember" });
    expect(stranger.inserts).toEqual([]);
    expect(stranger.deletes).toEqual([]);
    const unfriended = fakeTx([[{ publicId: P_SETTER }], [], [profile("setter", P_SETTER), profile("friend", P_STAY)], []]);
    expect(await setFriendsTable("setter", [you(), friend(P_STAY)], "UTC")).toEqual({ kind: "refused", reason: "notMember" });
    expect(unfriended.inserts).toEqual([]);
    expect(unfriended.deletes).toEqual([]);
  });

  it("refuses the setter's own public id as a friend's seat", async () => {
    const f = fakeTx([[{ publicId: P_SETTER }]]);
    expect(await setFriendsTable("setter", [you(), friend(P_SETTER)], "UTC")).toEqual({ kind: "refused", reason: "invalid" });
    expect(f.inserts).toEqual([]);
  });

  it("sets a new table when the open one closed between the lookup and the reseat", async () => {
    const f = fakeTx([
      [{ publicId: P_SETTER }], [{ id: TABLE }],
      [],
      [profile("setter", P_SETTER), profile("friend", P_STAY)],
      [{ userId: "friend" }],
    ]);
    expect(await setFriendsTable("setter", [you(), friend(P_STAY)], "UTC")).toEqual({ kind: "set", tableId: TABLE });
    expect(f.inserts.find((w) => w.table === ruleZeroTables)!.values).toMatchObject({ podId: null, setBy: "setter" });
  });

  it("reseats the setter's open friends table in place: one open table per setter, the staying seat's notice kept", async () => {
    const f = fakeTx([
      [{ publicId: P_SETTER }], [{ id: TABLE }],
      [{ id: TABLE }],
      [{ userId: "setter", deckId: null, changedAt: CHANGED, noticeSeenAt: SEEN_SETTER }],
      [profile("setter", P_SETTER), profile("friend", P_NEW)],
      [profile("setter", P_SETTER), profile("friend", P_NEW)],
      [{ userId: "friend" }],
    ]);
    expect(await setFriendsTable("setter", [you(), friend(P_NEW)], "UTC")).toEqual({ kind: "set", tableId: TABLE });
    expect(f.inserts.some((w) => w.table === ruleZeroTables)).toBe(false);
    const seats = f.inserts.find((w) => w.table === ruleZeroSeats)!.values!;
    expect(seats.find((v) => v.userId === "setter")!.noticeSeenAt).toBe(SEEN_SETTER);
    expect(seats.find((v) => v.userId === "friend")!.noticeSeenAt).toBeNull();
    expect(f.outbox).toEqual(["friend"]);
  });
});
