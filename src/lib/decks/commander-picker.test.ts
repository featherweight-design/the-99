// The face picker's reads (Social R1 PR A, E2, G13). The deck row's query reads the viewer's own decks,
// newest first; `deckTiles` turns them into tiles; `probe:social` proves both, and the search, on a database.
import { describe, expect, it } from "vitest";
import {
  canLeadADeck, DECK_COMMANDER_TILES, deckCommandersQuery, deckTiles, faceCardsQuery, facePrintingsQuery,
  onePerIllustration, searchFaceCommanders, type FacePrintingRow,
} from "./commander-picker";

const VIEWER = "user_viewer";

const LEGEND = { type: "Legendary Creature — Elf Druid", text: "", cost: "{G}", layout: "normal" };
/** A deck row; `banned` names a commander of it that is no longer commander-legal. */
const deck = (lead: string, partner: string | null = null, banned: string[] = []) => ({
  deckId: `deck-${lead}`,
  leadId: lead, leadName: `Name ${lead}`, leadArt: `art/${lead}`, leadIdentity: ["G"],
  leadLegal: !banned.includes(lead), leadType: LEGEND.type, leadText: LEGEND.text, leadCost: LEGEND.cost, leadLayout: LEGEND.layout,
  partnerId: partner, partnerName: partner === null ? null : `Name ${partner}`, partnerArt: partner === null ? null : `art/${partner}`,
  partnerIdentity: partner === null ? null : ["U"],
  partnerLegal: partner === null ? null : !banned.includes(partner), partnerType: partner === null ? null : LEGEND.type,
  partnerText: partner === null ? null : LEGEND.text, partnerCost: partner === null ? null : LEGEND.cost,
  partnerLayout: partner === null ? null : LEGEND.layout,
});

describe("deckCommandersQuery", () => {
  it("reads only the viewer's own decks, newest first", () => {
    const q = deckCommandersQuery(VIEWER).toSQL();
    expect(q.sql).toContain(`where "decks"."user_id" = $1`);
    // Every deck, never a window: a run of new decks on one commander must not hide an older commander.
    expect(q.sql).not.toMatch(/\blimit\b/i);
    expect(q.sql).toContain(`order by "decks"."created_at" desc`);
    expect(q.params[0]).toBe(VIEWER);
  });

  it("joins the lead and the partner as two aliased cards", () => {
    const q = deckCommandersQuery(VIEWER).toSQL();
    expect(q.sql).toContain(`inner join "cards" "lead_card" on "lead_card"."oracle_id" = "decks"."commander_oracle_id"`);
    expect(q.sql).toContain(`left join "cards" "partner_card" on "partner_card"."oracle_id" = "decks"."partner_oracle_id"`);
    expect(q.sql).toContain(`"lead_card"."art_crop_uri"`);
    expect(q.sql).toContain(`"lead_card"."color_identity"`);
    expect(q.sql).toContain(`"partner_card"."color_identity"`);
  });
});

describe("deckTiles", () => {
  it("keeps the decks' order and draws a partner pair as two tiles, lead first", () => {
    expect(deckTiles([deck("a", "b"), deck("c")]).map((t) => t.oracleId)).toEqual(["a", "b", "c"]);
  });

  it("draws each commander once, where it first appears", () => {
    expect(deckTiles([deck("a"), deck("b", "a"), deck("a")]).map((t) => t.oracleId)).toEqual(["a", "b"]);
  });

  it("stops at eight tiles, even mid-pair", () => {
    // One solo deck first, so the eighth tile is the LEAD of the fourth pair and its partner is cut.
    const rows = [deck("solo"), ...Array.from({ length: 5 }, (_, i) => deck(`l${i}`, `p${i}`))];
    const tiles = deckTiles(rows);
    expect(tiles).toHaveLength(DECK_COMMANDER_TILES);
    expect(tiles.at(-1)?.oracleId).toBe("l3");
  });

  it("leaves out a commander that can no longer be a face, keeping its eligible partner, before the count", () => {
    expect(deckTiles([deck("a", "b", ["a"]), deck("c")]).map((t) => t.oracleId)).toEqual(["b", "c"]);
    const rows = [deck("x", null, ["x"]), ...Array.from({ length: 8 }, (_, i) => deck(`k${i}`))];
    expect(deckTiles(rows).map((t) => t.oracleId)).toEqual(Array.from({ length: 8 }, (_, i) => `k${i}`));
  });

  it("carries the name, the art crop and the colour identity", () => {
    expect(deckTiles([deck("a", "b")])).toEqual([
      { oracleId: "a", name: "Name a", artCropUri: "art/a", colorIdentity: ["G"] },
      { oracleId: "b", name: "Name b", artCropUri: "art/b", colorIdentity: ["U"] },
    ]);
  });
});

describe("searchFaceCommanders", () => {
  it("asks for nothing on a query too short to run, or not a string", async () => {
    await expect(searchFaceCommanders("a")).resolves.toEqual([]);
    await expect(searchFaceCommanders(7)).resolves.toEqual([]);
  });
});

const legend = { commanderLegal: true, typeLine: "Legendary Creature — Elf Druid", oracleText: "", manaCost: "{G}", layout: "normal" };

