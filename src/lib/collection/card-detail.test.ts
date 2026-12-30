import { describe, expect, it, vi } from "vitest";
import { ENV_VIEW } from "@/test/env-view";

// Only the two reads are stood in for; the aggregation they feed is the real one, so a
// change to how a collection row becomes a BrowseCard still shows up here.
const selectCollectionRows = vi.fn();
vi.mock("./browse-read", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./browse-read")>()),
  selectCollectionRows: (...args: unknown[]) => selectCollectionRows(...args),
}));
const loadAvailability = vi.fn();
vi.mock("../decks/availability-query", () => ({
  loadAvailability: (...args: unknown[]) => loadAvailability(...args),
}));
// Stood in for the same reason the two reads above are: `loadCardDetail` now asks
// the feed for this card's printings, and the real one opens a connection the test
// setup forbids. Its `.catch` would swallow that into a null price and the test
// would still pass, having proved nothing about the snapshot it attaches.
const loadPrintingPrices = vi.fn();
vi.mock("../cards/prices", () => ({
  loadPrintingPrices: (...args: unknown[]) => loadPrintingPrices(...args),
}));
// The Wishlist section is always read now its switch is retired; stood in so no test opens a connection.
vi.mock("../cards/rulings-read", () => ({ loadRulings: async () => null }));
vi.mock("../wishlist/wishlist", () => ({ loadWishlistLine: async () => null }));
// The reader's store (store preference): Mana Pool unless a test sets another.
const readerStoreForPage = vi.fn(async (): Promise<string> => "manapool");
vi.mock("../stores/preference", () => ({ readerStoreForPage: (...args: unknown[]) => readerStoreForPage(...(args as [])) }));

import {
  catalogCard,
  loadCardDetail,
  type CatalogCardRow,
  type CatalogPrintingRow,
} from "./card-detail";

const card = (over: Partial<CatalogCardRow> = {}): CatalogCardRow => ({
  oracleId: "o-1",
  scryfallId: "s-default",
  name: "Arcane Signet",
  typeLine: "Artifact",
  manaCost: "{2}", cmc: 2,
  oracleText: "{T}: Add one mana of any color in your commander's identity.",
  keywords: [],
  rarity: "common",
  colorIdentity: [],
  imageUri: "https://img/oracle.jpg",
  layout: "normal",
  backImageUri: null,
  ...over,
});

// The default id is deliberately NOT the card's: most of these cases exercise the
// fallback, which is what a card whose default printing never ingested falls to.
const printing = (over: Partial<CatalogPrintingRow> = {}): CatalogPrintingRow => ({
  scryfallId: "s-other",
  setCode: "c21",
  setName: "Commander 2021",
  backImageUri: null,
  collectorNumber: "263",
  releasedAt: "2021-04-23",
  imageUri: "https://img/c21-263.jpg",
  flavorName: null,
  ...over,
});

