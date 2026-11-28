// `shareSparesWithFriend`'s two statements, as emitted. `probe:social` proves the answers on a real database; this pins
// the lock, the conflict target and the off path's scope, so reverting any of them fails in CI.
import type { SQL } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ queries: [] as { sql: string; params: unknown[] }[], rows: [] as unknown[] }));

vi.mock("../../db", () => ({
  db: {
    execute: vi.fn(async (q: SQL) => {
      const { sql, params } = new PgDialect().sqlToQuery(q);
      h.queries.push({ sql: sql.replace(/\s+/g, " ").trim(), params });
      return { rows: h.rows };
    }),
  },
}));

import { shareSparesWithFriend } from "./spares";

const FRIEND = "00000000-0000-4000-8000-000000000001";

beforeEach(() => {
  h.queries = [];
  h.rows = [];
});

describe("shareSparesWithFriend", () => {
  it("refuses an id that is not a uuid without a statement", async () => {
    expect(await shareSparesWithFriend("user_v", "not-a-uuid", true)).toBe(false);
    expect(h.queries).toEqual([]);
  });

  it("ON: reads the viewer's own link to the friend's public id FOR KEY SHARE, inserts from it on the pair's key, and answers from the link", async () => {
    h.rows = [{ friend_user_id: "user_f" }];
    expect(await shareSparesWithFriend("user_v", FRIEND, true)).toBe(true);
    const [{ sql, params }] = h.queries;
    expect(sql).toContain(`from "friend_links" fl join "social_profiles" sp on sp.user_id = fl.friend_user_id where fl.user_id = $1 and sp.public_id = $2 for key share of fl`);
    expect(sql).toContain(`insert into "friend_spare_shares" (user_id, friend_user_id) select user_id, friend_user_id from friend on conflict (user_id, friend_user_id) do nothing`);
    expect(sql).toMatch(/select friend_user_id from friend$/);
    expect(params).toEqual(["user_v", FRIEND]);
  });

  it("ON: no link (not a friend) reads as refused", async () => {
    expect(await shareSparesWithFriend("user_v", FRIEND, true)).toBe(false);
  });

  it("OFF: deletes only the viewer's own share naming that friend, and says whether one went", async () => {
    h.rows = [{ friend_user_id: "user_f" }];
    expect(await shareSparesWithFriend("user_v", FRIEND, false)).toBe(true);
    const [{ sql, params }] = h.queries;
    expect(sql).toContain(`delete from "friend_spare_shares" ds using "social_profiles" sp where ds.user_id = $1 and ds.friend_user_id = sp.user_id and sp.public_id = $2`);
    expect(params).toEqual(["user_v", FRIEND]);
    h.rows = [];
    expect(await shareSparesWithFriend("user_v", FRIEND, false)).toBe(false);
  });
});