describe("canLeadADeck", () => {
  it("takes a commander-legal legendary creature", () => {
    expect(canLeadADeck(legend)).toBe(true);
  });
  it("refuses a card that is not commander-legal", () => {
    expect(canLeadADeck({ ...legend, commanderLegal: false })).toBe(false);
  });
  it("refuses a card that cannot lead a deck", () => {
    expect(canLeadADeck({ ...legend, typeLine: "Basic Land — Forest" })).toBe(false);
    expect(canLeadADeck({ ...legend, typeLine: "Legendary Land" })).toBe(false);
  });
  it("refuses a token", () => {
    expect(canLeadADeck({ ...legend, layout: "token" })).toBe(false);
  });
  it("takes a card whose text says it can be your commander", () => {
    expect(canLeadADeck({ ...legend, typeLine: "Planeswalker — Teferi", oracleText: "Teferi can be your commander." })).toBe(true);
  });
});

describe("faceCardsQuery (the signature card search)", () => {
  it("asks for nothing on a query too short to run", () => {
    expect(faceCardsQuery("a")).toBeNull();
  });

  it("counts each card's printings with art in a subquery qualified on both sides", () => {
    const q = faceCardsQuery("plains")!.toSQL();
    expect(q.sql).toContain(`fp.oracle_id = "cards".oracle_id and fp.art_crop_uri is not null`);
  });

  it("counts artworks, not printings: one per illustration id, and each printing with none", () => {
    const q = faceCardsQuery("plains")!.toSQL();
    expect(q.sql).toContain(`count(distinct fp.illustration_id) + count(*) filter (where fp.illustration_id is null)`);
  });

  it("offers game cards only, by the rule setCommander saves by", () => {
    const q = faceCardsQuery("plains")!.toSQL();
    expect(q.sql).toContain(`"cards"."layout" not in (`);
    expect(q.sql).toContain(`limit $`);
  });
});

describe("facePrintingsQuery (the printings screen)", () => {
  it("marks the reader's own holding and saved pick in subqueries qualified on both sides", () => {
    const q = facePrintingsQuery("00000000-0000-4000-8000-000000000001", VIEWER).toSQL();
    expect(q.sql).toContain(`ci.scryfall_id = "printings".scryfall_id`);
    expect(q.sql).toContain(`ci.set_code = "printings".set_code`);
    expect(q.sql).toContain(`sp.commander_printing_id = "printings".scryfall_id`);
    expect(q.params).toContain(VIEWER);
  });
});

describe("onePerIllustration", () => {
  const ART_A = "art-a";
  const ART_B = "art-b";
  const row = (id: string, over: Partial<FacePrintingRow> = {}): FacePrintingRow => ({
    scryfallId: id, setCode: "pip", setName: "Fallout", collectorNumber: "1", imageUri: `img/${id}`,
    artCropUri: `crop/${id}`, illustrationId: ART_A, releasedAt: "2024-03-08", owned: false, saved: false, ...over,
  });
  const ids = (rows: FacePrintingRow[]) => rows.map((r) => r.scryfallId);

  // The Wise Mothman on staging: six printings of three artworks, newest set first.
  const mothman = [
    row("sld-2455", { setCode: "sld", collectorNumber: "2455", illustrationId: "art-c", releasedAt: "2024-08-01" }),
    row("pip-4", { collectorNumber: "4" }),
    row("pip-343", { collectorNumber: "343", illustrationId: ART_B }),
    row("pip-532", { collectorNumber: "532" }),
    row("pip-871", { collectorNumber: "871", illustrationId: ART_B }),
    row("pip-1067", { collectorNumber: "1067" }),
  ];

  it("draws one tile per artwork: the earliest, then the lowest collector number, in the screen's order", () => {
    expect(ids(onePerIllustration(mothman))).toEqual(["sld-2455", "pip-4", "pip-343"]);
  });

  it("compares collector numbers as numbers, so 4 comes before 1067", () => {
    expect(ids(onePerIllustration([row("pip-1067", { collectorNumber: "1067" }), row("pip-4", { collectorNumber: "4" })])))
      .toEqual(["pip-4"]);
  });

  it("keeps the earliest released printing of an artwork over a lower collector number", () => {
    const rows = [row("reprint", { collectorNumber: "1", releasedAt: "2025-01-01" }), row("first", { collectorNumber: "90", releasedAt: "2020-01-01" })];
    expect(ids(onePerIllustration(rows))).toEqual(["first"]);
  });

  it("keeps the printing the reader owns", () => {
    const owned = mothman.map((r) => (r.scryfallId === "pip-532" ? { ...r, owned: true } : r));
    expect(ids(onePerIllustration(owned))).toEqual(["sld-2455", "pip-343", "pip-532"]);
  });

  it("keeps a saved pick this would otherwise hide, over one the reader owns", () => {
    const rows = mothman.map((r) =>
      r.scryfallId === "pip-1067" ? { ...r, saved: true } : r.scryfallId === "pip-532" ? { ...r, owned: true } : r);
    expect(ids(onePerIllustration(rows))).toEqual(["sld-2455", "pip-343", "pip-1067"]);
  });

  it("leaves every printing with no illustration id on its own", () => {
    const rows = [row("x", { illustrationId: null }), row("y", { illustrationId: null }), row("z")];
    expect(ids(onePerIllustration(rows))).toEqual(["x", "y", "z"]);
  });
});