describe("catalogCard", () => {
  it("carries the oracle fields through", () => {
    const c = catalogCard(card(), [printing()]);
    expect(c).toMatchObject({
      oracleId: "o-1",
      name: "Arcane Signet",
      typeLine: "Artifact",
      manaCost: "{2}",
      keywords: [],
      colorIdentity: [],
      rarity: "common",
    });
  });

  it("reports zero owned copies and no art preference", () => {
    const c = catalogCard(card(), [printing(), printing({ collectorNumber: "264" })]);
    expect(c.quantity).toBe(0);
    expect(c.preferredPrinting).toBeNull();
    expect(c.printings.every((p) => p.quantity === 0)).toBe(true);
    expect(c.printings.every((p) => Object.keys(p.finishes).length === 0)).toBe(true);
  });

  it("uppercases set codes for display, as owned printings are", () => {
    const c = catalogCard(card(), [printing({ setCode: "znr" })]);
    expect(c.printings[0].setCode).toBe("ZNR");
    expect(c.setCodes).toEqual(["ZNR"]);
  });

  it("sorts printings and de-duplicates set codes", () => {
    const c = catalogCard(card(), [
      printing({ setCode: "znr", collectorNumber: "12" }),
      printing({ setCode: "c21", collectorNumber: "263" }),
      printing({ setCode: "c21", collectorNumber: "9" }),
    ]);
    expect(c.printings.map((p) => `${p.setCode}-${p.collectorNumber}`))
      .toEqual(["C21-9", "C21-263", "ZNR-12"]);
    expect(c.setCodes).toEqual(["C21", "ZNR"]);
  });

  it("falls a printing with no art back to the oracle-level image", () => {
    const c = catalogCard(card(), [printing({ imageUri: null })]);
    expect(c.printings[0].imageUri).toBe("https://img/oracle.jpg");
  });

  // A card nobody owns is still flipped in the modal, and the printing the reader is
  // looking at owns its own back.
  it("carries each printing's own back face", () => {
    const c = catalogCard(card(), [
      printing({ setCode: "isd", imageUri: "https://img/isd.jpg", backImageUri: "https://img/isd-back.jpg" }),
      printing({ scryfallId: "s-2", setCode: "sld", imageUri: "https://img/sld.jpg", backImageUri: "https://img/sld-back.jpg" }),
    ]);
    expect(c.printings.map((p) => p.backImageUri))
      .toEqual(["https://img/isd-back.jpg", "https://img/sld-back.jpg"]);
  });

  // The state every printing is in until the catalog is re-seeded against the new column.
  it("falls a printing with no back of its own to the oracle-level one", () => {
    const c = catalogCard(
      { ...card(), backImageUri: "https://img/oracle-back.jpg" },
      [printing({ imageUri: "https://img/isd.jpg" })],
    );
    expect(c.printings[0].backImageUri).toBe("https://img/oracle-back.jpg");
  });

  // The tile that opened this modal draws the oracle-level image, so the modal has to
  // land on the printing that image came from — not on whichever set code sorts first.
  it("takes art and primary set from the printing the oracle image came from", () => {
    const c = catalogCard(card(), [
      printing({ setCode: "aaa", imageUri: "https://img/aaa.jpg" }),
      printing({ scryfallId: "s-default", setCode: "znr", imageUri: "https://img/znr.jpg" }),
    ]);
    expect(c.imageUri).toBe("https://img/znr.jpg");
    expect(c.primarySetCode).toBe("ZNR");
  });

  it("takes art and primary set from the first printing that has art", () => {
    const c = catalogCard(card({ imageUri: null }), [
      printing({ setCode: "aaa", imageUri: null }),
      printing({ setCode: "bbb", imageUri: "https://img/bbb.jpg" }),
    ]);
    expect(c.imageUri).toBe("https://img/bbb.jpg");
    expect(c.primarySetCode).toBe("BBB");
  });

  // The modal's price tag belongs to the printing it opens on, so an unowned card opens on
  // one the shop carries NOW (Zul Ashur opened on FDC #135, never stocked, over five live
  // printings). Live is a non-foil price at the newest as_of.
  describe("the printing an unowned card opens on", () => {
    const NEWEST = new Date("2026-09-22T01:20:25Z");
    const fact = (cents: number | null, over: { foilCents?: number | null; asOf?: Date } = {}) =>
      ({ cents, foilCents: over.foilCents ?? null, etchedCents: null, asOf: over.asOf ?? NEWEST });
    const prices = (by: Record<string, ReturnType<typeof fact>>) => ({
      byScryfallId: by, byPrintingKey: {}, ambiguousKeys: [], catalogIds: Object.keys(by), catalogKeys: [], newestAsOf: NEWEST,
    });
    const rows = () => [
      printing({ scryfallId: "s-fdc", setCode: "fdc", collectorNumber: "135", imageUri: "https://img/fdc.jpg" }),
      printing({ scryfallId: "s-cheap", setCode: "fdn", collectorNumber: "77", imageUri: "https://img/fdn77.jpg" }),
      printing({ scryfallId: "s-dear", setCode: "fdn", collectorNumber: "326", imageUri: "https://img/fdn326.jpg" }),
    ];

    it("opens on the oracle's own printing when it is live, first in the list", () => {
      const c = catalogCard(card({ scryfallId: "s-dear" }), rows(), prices({ "s-cheap": fact(32), "s-dear": fact(203) }));
      expect(c.printings[0].collectorNumber).toBe("326");
      expect(c.imageUri).toBe("https://img/fdn326.jpg");
    });

    it("otherwise opens on the cheapest live printing with art, not the one that sorts first", () => {
      const c = catalogCard(card({ scryfallId: "s-fdc" }), rows(), prices({ "s-cheap": fact(32), "s-dear": fact(203) }));
      expect(c.printings[0].collectorNumber).toBe("77");
      expect(c.primarySetCode).toBe("FDN");
      // The rest keep their order.
      expect(c.printings.map((p) => p.collectorNumber)).toEqual(["77", "135", "326"]);
    });

    // Each case below leaves ONE disqualified printing cheaper than the live winner, so counting
    // it would move that printing to the front.
    it("does not count a stale row as live", () => {
      const c = catalogCard(card({ scryfallId: "s-fdc" }), rows(), prices({
        "s-cheap": fact(5, { asOf: new Date("2026-09-01T00:00:00Z") }),
        "s-dear": fact(203),
      }));
      expect(c.printings[0].collectorNumber).toBe("326");
    });

    it("does not count a foil-only row as live", () => {
      const c = catalogCard(card({ scryfallId: "s-fdc" }), rows(), prices({
        "s-cheap": fact(null, { foilCents: 4 }),
        "s-dear": fact(203),
      }));
      expect(c.printings[0].collectorNumber).toBe("326");
    });

    it("skips a live printing drawn only in the oracle's fallback art", () => {
      const r = rows();
      r[1] = { ...r[1], imageUri: null };
      // The card itself has art, so the printing still resolves a picture: just not its own.
      const c = catalogCard(card({ scryfallId: "s-fdc" }), r, prices({ "s-cheap": fact(10), "s-dear": fact(203) }));
      expect(c.printings.find((p) => p.collectorNumber === "77")?.imageUri).not.toBeNull();
      expect(c.printings[0].collectorNumber).toBe("326");
    });

    it("passes over a live oracle printing drawn only in fallback art", () => {
      const r = rows();
      r[2] = { ...r[2], imageUri: null };
      const c = catalogCard(card({ scryfallId: "s-dear" }), r, prices({ "s-cheap": fact(32), "s-dear": fact(20) }));
      expect(c.printings[0].collectorNumber).toBe("77");
    });

    it("keeps today's order when no printing is live", () => {
      const c = catalogCard(card({ scryfallId: "s-fdc" }), rows(), prices({}));
      expect(c.printings.map((p) => p.collectorNumber)).toEqual(["135", "77", "326"]);
    });
  });

  // A `cards` row whose printings never ingested still has to open — the modal
  // falls through to the identity gradient rather than rendering nothing.
  it("survives a card with no printings", () => {
    const c = catalogCard(card({ imageUri: null }), []);
    expect(c.printings).toEqual([]);
    expect(c.setCodes).toEqual([]);
    expect(c.primarySetCode).toBe("");
    expect(c.imageUri).toBeNull();
  });

  it("coerces a rarity outside the known vocabulary to common", () => {
    expect(catalogCard(card({ rarity: "bonus" }), []).rarity).toBe("common");
    expect(catalogCard(card({ rarity: "mythic" }), []).rarity).toBe("mythic");
  });
});

