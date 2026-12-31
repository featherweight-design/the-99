// Which cards are new, read off the emitted SQL: only the query can show what it asks.
import { PgDialect } from "drizzle-orm/pg-core";
import { describe, expect, it } from "vitest";
import { newArrivalsQuery } from "./arrivals";
import type { Range } from "./range";

const NOW = new Date("2027-01-31T12:00:00Z");
const render = (range: Range) => {
  const q = new PgDialect().sqlToQuery(newArrivalsQuery("user_1", range, NOW));
  return { sql: q.sql.replace(/\s+/g, " "), params: q.params };
};

describe("newArrivalsQuery", () => {
  it("reaches back as far as the range says, and as far as the ledger goes for the last save", () => {
    expect(render("7").params).toContain("2027-01-24T12:00:00.000Z");
    expect(render("30").params).toContain("2027-01-01T12:00:00.000Z");
    expect(render("last").params).toContain("2026-11-02T12:00:00.000Z");
  });

  it("leaves out reverts, the first file, basics, and cards not legal in Commander", () => {
    const { sql } = render("30");
    expect(sql).toContain("h.kind <> 'revert'");
    expect(sql).toContain("h.reverted_by is null");
    expect(sql).toContain("not first_file.added_exact");
    expect(sql).toContain("ci.added_exact");
    expect(sql).toContain("c.commander_legal");
    expect(sql).toContain("!~ '\\mBasic\\M'");
  });

  it("leaves out a card any of the reader's decks lists or is led by", () => {
    const { sql } = render("30");
    expect(sql).toContain("d.commander_oracle_id = a.oracle_id or d.partner_oracle_id = a.oracle_id");
    expect(sql).toContain("dc.oracle_id = a.oracle_id");
  });

  it("reads the newest save alone for Last time you added", () => {
    expect(render("last").sql).toContain("seq = (select max(seq) from raised)");
    expect(render("30").sql).not.toContain("max(seq)");
  });
});
