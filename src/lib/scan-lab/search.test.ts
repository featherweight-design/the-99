// The token half of the lab's search holds a correlated subquery, so the emitted SQL proves it stays qualified
// (Drizzle drops table qualification in a single-table select), and that only scannable token layouts are named.
import { describe, expect, it } from "vitest";
import { tokenSearchQuery } from "./search";

describe("tokenSearchQuery", () => {
  const q = tokenSearchQuery("Treasure", 8).toSQL();

  it("qualifies the printing subquery against the token", () => {
    expect(q.sql).toContain('tp.token_oracle_id = "tokens".oracle_id');
  });

  it("names only the token layouts the index holds, by name, within the limit", () => {
    expect(q.sql).toMatch(/"tokens"\."layout" in \(\$1, \$2\)/);
    expect(q.params.slice(0, 3)).toEqual(["token", "double_faced_token", "%Treasure%"]);
    expect(q.params.at(-1)).toBe(8);
  });

  it("escapes LIKE wildcards in the query", () => {
    expect(tokenSearchQuery("50%_", 8).toSQL().params[2]).toBe("%50\\%\\_%");
  });
});
