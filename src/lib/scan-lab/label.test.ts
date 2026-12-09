// The label write's guards live in its WHERE, so the emitted SQL is what proves them: only the
// player's own row, only a ✗ row, and only a card the catalog holds.
import { describe, expect, it } from "vitest";
import { labelQuery } from "./label";

const USER = "user_1";
const ROW = "11111111-1111-4111-8111-111111111111";
const CARD = "22222222-2222-4222-8222-222222222222";

describe("labelQuery", () => {
  const q = labelQuery(USER, ROW, CARD).toSQL();

  it("writes the true card and the grade, and nothing else", () => {
    expect(q.sql).toMatch(/^update "scan_lab_results" set "correct" = exists \(.*"true_oracle_id" = \$2 where/);
  });

  it("grades right only when the guess is a token of the picked token's name AND type line", () => {
    expect(q.sql).toContain(`join "tokens" t on t.name = g.name and t.type_line = g.type_line`);
    expect(q.sql).toContain(`g.oracle_id = scan_lab_results.guess_oracle_id and t.oracle_id = $1`);
  });

  it("is scoped to the row, its owner and a wrong tap", () => {
    expect(q.sql).toContain(`"scan_lab_results"."id" = $3`);
    expect(q.sql).toContain(`"scan_lab_results"."user_id" = $4`);
    expect(q.sql).toContain(`("scan_lab_results"."correct" = $5 or "scan_lab_results"."true_oracle_id" is not null)`);
    expect(q.params).toEqual([CARD, CARD, ROW, USER, false, CARD, CARD]);
  });

  it("names only a card or a token the catalog holds", () => {
    expect(q.sql).toMatch(/\(exists \(select "oracle_id" from "cards" where "cards"\."oracle_id" = \$6\) or exists \(select "oracle_id" from "tokens" where "tokens"\."oracle_id" = \$7\)\)/);
  });
});
