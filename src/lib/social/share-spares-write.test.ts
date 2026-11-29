// `shareSparesWithFriend` and `askFriendToShareSpares`, as emitted. `probe:social` proves the answers on a real database;
// this pins the lock, the conflict target, the ask's 14-day rule and the asker told only on an open ask, so reverting any
// of them fails in CI.
import type { SQL } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  queries: [] as { sql: string; params: unknown[] }[],
  /** Rows answered per statement, in order; a statement past the end reads none. */
  answers: [] as unknown[][],
  friend: null as string | null,
  items: [] as unknown[],
}));

const flat = (q: SQL) => {
  const { sql, params } = new PgDialect().sqlToQuery(q);
  return { sql: sql.replace(/\s+/g, " ").trim(), params };
};

vi.mock("../../db", () => {
  const execute = vi.fn(async (q: SQL) => {
    h.queries.push(flat(q));
    const rows = h.answers.shift() ?? [];
    return { rows, rowCount: rows.length };
  });
  return { db: { execute, transaction: vi.fn(async (fn: (tx: unknown) => unknown) => fn({ execute })) } };
});

vi.mock("./access", () => ({ resolveFriend: vi.fn(async () => h.friend) }));

vi.mock("./feed-write", () => ({
  recordFeedItem: vi.fn(async (_tx: unknown, input: unknown) => { h.items.push(input); return true; }),
}));

import { askFriendToShareSpares, shareAskUpsertQuery, shareSparesWithFriend, SPARE_SHARE_ASK_DAYS } from "./spares";

const FRIEND = "00000000-0000-4000-8000-000000000001";
const ASK = "7a1c2d3e-4b5a-4c6d-8e7f-0a1b2c3d4e5f";
const NOW = new Date("2026-11-28T12:00:00Z");
const BOTH = [{ user_id: "user_f" }, { user_id: "user_v" }];
const PAIR = `select pg_advisory_xact_lock(hashtextextended($1, 0))`;
const LOCK = `select sfl.user_id from "friend_links" sfl where (sfl.user_id = $1 and sfl.friend_user_id = $2) or (sfl.user_id = $3 and sfl.friend_user_id = $4) order by sfl.user_id, sfl.friend_user_id for share`;

beforeEach(() => {
  h.queries = [];
  h.answers = [];
  h.friend = "user_f";
  h.items = [];
});

describe("shareSparesWithFriend", () => {
  it("refuses an id that is not a uuid without a statement", async () => {
    expect(await shareSparesWithFriend("user_v", "not-a-uuid", true)).toBe(false);
    expect(h.queries).toEqual([]);
  });

  it("ON: locks both friendship rows, then the pair's share-and-ask lock, inserts on the pair's key, then closes the friend's open ask", async () => {
    h.answers = [BOTH, [], [], []];
    expect(await shareSparesWithFriend("user_v", FRIEND, true)).toBe(true);
    const [lock, pair, insert, close] = h.queries;
    expect(lock.sql).toBe(LOCK);
    expect(lock.params).toEqual(["user_v", "user_f", "user_f", "user_v"]);
    expect(pair.sql).toBe(PAIR);
    expect(pair.params).toEqual(["spare-share:user_f:user_v"]);
    expect(insert.sql).toBe(`insert into "friend_spare_shares" (user_id, friend_user_id) values ($1, $2) on conflict (user_id, friend_user_id) do nothing`);
    expect(insert.params).toEqual(["user_v", "user_f"]);
    // The ask closed is the FRIEND's ask to the viewer: the friend asked, the viewer shares.
    expect(close.sql).toMatch(/^update "spare_share_asks" ssa set closed_at = \$1::timestamptz where ssa\.asker_user_id = \$2 and ssa\.sharer_user_id = \$3 and ssa\.closed_at is null returning ssa\.ask_id$/);
    expect(close.params.slice(1)).toEqual(["user_f", "user_v"]);
    expect(h.items).toEqual([]);
  });

  it("ON: an open ask closed tells the asker, keyed on the ask, naming the sharer", async () => {
    h.answers = [BOTH, [], [], [{ ask_id: ASK }]];
    expect(await shareSparesWithFriend("user_v", FRIEND, true)).toBe(true);
    expect(h.items).toEqual([
      expect.objectContaining({ userId: "user_f", kind: "spare-share", dedupeKey: `granted:${ASK}`, friendUserId: "user_v", data: { event: "granted", ask: ASK } }),
    ]);
  });

  it("ON: not a friend, or a friendship gone by the lock, reads as refused and writes nothing", async () => {
    h.friend = null;
    expect(await shareSparesWithFriend("user_v", FRIEND, true)).toBe(false);
    expect(h.queries).toEqual([]);
    h.friend = "user_f";
    h.answers = [[{ user_id: "user_v" }]];
    expect(await shareSparesWithFriend("user_v", FRIEND, true)).toBe(false);
    expect(h.queries).toHaveLength(1);
  });

  it("OFF: deletes only the viewer's own share naming that friend, and says whether one went", async () => {
    h.answers = [[{ friend_user_id: "user_f" }]];
    expect(await shareSparesWithFriend("user_v", FRIEND, false)).toBe(true);
    const [{ sql, params }] = h.queries;
    expect(sql).toContain(`delete from "friend_spare_shares" ds using "social_profiles" sp where ds.user_id = $1 and ds.friend_user_id = sp.user_id and sp.public_id = $2`);
    expect(params).toEqual(["user_v", FRIEND]);
    expect(await shareSparesWithFriend("user_v", FRIEND, false)).toBe(false);
  });
});