// The modal renders availability, and every surface but /collection opens it holding
// nothing but an oracle id — so the query has to carry it or the same card shows its
// claims in one place and hides them in another.
describe("loadCardDetail availability", () => {
  const row = {
    oracleId: "o-1",
    quantity: 2,
    setCode: "c21",
    collectorNumber: "263",
    finish: "nonfoil",
    setName: "Commander 2021",
    releasedAt: "2021-04-23",
    preferredSetCode: null,
    preferredCollectorNumber: null,
    name: "Arcane Signet",
    typeLine: "Artifact",
    manaCost: "{2}",
    oracleText: null,
    keywords: [],
    rarity: "common",
    colorIdentity: [],
    cardImageUri: "https://img/oracle.jpg",
    exactImageUri: null,
    representativeImageUri: null,
  };
  const EMPTY_PRICES = { byScryfallId: {}, byPrintingKey: {}, ambiguousKeys: [], catalogIds: [], catalogKeys: [], newestAsOf: null };
  const PRICES = {
    byScryfallId: { "s-1": { cents: 241, foilCents: null, etchedCents: null, asOf: new Date("2026-09-08T09:00:00Z") } },
    byPrintingKey: {},
    ambiguousKeys: [],
    catalogIds: ["s-1"],
    catalogKeys: ["C21|263"],
    newestAsOf: new Date("2026-09-08T09:00:00Z"),
  };
  const availability = {
    owned: 2,
    hard: 2,
    soft: 0,
    free: 0,
    claims: [{ id: "d-1", name: "Atraxa", quantity: 2, mature: true, pending: false, commander: false }],
  };

  it("joins the owned card's availability at the default vantage", async () => {
    selectCollectionRows.mockResolvedValue([row]);
    loadAvailability.mockResolvedValue(new Map([["o-1", availability]]));
    loadPrintingPrices.mockResolvedValue(EMPTY_PRICES);
    const card = await loadCardDetail("user_1", "o-1", undefined, ENV_VIEW);
    expect(card?.availability).toEqual(availability);
    // Row 1.5: card detail is off any deck's own decklist, so no deck is excluded —
    // passing one here would silently switch the surface to the other `free` formula.
    const [user, opts] = loadAvailability.mock.calls[0] as [string, { oracleIds: string[]; excludeDeckId?: string }];
    expect(user).toBe("user_1");
    expect(opts.oracleIds).toEqual(["o-1"]);
    expect("excludeDeckId" in opts).toBe(false);
  });

  // /collection fails quiet on this read; the modal must too. Losing the card because
  // its claims could not be counted is the worse failure.
  it("keeps the card when the availability read fails", async () => {
    selectCollectionRows.mockResolvedValue([row]);
    loadAvailability.mockRejectedValue(new Error("down"));
    loadPrintingPrices.mockResolvedValue(EMPTY_PRICES);
    const card = await loadCardDetail("user_1", "o-1", undefined, ENV_VIEW);
    expect(card?.name).toBe("Arcane Signet");
    expect(card?.availability).toBeNull();
  });

  it("attaches the card's price snapshot", async () => {
    selectCollectionRows.mockResolvedValue([row]);
    loadAvailability.mockResolvedValue(new Map());
    loadPrintingPrices.mockResolvedValue(PRICES);
    const card = await loadCardDetail("user_1", "o-1", undefined, ENV_VIEW);
    expect(card?.prices).toEqual(PRICES);
    expect(loadPrintingPrices).toHaveBeenCalledWith("o-1", "manapool");
    expect(card?.priceStore).toBe("manapool");
  });

  it("prices the card in the reader's store and names it on the payload", async () => {
    readerStoreForPage.mockResolvedValueOnce("tcgplayer");
    selectCollectionRows.mockResolvedValue([row]);
    loadAvailability.mockResolvedValue(new Map());
    loadPrintingPrices.mockResolvedValue(PRICES);
    const card = await loadCardDetail("user_1", "o-1", undefined, ENV_VIEW);
    expect(loadPrintingPrices).toHaveBeenLastCalledWith("o-1", "tcgplayer");
    expect(card?.priceStore).toBe("tcgplayer");
  });

  it("prices in Mana Pool when the store read fails", async () => {
    readerStoreForPage.mockRejectedValueOnce(new Error("down"));
    selectCollectionRows.mockResolvedValue([row]);
    loadAvailability.mockResolvedValue(new Map());
    loadPrintingPrices.mockResolvedValue(PRICES);
    const card = await loadCardDetail("user_1", "o-1", undefined, ENV_VIEW);
    expect(loadPrintingPrices).toHaveBeenLastCalledWith("o-1", "manapool");
    expect(card?.priceStore).toBe("manapool");
  });

  // The live-printing rule is the UNOWNED branch's alone. An owned card opens on the reader's
  // own copy and their saved pick, whatever the shop is carrying.
  it("leaves an owned card's printings and saved preference as they were", async () => {
    selectCollectionRows.mockResolvedValue([
      { ...row, preferredSetCode: "c21", preferredCollectorNumber: "263" },
      { ...row, setCode: "znr", collectorNumber: "1", setName: "Zendikar Rising", preferredSetCode: "c21", preferredCollectorNumber: "263" },
    ]);
    loadAvailability.mockResolvedValue(new Map());
    loadPrintingPrices.mockResolvedValue({
      ...PRICES,
      byScryfallId: {},
      byPrintingKey: { "ZNR|1": { cents: 5, foilCents: null, etchedCents: null, asOf: PRICES.newestAsOf } },
    });
    const card = await loadCardDetail("user_1", "o-1", undefined, ENV_VIEW);
    expect(card?.preferredPrinting).toEqual({ setCode: "C21", collectorNumber: "263" });
    const { resolvedPrinting } = await import("./browse");
    expect(resolvedPrinting(card!)?.collectorNumber).toBe("263");
  });

  // The unowned card is the whole point of the feature — it is the case with no
  // printing region for a figure to sit beside — so its loader path gets its own
  // case rather than riding the owned one's.
  it("attaches the snapshot on the unowned path too", async () => {
    selectCollectionRows.mockResolvedValue([]);
    loadPrintingPrices.mockResolvedValue(PRICES);
    const rows = [{ oracleId: "o-1", scryfallId: "s-1", name: "Arcane Signet" }];
    vi.doMock("../../db", () => ({
      db: {
        select: () => ({
          from: () => ({
            where: async () => rows,
            leftJoin: () => ({ where: async () => [] }),
          }),
        }),
        // The proxy read runs on both branches of this loader, so every stub of
        // the db has to answer it. It returns no decks here, which is the state
        // every case in this file is about.
        execute: async () => ({ rows: [] }),
      },
    }));

    // The db stub above is scoped to this case; the real module is restored after.
    vi.resetModules();
    const { loadCardDetail: fresh } = await import("./card-detail");
    const card = await fresh("user_1", "o-1", undefined, ENV_VIEW);
    vi.doUnmock("../../db");

    expect(card?.prices).toEqual(PRICES);
  });

  // Both branches load it, and the UNOWNED branch is the one that matters: the
  // headline proxy is a card the player owns no copy of, so a receipt that could
  // only name printing decks for owned cards would miss every case the feature
  // exists for.
  it("names the decks printing an unowned card", async () => {
    selectCollectionRows.mockResolvedValue([]);
    loadPrintingPrices.mockResolvedValue(PRICES);
    const rows = [{ oracleId: "o-1", scryfallId: "s-1", name: "Arcane Signet" }];
    vi.doMock("../../db", () => ({
      db: {
        select: () => ({
          from: () => ({
            where: async () => rows,
            leftJoin: () => ({ where: async () => [] }),
          }),
        }),
        execute: async () => ({ rows: [{ id: "d-1", name: "HD Gods" }] }),
      },
    }));
    vi.resetModules();
    const { loadCardDetail: fresh } = await import("./card-detail");
    const card = await fresh("user_1", "o-1", undefined, ENV_VIEW);
    vi.doUnmock("../../db");

    expect(card?.proxiedBy).toEqual([{ id: "d-1", name: "HD Gods" }]);
  });

  // The OWNED branch, which is a different code path: availability, prices and
  // this read start together there. Without a case here, dropping
  // `proxyingDecks` from that `Promise.all` would leave every test green — the
  // unowned case below would still pass, and it is the only other one asserting
  // a non-empty list.
  it("names the decks printing a card the player also owns", async () => {
    selectCollectionRows.mockResolvedValue([row]);
    loadAvailability.mockResolvedValue(new Map());
    loadPrintingPrices.mockResolvedValue(PRICES);
    vi.doMock("../../db", () => ({
      db: { execute: async () => ({ rows: [{ id: "d-2", name: "Prismari Artistry" }] }) },
    }));
    vi.resetModules();
    const { loadCardDetail: fresh } = await import("./card-detail");
    const card = await fresh("user_1", "o-1", undefined, ENV_VIEW);
    vi.doUnmock("../../db");

    expect(card?.proxiedBy).toEqual([{ id: "d-2", name: "Prismari Artistry" }]);
  });

  // A failed proxy read costs the block, never the card — the same bargain the
  // availability and price reads beside it make.
  it("keeps the card when the proxy read fails", async () => {
    selectCollectionRows.mockResolvedValue([]);
    loadPrintingPrices.mockResolvedValue(PRICES);
    const rows = [{ oracleId: "o-1", scryfallId: "s-1", name: "Arcane Signet" }];
    vi.doMock("../../db", () => ({
      db: {
        select: () => ({
          from: () => ({
            where: async () => rows,
            leftJoin: () => ({ where: async () => [] }),
          }),
        }),
        execute: async () => { throw new Error("proxy read down"); },
      },
    }));
    vi.resetModules();
    const { loadCardDetail: fresh } = await import("./card-detail");
    const card = await fresh("user_1", "o-1", undefined, ENV_VIEW);
    vi.doUnmock("../../db");

    expect(card?.oracleId).toBe("o-1");
    // NULL, not `[]`. An empty list says "no deck prints this", which a failed
    // read cannot claim — and the sheet would then draw an unchecked toggle over
    // an already-proxied card, leaving no way to unmark it.
    expect(card?.proxiedBy).toBeNull();
  });

  // The figure is the one thing on this card the reader can live without. A feed
  // that cannot be reached costs them a number, never the card — and null is not
  // `no stock`: nobody asked the store anything.
  it("keeps the card when the price read fails, with a null snapshot", async () => {
    selectCollectionRows.mockResolvedValue([row]);
    loadAvailability.mockResolvedValue(new Map());
    loadPrintingPrices.mockRejectedValue(new Error("feed down"));
    const card = await loadCardDetail("user_1", "o-1", undefined, ENV_VIEW);
    expect(card?.name).toBe("Arcane Signet");
    expect(card?.prices).toBeNull();
  });
});

