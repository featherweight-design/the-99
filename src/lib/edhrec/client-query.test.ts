// The live cache read's SQL, rendered without a database. The retirement (How it works §5.2)
// compares each cached page against the index's stamp for the same commander, so the stamp has
// to come from that commander's own `commander_support` row, joined in the same statement.
import { PgDialect } from "drizzle-orm/pg-core";
import type { SQL } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { EDHREC_REFRESH_BATCH, edhrecCacheQuery, refreshRetiredEdhrecPages } from "./client";

describe("edhrecCacheQuery", () => {
  const q = edhrecCacheQuery(["00000000-0000-0000-0000-000000000001"]).toSQL();

  it("joins the index row by the commander's oracle id, qualified on both sides", () => {
    // A LEFT join: a commander the index does not hold keeps its cached page under the TTL alone.
    expect(q.sql).toContain(
      'left join "commander_support" on "commander_support"."commander_oracle_id" = "edhrec_cache"."commander_oracle_id"',
    );
  });

  it("reads the stamp from the index row, not the cache row", () => {
    expect(q.sql).toContain('"commander_support"."computed_at"');
    expect(q.sql).toContain('"edhrec_cache"."fetched_at"');
  });

  it("is one statement, so the pair it compares is read at one instant", () => {
    expect(q.sql.match(/\bselect\b/gi)).toHaveLength(1);
  });
});

// Hugh's bug: the refresh that follows a build or a copy. UPDATE only, retired rows only, stamped
// with the index's own `computed_at`, batched.
describe("refreshRetiredEdhrecPages", () => {
  const capture = async (n: number) => {
    const statements: { sql: string; params: unknown[] }[] = [];
    const exec = {
      execute: async (q: SQL) => {
        statements.push(new PgDialect().sqlToQuery(q));
        return { rowCount: 1 };
      },
    };
    const pages = Array.from({ length: n }, (_, i) => ({
      commanderOracleId: `00000000-0000-0000-0000-${String(i).padStart(12, "0")}`, pageJson: JSON.stringify({ i }),
    }));
    const refreshed = await refreshRetiredEdhrecPages(exec, pages);
    return { statements, refreshed };
  };

  it("updates and never inserts, only rows still retired, stamped from the index row", async () => {
    const { statements } = await capture(1);
    const [q] = statements;
    expect(q.sql).toMatch(/^\s*update "edhrec_cache" as c/);
    expect(q.sql).not.toMatch(/\binsert\b/i);
    expect(q.sql).toContain("set payload = v.page::jsonb");
    expect(q.sql).toContain("fetched_at = s.computed_at");
    expect(q.sql).toContain("c.fetched_at < s.computed_at");
    expect(q.sql).toContain('"commander_support" as s');
    expect(q.sql).toContain("s.commander_oracle_id = v.id");
    expect(JSON.parse(q.params[0] as string)).toEqual([
      { id: "00000000-0000-0000-0000-000000000000", page: JSON.stringify({ i: 0 }) },
    ]);
  });

  it("sends one statement per batch, never one per row", async () => {
    const { statements, refreshed } = await capture(EDHREC_REFRESH_BATCH * 2 + 1);
    expect(statements).toHaveLength(3);
    expect(refreshed).toBe(3);
  });

  it("sends nothing for no pages", async () => {
    expect((await capture(0)).statements).toHaveLength(0);
  });
});