describe("shareAskUpsertQuery", () => {
  it("re-asks only when the last ask is the 14 days old, with a fresh ask id, reopened", () => {
    expect(SPARE_SHARE_ASK_DAYS).toBe(14);
    const { sql, params } = flat(shareAskUpsertQuery("user_v", "user_f", NOW));
    expect(sql).toBe(
      `insert into "spare_share_asks" as ssa (asker_user_id, sharer_user_id, asked_at) values ($1, $2, $3::timestamptz) ` +
      `on conflict (asker_user_id, sharer_user_id) do update set ask_id = gen_random_uuid(), asked_at = excluded.asked_at, closed_at = null ` +
      `where ssa.asked_at <= excluded.asked_at - make_interval(days => $4) returning ssa.ask_id`,
    );
    expect(params).toEqual(["user_v", "user_f", NOW.toISOString(), 14]);
  });
});

describe("askFriendToShareSpares", () => {
  it("refuses a bad id and a non-friend without a write", async () => {
    expect(await askFriendToShareSpares("user_v", "nope", NOW)).toEqual({ ok: false, reason: "not-friend" });
    h.friend = null;
    expect(await askFriendToShareSpares("user_v", FRIEND, NOW)).toEqual({ ok: false, reason: "not-friend" });
    expect(h.queries).toEqual([]);
    h.friend = "user_f";
    h.answers = [[{ user_id: "user_v" }]];
    expect(await askFriendToShareSpares("user_v", FRIEND, NOW)).toEqual({ ok: false, reason: "not-friend" });
    expect(h.queries).toHaveLength(1);
  });

  it("locks first, the same pair lock a share takes, then refuses when the friend already shares with the viewer, asking nothing", async () => {
    h.answers = [BOTH, [], [{ granted: true }]];
    expect(await askFriendToShareSpares("user_v", FRIEND, NOW)).toEqual({ ok: false, reason: "already" });
    expect(h.queries[0].sql).toBe(LOCK);
    // Keyed on the sorted pair, so the share (viewer user_v sharing with user_f) and this ask take one key.
    expect(h.queries[1]).toEqual({ sql: PAIR, params: ["spare-share:user_f:user_v"] });
    // The grant is read friend to viewer: does the FRIEND share with the viewer.
    expect(h.queries[2].sql).toContain(`"friend_spare_shares"`);
    expect(h.queries).toHaveLength(3);
    expect(h.items).toEqual([]);
  });

  it("holds a re-ask inside the 14 days and says when the last ask was", async () => {
    const at = new Date("2026-11-20T09:00:00Z");
    h.answers = [BOTH, [], [{ granted: false }], [], [{ asked_at: at.toISOString() }]];
    expect(await askFriendToShareSpares("user_v", FRIEND, NOW)).toEqual({ ok: false, reason: "held", askedAt: at });
    expect(h.queries[4].sql).toBe(`select ssa.asked_at from "spare_share_asks" ssa where ssa.asker_user_id = $1 and ssa.sharer_user_id = $2`);
    expect(h.items).toEqual([]);
  });

  it("reads a held ask whose row is gone as refused, never a made-up date", async () => {
    h.answers = [BOTH, [], [{ granted: false }], [], []];
    expect(await askFriendToShareSpares("user_v", FRIEND, NOW)).toEqual({ ok: false, reason: "not-friend" });
    expect(h.items).toEqual([]);
  });

  it("asks: writes the ask and tells the friend, keyed on the ask's own id, naming the asker", async () => {
    h.answers = [BOTH, [], [{ granted: false }], [{ ask_id: ASK }]];
    expect(await askFriendToShareSpares("user_v", FRIEND, NOW)).toEqual({ ok: true });
    expect(h.queries[3].params).toEqual(["user_v", "user_f", NOW.toISOString(), 14]);
    expect(h.items).toEqual([
      expect.objectContaining({ userId: "user_f", kind: "spare-share", dedupeKey: `ask:${ASK}`, friendUserId: "user_v", data: { event: "ask", ask: ASK }, now: NOW }),
    ]);
  });
});