// The gate's fail-soft half, with its reader injected: a read that throws, or finds no card, leaves
// both fields absent, which keeps the door shut. The wiring into both branches of `loadCardDetail`
// is `probe:swap-fits-data`'s, against a real database.
describe("fitsGate", () => {
  // The swap tools and Find a deck's read are retired (always on), so wherever the gate is read the door opens the view.
  it("reads both flags off one row, with the read on beside them", async () => {
    const { fitsGate } = await import("./card-detail");
    const on = { execute: async () => ({ rows: [{ commander_legal: true, has_decks: false }] }) };
    expect(await fitsGate("user_1", "o-1", on)).toEqual({ commanderLegal: true, hasDecks: false, fitsRead: true });
  });

  // Retired switch: the variable set to false in the environment no longer shuts the door.
  it("reads the gate whatever SWAP_TOOLS_ENABLED says", async () => {
    const { fitsGate } = await import("./card-detail");
    const execute = vi.fn(async () => ({ rows: [{ commander_legal: true, has_decks: true }] }));
    try {
      vi.stubEnv("SWAP_TOOLS_ENABLED", "false");
      expect(await fitsGate("user_1", "o-1", { execute })).toEqual({ commanderLegal: true, hasDecks: true, fitsRead: true });
      expect(execute).toHaveBeenCalledTimes(1);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  // Unreleased-out-date handoff O4: the street date rides beside `unreleased`, only while it is still ahead.
  it("carries a card not out yet with its release date, and drops a date already past", async () => {
    const { fitsGate } = await import("./card-detail");
    const row = (out_on: string | null) => ({ execute: async () => ({ rows: [{ commander_legal: false, unreleased: true, out_on, has_decks: true }] }) });
    expect(await fitsGate("user_1", "o-1", row("2999-04-09"))).toEqual({ commanderLegal: false, unreleased: true, outOn: "2999-04-09", hasDecks: true, fitsRead: true });
    expect(await fitsGate("user_1", "o-1", row("2020-01-01"))).toEqual({ commanderLegal: false, unreleased: true, hasDecks: true, fitsRead: true });
    expect(await fitsGate("user_1", "o-1", row(null))).toEqual({ commanderLegal: false, unreleased: true, hasDecks: true, fitsRead: true });
  });

  it("is absent for a card it cannot find, and when the read fails", async () => {
    const { fitsGate } = await import("./card-detail");
    expect(await fitsGate("user_1", "o-1", { execute: async () => ({ rows: [] }) })).toEqual({});
    expect(await fitsGate("user_1", "o-1", { execute: async () => { throw new Error("down"); } })).toEqual({});
  });
});

describe("loadCardDetail's round trips", () => {
  const ownedRow = {
    oracleId: "o-1", quantity: 1, setCode: "c21", collectorNumber: "263", finish: "nonfoil",
    setName: "Commander 2021", releasedAt: "2021-04-23", preferredSetCode: null,
    preferredCollectorNumber: null, name: "Arcane Signet", typeLine: "Artifact", manaCost: "{2}",
    oracleText: null, keywords: [], rarity: "common", colorIdentity: [],
    cardImageUri: "https://img/oracle.jpg", exactImageUri: null, representativeImageUri: null,
  };
  const catalogRow = { oracleId: "o-1", scryfallId: "s-1", name: "Arcane Signet", gameChanger: false };

  /** A fresh module over a db stub that counts what it is asked, plus the two side reads. */
  const cardComboCalls: unknown[] = [];
  const dbSpies: { mockRestore: () => void }[] = [];
  async function fresh(opts: { catalog: unknown[] | Error | "stall"; printings?: Promise<unknown[]>; token?: unknown; gateRows?: unknown[]; cardCombos?: unknown }) {
    cardComboCalls.length = 0;
    const asked = { select: 0, printings: 0, execute: 0, flags: 0, token: [] as string[] };
    vi.doMock("../bracket/flags-read", () => ({
      loadBracketFlags: async () => { asked.flags += 1; return new Map(); },
    }));
    // The near-combos read (combos close UI-3), counted apart so `asked` keeps its shipped shape.
    vi.doMock("../combos/near-combos", () => ({
      CARD_COMBOS_SHORTLIST: 200,
      loadCardCombos: async (args: unknown) => { cardComboCalls.push(args); return opts.cardCombos ?? { combos: [], total: 0, inScope: false }; },
    }));
    // An id the card catalog does not hold is asked of the token loader (bug batch 2026-10-12).
    vi.doMock("../tokens/detail", () => ({
      loadTokenDetail: async (id: string) => { asked.token.push(id); return opts.token ?? null; },
    }));
    vi.resetModules();
    // The REAL db module (its pool never connects: the setup file's stub URL), with its two methods
    // spied, and never a `vi.doMock` factory. The loader imports `../../db` lazily from several reads
    // in one tick (`proxyingDecks`, `fitsGate`), and Vitest's factory mock pushes its id onto the
    // importer's shared callstack while it resolves: a second concurrent import of it sees that id and
    // falls through to the real module. The gate then queried the stub URL, failed and read `{}`.
    // A real module is cached like any other, so every concurrent import gets these spies.
    vi.doUnmock("../../db");
    const { db } = await import("../../db");
    dbSpies.push(vi.spyOn(db, "select").mockImplementation((() => {
      asked.select += 1;
      return {
        from: () => ({
          where: async () => {
            if (opts.catalog === "stall") return new Promise<never>(() => {});
            if (opts.catalog instanceof Error) throw opts.catalog;
            return opts.catalog;
          },
          leftJoin: () => ({ where: () => { asked.printings += 1; return opts.printings ?? Promise.resolve([]); } }),
        }),
      };
    }) as never));
    dbSpies.push(vi.spyOn(db, "execute").mockImplementation((async () => {
      asked.execute += 1;
      return { rows: opts.gateRows ?? [] };
    }) as never));
    const mod = await import("./card-detail");
    return { load: mod.loadCardDetail, asked };
  }
  const done = () => {
    for (const spy of dbSpies.splice(0)) spy.mockRestore();
    vi.doUnmock("../bracket/flags-read");
    vi.doUnmock("../combos/near-miss");
    vi.doUnmock("../combos/near-combos");
    vi.doUnmock("../tokens/detail");
  };
  const flush = () => new Promise((r) => setTimeout(r, 0));

  it("stops an unknown id after its two stage-1 reads", async () => {
    selectCollectionRows.mockResolvedValue([]);
    loadPrintingPrices.mockClear();
    loadAvailability.mockClear();
    const { load, asked } = await fresh({ catalog: [] });
    try {
      expect(await load("user_1", "o-missing", undefined, ENV_VIEW)).toBeNull();
      // Long enough for any read started behind the return to have reached its stub.
      for (let i = 0; i < 5; i += 1) await flush();
      expect(asked).toEqual({ select: 1, printings: 0, execute: 0, flags: 0, token: ["o-missing"] });
      expect(loadPrintingPrices).not.toHaveBeenCalled();
      expect(loadAvailability).not.toHaveBeenCalled();
    } finally { done(); }
  });

  it("answers an id the card catalog does not hold with its token's details, and reads nothing else", async () => {
    selectCollectionRows.mockResolvedValue([]);
    const token = { kind: "token", oracleId: "t-1", name: "Goblin" };
    const { load, asked } = await fresh({ catalog: [], token });
    try {
      expect(await load("user_1", "t-1", undefined, ENV_VIEW)).toBe(token);
      for (let i = 0; i < 5; i += 1) await flush();
      expect(asked).toEqual({ select: 1, printings: 0, execute: 0, flags: 0, token: ["t-1"] });
    } finally { done(); }
  });

  it("starts every owned-card read before any of them answers", async () => {
    selectCollectionRows.mockResolvedValue([ownedRow]);
    let answer!: (v: unknown) => void;
    loadPrintingPrices.mockReset();
    loadPrintingPrices.mockReturnValue(new Promise((r) => { answer = r; }));
    loadAvailability.mockReset();
    loadAvailability.mockResolvedValue(new Map());
    const { load, asked } = await fresh({ catalog: [catalogRow] });
    try {
      const pending = load("user_1", "o-1", undefined, ENV_VIEW);
      // Each read starts behind a dynamic import, which takes real time on a cold run, so wait for them rather than count
      // ticks. The prices read is held open throughout: everything else being asked while it has not answered is the claim.
      await vi.waitFor(() => {
        expect(loadAvailability).toHaveBeenCalled();
        expect(asked.flags).toBe(1);
        expect(cardComboCalls).toHaveLength(1);
        expect(asked.execute).toBeGreaterThanOrEqual(1);
      });
      answer(null);
      expect((await pending)?.name).toBe("Arcane Signet");
    } finally { done(); }
  });

  it("starts every unowned-card read before any of them answers", async () => {
    selectCollectionRows.mockResolvedValue([]);
    let answer!: (v: unknown[]) => void;
    const printings = new Promise<unknown[]>((r) => { answer = r; });
    loadPrintingPrices.mockReset();
    loadPrintingPrices.mockResolvedValue(null);
    const { load, asked } = await fresh({ catalog: [catalogRow], printings });
    try {
      const pending = load("user_1", "o-1", undefined, ENV_VIEW);
      // The printings read is held open: the others being asked while it has not answered is the claim.
      await vi.waitFor(() => {
        expect(asked.printings).toBe(1);
        expect(loadPrintingPrices).toHaveBeenCalled();
        expect(asked.flags).toBe(1);
        expect(cardComboCalls).toHaveLength(1);
      });
      answer([]);
      expect((await pending)?.oracleId).toBe("o-1");
    } finally { done(); }
  });

  // The swap tools' switch is retired: the Fits door's gate is read for every reader, whatever the
  // env handed in or the environment says. Sentinel envs, so no assertion prints the process environment.
  it("reads the Fits gate whatever the reader's env or the environment says", async () => {
    const ON = { SWAP_TOOLS_ENABLED: "true" } as unknown as NodeJS.ProcessEnv;
    const OFF = { SWAP_TOOLS_ENABLED: "false" } as unknown as NodeJS.ProcessEnv;
    selectCollectionRows.mockResolvedValue([ownedRow]);
    loadPrintingPrices.mockReset();
    loadPrintingPrices.mockResolvedValue(null);
    loadAvailability.mockReset();
    loadAvailability.mockResolvedValue(new Map());
    const { load } = await fresh({ catalog: [catalogRow], gateRows: [{ commander_legal: true, has_decks: true }] });
    try {
      vi.stubEnv("SWAP_TOOLS_ENABLED", "false");
      const on = await load("user_1", "o-1", undefined, ON);
      expect([on?.commanderLegal, on?.hasDecks, on?.fitsRead]).toEqual([true, true, true]);
      vi.stubEnv("SWAP_TOOLS_ENABLED", "true");
      const off = await load("user_1", "o-1", undefined, OFF);
      expect([off?.commanderLegal, off?.hasDecks, off?.fitsRead]).toEqual([true, true, true]);
    } finally {
      vi.unstubAllEnvs();
      done();
    }
  });

  it("keeps an owned card when the catalog read it does not need fails", async () => {
    selectCollectionRows.mockResolvedValue([ownedRow]);
    loadPrintingPrices.mockReset();
    loadPrintingPrices.mockResolvedValue(null);
    loadAvailability.mockReset();
    loadAvailability.mockResolvedValue(new Map());
    const { load } = await fresh({ catalog: new Error("catalog down") });
    try {
      expect((await load("user_1", "o-1", undefined, ENV_VIEW))?.name).toBe("Arcane Signet");
    } finally { done(); }
  });

  it("does not hold an owned card on a catalog read it never uses", async () => {
    selectCollectionRows.mockResolvedValue([ownedRow]);
    loadPrintingPrices.mockReset();
    loadPrintingPrices.mockResolvedValue(null);
    loadAvailability.mockReset();
    loadAvailability.mockResolvedValue(new Map());
    const { load } = await fresh({ catalog: "stall" });
    try {
      expect((await load("user_1", "o-1", undefined, ENV_VIEW))?.name).toBe("Arcane Signet");
    } finally { done(); }
  });

  it("keeps an unowned card when its printings read fails", async () => {
    selectCollectionRows.mockResolvedValue([]);
    loadPrintingPrices.mockReset();
    loadPrintingPrices.mockResolvedValue(null);
    const { load } = await fresh({ catalog: [catalogRow], printings: (() => {
      // Rejects for the loader, and is marked handled so the test itself raises nothing.
      const failed = Promise.reject(new Error("printings down"));
      failed.catch(() => {});
      return failed;
    })() });
    try {
      expect((await load("user_1", "o-1", undefined, ENV_VIEW))?.oracleId).toBe("o-1");
    } finally { done(); }
  });

  // Alternate printings from search (#3002): an owned card lists the catalog printings it holds none of.
  it("lists the catalog printings an owned card holds none of, with no held-art fallback", async () => {
    selectCollectionRows.mockResolvedValue([ownedRow]);
    loadPrintingPrices.mockReset();
    loadPrintingPrices.mockResolvedValue(null);
    loadAvailability.mockReset();
    loadAvailability.mockResolvedValue(new Map());
    const catalogPrintings = [
      { scryfallId: "p-held", setCode: "c21", setName: "Commander 2021", collectorNumber: "263", releasedAt: "2021-04-23", imageUri: "https://img/held.jpg", backImageUri: null, flavorName: null },
      { scryfallId: "p-other", setCode: "eld", setName: "Throne of Eldraine", collectorNumber: "331", releasedAt: "2019-10-04", imageUri: null, backImageUri: null, flavorName: null },
    ];
    const { load } = await fresh({ catalog: [catalogRow], printings: Promise.resolve(catalogPrintings) });
    try {
      const card = await load("user_1", "o-1", undefined, ENV_VIEW);
      expect(card?.otherPrintings?.map((x) => `${x.setCode}|${x.collectorNumber}`)).toEqual(["ELD|331"]);
      // The aggregate's first held image must not dress a printing that has none of its own.
      expect(card?.otherPrintings?.[0]?.imageUri ?? null).toBeNull();
    } finally { done(); }
  });

  // Combos one piece away UI-3: ONE combo read per card.
  describe("the combo block's read", () => {
    const line = { variantId: "v1", others: [], produces: [], steps: null, manaNeeded: null, manaValueNeeded: null, notablePrerequisites: null, usesCommander: false };

    it("reads the near combos (two-card, uncapped, the commanders apart) and sets them on the card", async () => {
      selectCollectionRows.mockResolvedValue([ownedRow]);
      loadPrintingPrices.mockReset();
      loadPrintingPrices.mockResolvedValue(null);
      loadAvailability.mockReset();
      loadAvailability.mockResolvedValue(new Map());
      const { load } = await fresh({ catalog: [catalogRow], cardCombos: { combos: [line], total: 1, inScope: true } });
      try {
        const card = await load("user_1", "o-1", ["d-1", "c-1"], ENV_VIEW, ["c-1"]);
        expect(cardComboCalls).toEqual([
          expect.objectContaining({ userId: "user_1", oracleId: "o-1", maxPieces: 2, cap: 200, deck: { oracleIds: ["d-1", "c-1"], commanderOracleIds: ["c-1"] } }),
        ]);
        expect(card?.cardCombos).toEqual({ combos: [line], inScope: true });
        expect(card && "comboPartners" in card).toBe(false);
      } finally { done(); }
    });

    it("opened outside a deck: no deck in scope", async () => {
      selectCollectionRows.mockResolvedValue([]);
      loadPrintingPrices.mockReset();
      loadPrintingPrices.mockResolvedValue(null);
      const { load } = await fresh({ catalog: [catalogRow] });
      try {
        await load("user_1", "o-1", undefined, ENV_VIEW);
        expect(cardComboCalls).toEqual([expect.objectContaining({ deck: undefined })]);
      } finally { done(); }
    });
  });
});
