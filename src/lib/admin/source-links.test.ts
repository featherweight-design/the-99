import type { SQL } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ execute: vi.fn() }));
vi.mock("../../db", () => ({ db: { execute: m.execute } }));

import { BACK_DAYS, readSourceLinks } from "./source-links";

const link = { slug: "reddit", name: "Reddit post", visits: 40, signups: 3, deck: 2, back: 1 };

beforeEach(() => {
  m.execute.mockReset().mockResolvedValue({ rows: [{ links: [link], others: [{ kind: "stores", signups: 5, deck: 4, back: 3 }] }] });
});

describe("readSourceLinks", () => {
  it("gives each link its counts, and a zero to a way in nobody used", async () => {
    const zero = { signups: 0, deck: 0, back: 0 };
    expect(await readSourceLinks()).toEqual({ links: [link], others: { friends: zero, stores: { signups: 5, deck: 4, back: 3 }, none: zero } });
  });

  it("puts an account in one row: its link's first, then a store's, then a friend's", async () => {
    await readSourceLinks();
    const { sql, params } = new PgDialect().sqlToQuery(m.execute.mock.calls[0][0] as SQL);
    const order = ["s.link_id is not null then 'link'", "from flyer_claims fc", "from invite_edges e", "from friend_requests fr", "else 'none'"].map((part) => sql.indexOf(part));
    expect(order.every((at) => at > 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(sql).toContain("fr.created_at < s.created_at + interval '1 day'");
    expect(params).toEqual([BACK_DAYS]);
  });
});
