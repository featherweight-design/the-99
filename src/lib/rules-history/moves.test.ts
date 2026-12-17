import { PgDialect } from "drizzle-orm/pg-core";
import type { SQL } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";

// The read's own query, captured: what it joins on and filters by, rendered as Postgres would get it.
const seen = vi.hoisted(() => ({ joins: [] as unknown[], where: null as unknown, rows: [] as unknown[] }));
vi.mock("../../db", () => {
  const chain = {
    from: () => chain,
    innerJoin: (_t: unknown, on: unknown) => { seen.joins.push(on); return chain; },
    leftJoin: () => chain,
    where: (w: unknown) => { seen.where = w; return Promise.resolve(seen.rows); },
  };
  return { db: { select: () => chain } };
});

import { movedDecks, rangeOf, readRulesMoves } from "./moves";

const sqlOf = (s: unknown) => new PgDialect().sqlToQuery(s as SQL);

const row = (id: string, from: number[], to: number[] | null, name = id) => ({ id, name, art: null, from, to });

describe("the rules page's moved decks", () => {
  it("lists only decks whose range moved, by name", () => {
    expect(movedDecks([
      row("b", [4], [4, 5], "Zur"),
      row("a", [3], [3], "Atraxa"),
      row("c", [2], [3], "Krenko"),
    ]).map((d) => [d.name, d.from, d.to])).toEqual([
      ["Krenko", [2], [3]],
      ["Zur", [4], [4, 5]],
    ]);
  });

  it("leaves out a deck the re-read never reached", () => {
    expect(movedDecks([row("a", [3], null)])).toEqual([]);
  });

  it("reads a range in order and refuses a shape no writer makes", () => {
    expect(rangeOf([5, 4])).toEqual([4, 5]);
    expect(rangeOf([])).toBeNull();
    expect(rangeOf([0])).toBeNull();
    expect(rangeOf([3, 3])).toBeNull();
    expect(rangeOf([1, 2, 3])).toBeNull();
  });
});

describe("readRulesMoves", () => {
  beforeEach(() => { seen.joins = []; seen.where = null; seen.rows = []; });

  it("reads only the reader's own rows for this rules version, over decks the reader still owns", async () => {
    await readRulesMoves("u1");
    const owner = sqlOf(seen.joins[0]);
    expect(owner.sql).toContain('"decks"."user_id" = $');
    expect(owner.params).toContain("u1");
    const where = sqlOf(seen.where);
    expect(where.sql).toContain('"bracket_rules_moves"."user_id" = $');
    expect(where.sql).toContain('"bracket_rules_moves"."rules_version" = $');
    expect(where.params).toEqual(["u1", 2]);
  });

  it("has no answer until the re-read has reached one of the reader's decks", async () => {
    seen.rows = [row("a", [3], null)];
    expect(await readRulesMoves("u1")).toBeUndefined();
    seen.rows = [row("a", [3], null), row("b", [3], [3])];
    expect(await readRulesMoves("u1")).toEqual([]);
    seen.rows = [row("a", [3], [4, 5], "Yuriko")];
    expect((await readRulesMoves("u1"))?.map((d) => d.name)).toEqual(["Yuriko"]);
  });
});
