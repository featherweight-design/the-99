import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ sent: [] as { sql: string; params: unknown[] }[], rows: [] as unknown[][][], lock: vi.fn() }));
vi.mock("../../db", async () => {
  const { drizzle } = await import("drizzle-orm/pg-proxy");
  const db = drizzle(async (sql, params) => {
    m.sent.push({ sql, params });
    return { rows: m.rows.shift() ?? [] };
  });
  // The proxy driver has no transactions: the statements inside one are recorded like any other.
  return { db: Object.assign(db, { transaction: (run: (tx: typeof db) => Promise<unknown>) => run(db) }) };
});

vi.mock("../account/purge", () => ({ tombstoneHash: (id: string) => `hash:${id}` }));
vi.mock("../invites/send", () => ({ lockSenderIn: m.lock }));

import { claimAccountSource, countSourceVisit, makeSourceLink, recordAccountSource, sourceLinkExists } from "./store";

const LINK = "11111111-1111-4111-8111-111111111111";
const MADE = new Date("2027-01-28T12:00:00.000Z");

beforeEach(() => {
  m.lock.mockReset();
  m.sent.length = 0;
  m.rows.length = 0;
});

describe("source links' store", () => {
  it("knows a link by its ending, and adds one to that link's visits alone", async () => {
    m.rows.push([[LINK]], []);
    expect(await sourceLinkExists("reddit")).toBe(true);
    expect(await sourceLinkExists("nope")).toBe(false);
    await countSourceVisit("reddit");
    expect(m.sent[2].sql).toBe('update "source_links" set "visits" = "source_links"."visits" + 1 where "source_links"."slug" = $1');
    expect(m.sent[2].params).toEqual(["reddit"]);
  });

  it("records a new account without touching a link already saved", async () => {
    await recordAccountSource("user_1", MADE);
    expect(m.lock).toHaveBeenCalledWith(expect.anything(), "user_1");
    expect(m.sent[1].sql).toMatch(/^insert into "account_sources" .* on conflict do nothing$/);
    expect(m.sent[1].params).toContain("user_1");
  });

  it("saves the link only over an account that has none", async () => {
    m.rows.push([[LINK]]);
    await claimAccountSource("user_1", MADE, "reddit");
    expect(m.sent[2].sql).toMatch(/on conflict \("user_id"\) do update set "link_id" = \$\d+ where "account_sources"\."link_id" is null$/);
    expect(m.sent[2].params.filter((p) => p === LINK)).toHaveLength(2);
  });

  it("writes nothing for an account that was deleted", async () => {
    m.rows.push([["hash:user_1"]], [[LINK]], [["hash:user_1"]]);
    await recordAccountSource("user_1", MADE);
    await claimAccountSource("user_1", MADE, "reddit");
    expect(m.sent.map((s) => s.sql).filter((s) => s.startsWith("insert"))).toEqual([]);
    expect(m.sent[0].params).toEqual(["hash:user_1"]);
  });

  it("saves nothing for a link nobody made", async () => {
    await claimAccountSource("user_1", MADE, "nope");
    expect(m.sent).toHaveLength(1);
  });

  it("makes a link, says when the ending is taken, and refuses a bad one before the database", async () => {
    m.rows.push([[LINK]], []);
    expect(await makeSourceLink({ name: " Reddit post ", slug: "Reddit" })).toEqual({ ok: true });
    expect(m.sent[0].params).toEqual(expect.arrayContaining(["Reddit post", "reddit"]));
    expect(await makeSourceLink({ name: "Again", slug: "reddit" })).toEqual({ ok: false, reason: "taken" });
    expect(await makeSourceLink({ name: "", slug: "x" })).toEqual({ ok: false, reason: "invalid" });
    expect(await makeSourceLink({ name: "X", slug: "a b" })).toEqual({ ok: false, reason: "invalid" });
    expect(m.sent).toHaveLength(2);
  });
});
