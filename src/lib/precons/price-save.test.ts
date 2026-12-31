import { PgDialect } from "drizzle-orm/pg-core";
import type { SQL } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";

const stub = vi.hoisted(() => ({ db: {} as Record<string, unknown>, upcoming: [] as unknown[], names: {} as Record<string, string[]> }));
vi.mock("../../db", () => ({ db: stub.db }));
vi.mock("./upcoming", async (original) => ({ ...(await original<typeof import("./upcoming")>()), loadUpcomingSets: async () => stub.upcoming }));
vi.mock("../announcements/collecting-read", () => ({ loadAnnouncedDeckNames: async () => stub.names }));
import type { SealedOffer } from "../stores/sealed";
import { insideCents, loadKnownDecks, manapoolOffers, preconPriceRows, savePreconPrices } from "./price-save";

const decks = [{ setCode: "MSC", name: "Doom Prevails" }, { setCode: "SLD", name: "Everyone's Invited" }];
const offer = (name: string, over: Partial<SealedOffer> = {}): SealedOffer => ({ name, setCode: null, tcgplayerProductId: null, priceCents: 5000, marketCents: null, quantity: 3, url: "https://x.test/1", ...over });

describe("preconPriceRows", () => {
  it("keeps one row per deck and edition: for sale before sold out, then the cheaper", () => {
    const rows = preconPriceRows([
      offer("Commander Deck Doom Prevails", { priceCents: 4000, quantity: 0 }), offer("Commander Deck Doom Prevails", { priceCents: 6000 }),
      offer("Commander Deck - Doom Prevails", { priceCents: 5500 }), offer("Commander Deck Doom Prevails Collector's Edition", { priceCents: 13000 }), offer("Commander Deck Display Doom Prevails", { priceCents: 1 }),
    ], decks);
    expect(rows.map((r) => [r.deckKey, r.edition, r.priceCents])).toEqual([["MSC:doomprevails", "regular", 5500], ["MSC:doomprevails", "collector", 13000]]);
  });
  it("knows a product the store words its own way by its id", () => {
    const odd = offer("Secret Lair Commander Deck: Party", { tcgplayerProductId: 7 });
    expect(preconPriceRows([odd], decks)).toEqual([]);
    expect(preconPriceRows([odd], decks, new Map([[7, { key: "SLD:everyonesinvited", edition: "regular" }]]))).toHaveLength(1);
  });
});

const text = (q: SQL) => new PgDialect().sqlToQuery(q).sql.replace(/\s+/g, " ");

describe("loadKnownDecks", () => {
  const now = new Date("2027-01-20T12:00:00Z");
  const known = async (listed: string[], releasesOn: string) => {
    stub.db.execute = async () => ({ rows: listed.map((name) => ({ set_code: "NAC", name })) });
    stub.upcoming = [{ code: "nac", releasesOn }];
    stub.names = { nac: ["Red Deck", "Blue Deck"] };
    return (await loadKnownDecks(now)).map((d) => d.name);
  };
  it("keeps a released set's announced decks until as many are listed", async () => {
    expect(await known([], "2027-01-20")).toEqual(["Red Deck", "Blue Deck"]);
    expect(await known(["Red Deck"], "2027-01-18")).toEqual(["Red Deck", "Red Deck", "Blue Deck"]);
    expect(await known(["Red Deck", "Blue Deck"], "2027-01-18")).toEqual(["Red Deck", "Blue Deck"]);
  });
});

describe("the store reads", () => {
  let asked: string;
  beforeEach(() => { stub.db.execute = async (q: SQL) => { asked = text(q); return { rows: [] }; }; });
  it("offers only what Mana Pool's newest feed lists, and throws on nothing", async () => {
    await expect(manapoolOffers()).rejects.toThrow(/no English product/);
    expect(asked).toContain("pr.as_of = (select max(as_of) from manapool_sealed_products)");
  });
  it("prices the cards inside from stock, and gives no figure with a card missing", async () => {
    await insideCents("cardkingdom");
    expect(asked).toContain("where not sold_out and as_of =");
    expect(asked).toContain("having bool_and(ch.cents is not null or k.type_line like 'Basic%')");
  });
});

describe("savePreconPrices", () => {
  const now = new Date("2026-12-31T10:00:00Z");
  const rows = preconPriceRows([offer("Commander Deck Doom Prevails")], decks);
  let log: string[];
  let last: { day: string | null; decks: number };
  beforeEach(() => {
    log = [];
    last = { day: "2026-12-30", decks: 1 };
    const tx = {
      execute: async (q: SQL) => { const t = text(q); log.push(t.split(" ")[0] === "delete" ? "delete" : t.includes("advisory") ? "lock" : "read"); return { rows: [last] }; },
      insert: () => ({ values: async (v: { insideCents: number | null }[]) => { log.push(`insert ${v.length} ${v[0].insideCents}`); } }),
    };
    stub.db.transaction = (run: (t: typeof tx) => unknown) => run(tx);
  });
  it("replaces the store's day under its lock, each deck with what its cards cost", async () => {
    expect(await savePreconPrices("manapool", "2026-12-31", rows, new Map([["MSC:doomprevails/regular", 9000]]), now)).toEqual({ day: "2026-12-31", written: 1, olderThan: null });
    expect(log).toEqual(["lock", "read", "delete", "insert 1 9000"]);
  });
  it("writes nothing for an older day, a day to come, or one that lost over half its decks", async () => {
    expect(await savePreconPrices("manapool", "2026-12-29", rows, new Map(), now)).toMatchObject({ written: 0, olderThan: "2026-12-30" });
    await expect(savePreconPrices("manapool", "2027-12-31", rows, new Map(), now)).rejects.toThrow(/not come yet/);
    last = { day: "2026-12-30", decks: 3 };
    await expect(savePreconPrices("manapool", "2026-12-31", rows, new Map(), now)).rejects.toThrow(/3 the day before/);
    expect(log).not.toContain("delete");
  });
});
