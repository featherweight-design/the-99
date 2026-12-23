import { PgDialect } from "drizzle-orm/pg-core";
import { describe, expect, it, vi } from "vitest";

const execute = vi.hoisted(() => vi.fn());
vi.mock("../../db", () => ({ db: { execute } }));

const { guidedTried, guidedTriedSql } = await import("./tried");

describe("guidedTried", () => {
  it("asks for the reader's own runs, qualified", () => {
    const { sql, params } = new PgDialect().sqlToQuery(guidedTriedSql("user_1"));
    expect(sql).toBe('select exists (select 1 from "guided_builds" g where g.user_id = $1) as tried');
    expect(params).toEqual(["user_1"]);
  });

  it.each([[[{ tried: true }], true], [[{ tried: false }], false], [[], false]] as const)("reads %j as %s", async (rows, tried) => {
    execute.mockResolvedValue({ rows });
    expect(await guidedTried("user_1")).toBe(tried);
  });
});
