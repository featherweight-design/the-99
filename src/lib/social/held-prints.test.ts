// The printings a trade can name: whose holdings are read, which copies a deck or another trade has taken, and what a friend may see.
import { PgDialect } from "drizzle-orm/pg-core";
import { describe, expect, it, vi } from "vitest";

vi.mock("../../db", () => ({ db: { execute: vi.fn() } }));

import type { FriendSpareLine } from "./spares";
import { forReader, heldPrintsOf, heldPrintsQuery, withPrints } from "./held-prints";

const A = "0b6b8d7c-2f4e-4b1a-9a3e-1c2d3e4f5a6b";
const T = "2b6b8d7c-2f4e-4b1a-9a3e-1c2d3e4f5a6b";
const flat = (q: ReturnType<typeof heldPrintsQuery>) => new PgDialect().sqlToQuery(q).sql.replace(/\s+/g, " ");
const row = (over: Partial<Parameters<typeof heldPrintsOf>[0][number]> = {}) => ({
  oracle_id: A, set_code: "cmm", collector_number: "5", finish: "nonfoil", quantity: 1, scryfall_id: null, image_uri: null, set_name: "Commander Masters",
  promised: 0, decks: [] as string[], ...over,
});
const keys = (list: readonly { key: string }[] | undefined) => list?.map((p) => p.key);

describe("heldPrintsQuery", () => {
  it("reads a friend's holdings under the friendship and the spares grant, and the reader's own with neither", () => {
    const theirs = flat(heldPrintsQuery("v", "f", [A]));
    expect(theirs).toMatch(/exists \(select 1 from "friend_links" hfl where hfl\.user_id = \$\d+ and hfl\.friend_user_id = \$\d+\)/);
    expect(flat(heldPrintsQuery("v", "v", [A]))).not.toContain("friend_links");
  });

  it("leaves the trade being confirmed out of the copies already promised", () => {
    expect(flat(heldPrintsQuery("v", "v", [A], T))).toMatch(/and htr\.id <> \$\d+::uuid/);
    expect(flat(heldPrintsQuery("v", "v", [A]))).not.toContain("htr.id <>");
  });
});

describe("heldPrintsQuery's cost", () => {
  it("gathers the holder's decks and promised copies once, never per holding", () => {
    const q = flat(heldPrintsQuery("v", "v", [A]));
    expect(q).toMatch(/^with hpr as materialized \(.*hdk as materialized \(/);
    expect(q.slice(q.indexOf("select hci.oracle_id"))).not.toMatch(/"trade_cards"|"deck_printings"/);
  });
});

describe("heldPrintsOf", () => {
  it("puts a copy no deck uses first, and names the deck on the one that is kept", () => {
    const list = heldPrintsOf([row({ decks: ["Elves"] }), row({ set_code: "mh2" })]).get(A);
    expect(keys(list)).toEqual(["mh2|5|nonfoil", "cmm|5|nonfoil"]);
    expect(list?.map((p) => [p.kept, p.deck])).toEqual([[false, undefined], [true, "Elves"]]);
  });

  it("drops a holding another trade has taken whole, and one with no set beside one that has it", () => {
    expect(heldPrintsOf([row({ promised: 1 })]).get(A)).toBeUndefined();
    expect(keys(heldPrintsOf([row({ set_code: "", collector_number: "" }), row()]).get(A))).toEqual(["cmm|5|nonfoil"]);
    expect(keys(heldPrintsOf([row({ set_code: "", collector_number: "" })]).get(A))).toEqual(["||nonfoil"]);
  });

  it("takes a deck's copy from the non-foil holding first", () => {
    const list = heldPrintsOf([row({ finish: "foil", decks: ["Elves"] }), row({ decks: ["Elves"] })]).get(A);
    expect(keys(list)).toEqual(["cmm|5|foil", "cmm|5|nonfoil"]);
    expect(list?.[0].kept).toBe(false);
  });
});

describe("what a friend's list says", () => {
  it("leaves out what their decks use while there is another, and never names a deck", () => {
    const both = heldPrintsOf([row({ decks: ["Elves"] }), row({ set_code: "mh2" })]).get(A)!;
    expect(keys(forReader(both))).toEqual(["mh2|5|nonfoil"]);
    const only = heldPrintsOf([row({ decks: ["Elves"] })]).get(A)!;
    expect(keys(forReader(only))).toEqual(["cmm|5|nonfoil"]);
    expect(JSON.stringify(forReader(only))).not.toContain("Elves");
  });

  it("draws a printing the catalog does not name at the card's own price", () => {
    const held = heldPrintsOf([row({ decks: ["Elves"] }), row({ set_code: "mh2" })]);
    const line = { oracleId: A } as FriendSpareLine;
    expect(withPrints([line], held, null, { [A]: 150 }, true)[0].prints).toEqual([expect.objectContaining({ key: "mh2|5|nonfoil", cents: 150 })]);
    expect(withPrints([line], held, null, {}, false)[0].prints).toHaveLength(2);
  });
});
