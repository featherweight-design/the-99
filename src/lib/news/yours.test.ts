import { describe, expect, it } from "vitest";
import { yoursQuery } from "./yours";

describe("yoursQuery", () => {
  it("reads only the reader's decks, and finds a pair whichever commander the deck names first", () => {
    const { sql, params } = yoursQuery("user_1").toSQL();
    expect(sql).toContain('"decks"."user_id" = $1');
    expect(params[0]).toBe("user_1");
    expect(sql).toContain('"commander_strategies"."partner_oracle_id" is not distinct from "decks"."partner_oracle_id"');
    expect(sql).toContain('"commander_strategies"."commander_oracle_id" = "decks"."partner_oracle_id" and "commander_strategies"."partner_oracle_id" = "decks"."commander_oracle_id"');
  });
});
