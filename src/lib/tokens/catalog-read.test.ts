import { describe, expect, it } from "vitest";
import { tokenSearchQuery } from "./catalog-read";

describe("tokenSearchQuery", () => {
  const q = tokenSearchQuery("gob_lin").toSQL();
  it("qualifies the correlated subquery's columns on both sides", () => {
    // Drizzle drops the qualification in a single-table select's projection; the subquery aliases its table and names the outer one.
    expect(q.sql).toContain("from token_printings tp where tp.token_oracle_id = \"tokens\".oracle_id");
  });
  it("escapes the LIKE wildcards a player types and bounds the result", () => {
    expect(q.params).toContain("%gob\\_lin%");
    expect(q.sql).toMatch(/limit \$\d+/);
  });
});
