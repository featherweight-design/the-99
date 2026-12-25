import { drizzle } from "drizzle-orm/neon-serverless";
import { beforeEach, describe, expect, it, vi } from "vitest";

const read = vi.hoisted(() => ({ copies: new Map<string, { owned: number; free: number }>(), cents: new Map<string, number>() }));
vi.mock("../../db", () => ({ db: {} }));
vi.mock("../decks/availability-query", () => ({ loadAvailability: async () => read.copies }));
vi.mock("../decks/price-query", () => ({ loadPrices: async () => ({ prices: read.cents, newestAsOf: null }) }));
vi.mock("../decks/price", () => ({ priceState: () => "current", priceOf: (cents: number) => cents }));

import { MAYBE_TEXT_MAX } from "./limits";
import { maybeEvidenceQuery, readMaybeEvidence, type MaybeEvidenceArgs } from "./maybe-evidence";

const args = (over: Partial<MaybeEvidenceArgs> = {}): MaybeEvidenceArgs => ({
  userId: "u", deckId: "d", maybeIds: ["a", "b", "c"], colorIdentity: ["R"], inDeck: new Set(),
  limits: { capCents: null, sets: [], ownedOnly: false }, store: "tcgplayer", ...over,
});
const reader = (ids: string[]) => {
  const rows = ids.map((id) => ({ oracleId: id, name: id, typeLine: "Instant", oracleText: `${id} deals 2 damage.` }));
  const chain: Record<string, unknown> = {};
  for (const m of ["from", "where"]) chain[m] = () => chain;
  chain.then = (res: (v: unknown) => unknown, rej: (e: unknown) => unknown) => Promise.resolve(rows).then(res, rej);
  return { select: () => chain } as unknown as Parameters<typeof readMaybeEvidence>[1];
};
const names = async (over: Partial<MaybeEvidenceArgs>, ids = ["c", "a", "b"]) => (await readMaybeEvidence(args(over), reader(ids))).map((c) => c.name);

describe("maybeEvidenceQuery", () => {
  it("asks for cards the deck could take, each correlated read qualified", () => {
    const { sql } = maybeEvidenceQuery(drizzle.mock(), args({ limits: { capCents: null, sets: ["lea"], ownedOnly: false } })).toSQL();
    expect(sql).toContain(`"cards".type_line !~ '\\yBasic\\y'`);
    expect(sql).toContain('pi.oracle_id = "cards".oracle_id');
    expect(sql).toContain('"cards".commander_legal = true');
    expect(sql).toContain('"cards".color_identity <@');
    expect(sql).toContain('twin.oracle_id <> "cards".oracle_id');
  });
});

describe("readMaybeEvidence", () => {
  beforeEach(() => { read.copies = new Map(); read.cents = new Map(); });

  it("lists the box in its own order, without what the deck holds or could not take", async () => {
    expect(await names({})).toEqual(["a", "b", "c"]);
    expect(await names({ inDeck: new Set(["a"]) })).toEqual(["b", "c"]);
    expect(await names({}, ["b"])).toEqual(["b"]);
  });

  it("holds to the price cap, and keeps a card with no price", async () => {
    read.cents = new Map([["a", 300], ["b", 200]]);
    expect(await names({ limits: { capCents: 200, sets: [], ownedOnly: false } })).toEqual(["b", "c"]);
  });

  it("offers an owned-only run the cards with a copy to give, other decks' copies only when asked", async () => {
    read.copies = new Map([["a", { owned: 1, free: 1 }], ["b", { owned: 1, free: 0 }], ["c", { owned: 0, free: 0 }]]);
    const limits = { capCents: null, sets: [], ownedOnly: true };
    expect(await names({ limits })).toEqual(["a"]);
    expect(await names({ limits: { ...limits, otherDecks: true } })).toEqual(["a", "b"]);
  });

  it("lists every card of a full box, the first ones with their rules text", async () => {
    const ids = Array.from({ length: MAYBE_TEXT_MAX + 1 }, (_, i) => `card ${i}`);
    const cards = await readMaybeEvidence(args({ maybeIds: ids }), reader(ids));
    expect(cards).toHaveLength(ids.length);
    expect(cards[0].text).toContain("deals 2 damage");
    expect(cards.at(-1)!.text).toBeUndefined();
  });
});
