// The stranger's read of a public deck: the token is the grant, the owner's switch decides, a link ended mid-read reads
// as nothing, and the card cut carries nothing of the owner's.
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ support: vi.fn(), tokenRow: vi.fn(), still: vi.fn(), art: vi.fn(), resolveFlags: vi.fn(), getDeckDetail: vi.fn() }));
vi.mock("../../db", async (orig) => {
  const real = await orig<typeof import("../../db")>();
  return {
    db: {
      ...real.db,
      select: (shape: Record<string, unknown>) => {
        if ("userId" in shape) return { from: () => ({ where: () => m.tokenRow() }) };
        if ("artCropUri" in shape) return { from: () => ({ where: () => m.art() }) };
        if ("commanderOracleId" in shape) return { from: () => ({ where: () => m.support() }) };
        return { from: () => ({ where: () => m.still() }) };
      },
    },
  };
});
vi.mock("../flags/snapshot", () => ({ resolveFlags: m.resolveFlags }));
vi.mock("../decks/read", () => ({ getDeckDetail: m.getDeckDetail }));

import type { DeckDetailCard } from "../decks/grouping";
import { loadPublicDeck, publicCard } from "./public-deck";

const T = "Ab3_-Zz09xYq";
const CMD = "33333333-3333-4333-8333-333333333333";
const RING = "22222222-2222-4222-8222-222222222222";

beforeEach(() => {
  m.tokenRow.mockReset().mockResolvedValue([{ id: "deck-id", userId: "user_owner" }]);
  m.still.mockReset().mockResolvedValue([{ id: "deck-id" }]);
  m.support.mockReset().mockResolvedValue([{ commanderOracleId: CMD }]);
  m.art.mockReset().mockResolvedValue([
    { oracleId: CMD, imageUri: "https://cards.scryfall.io/cmd.jpg", artCropUri: "https://cards.scryfall.io/cmd-crop.jpg" },
    { oracleId: RING, imageUri: "https://cards.scryfall.io/ring.jpg", artCropUri: null },
  ]);
  m.resolveFlags.mockReset().mockResolvedValue({ PUBLIC_DECK_LINKS_ENABLED: "true" });
  m.getDeckDetail.mockReset().mockResolvedValue({
    id: "deck-id", name: "Prime Time", built: 1, partner: null,
    commander: { oracleId: CMD, name: "Zimone", typeLine: "Legendary Creature", cmc: 4, manaCost: "{2}{G}{U}", imageUri: "https://owner/printing.jpg", colorIdentity: ["G", "U"], artCropUri: "https://owner/crop.jpg", layout: "normal", foil: "foil" },
    cards: [{ oracleId: RING, name: "Sol Ring", typeLine: "Artifact", cardTypeGroup: "Artifacts", role: "ramp", cmc: 1, quantity: 1, manaCost: "{1}", imageUri: "https://owner/ring.jpg", layout: "normal", commander: false, owned: true, priceCents: 199 }],
  });
});

describe("loadPublicDeck", () => {
  it("answers null to a value that is not a token, before any read", async () => {
    for (const bad of [null, "", "../../etc", "abcdefghijk", 42]) expect(await loadPublicDeck(bad)).toBeNull();
    expect(m.tokenRow).not.toHaveBeenCalled();
  });

  it("reads the deck as its owner with no availability, and returns the deck's own printings and no owner fields", async () => {
    const deck = await loadPublicDeck(T);
    expect(m.getDeckDetail).toHaveBeenCalledWith("deck-id", "user_owner", expect.any(Promise));
    expect(deck).toMatchObject({ name: "Prime Time", colorIdentity: ["U", "G"], artCropUri: "https://owner/crop.jpg", bodySize: 99, commanderPage: true });
    // The deck as built (Hugh, 2026-12-18): the commander's printing and film, each card's printing.
    expect(deck!.commanders[0]).toMatchObject({ imageUri: "https://owner/printing.jpg", foil: "foil" });
    expect(deck!.cards[0].imageUri).toBe("https://owner/ring.jpg");
    expect(JSON.stringify(deck)).not.toMatch(/user_owner|deck-id|priceCents|owned/);
  });

  it("falls back to the catalog's art for a card the deck draws none for", async () => {
    const detail = await m.getDeckDetail();
    m.getDeckDetail.mockResolvedValueOnce({
      ...detail,
      commander: { ...detail.commander, imageUri: null, artCropUri: null, foil: "foil" },
      cards: detail.cards.map((c: object) => ({ ...c, imageUri: null })),
    });
    const deck = await loadPublicDeck(T);
    expect(deck!.artCropUri).toBe("https://cards.scryfall.io/cmd-crop.jpg");
    expect(deck!.commanders[0].imageUri).toBe("https://cards.scryfall.io/cmd.jpg");
    // No film over art the deck did not draw.
    expect(deck!.commanders[0]).not.toHaveProperty("foil");
    expect(deck!.cards[0].imageUri).toBe("https://cards.scryfall.io/ring.jpg");
  });

  it("says when the commander has no public page, so the page draws no link to one", async () => {
    m.support.mockResolvedValue([]);
    expect((await loadPublicDeck(T))!.commanderPage).toBe(false);
  });

  it("is null for a token no deck holds", async () => {
    m.tokenRow.mockResolvedValue([]);
    expect(await loadPublicDeck(T)).toBeNull();
    expect(m.getDeckDetail).not.toHaveBeenCalled();
  });

  it("is null when the owner's switch is off", async () => {
    m.resolveFlags.mockResolvedValue({});
    expect(await loadPublicDeck(T)).toBeNull();
    expect(m.resolveFlags).toHaveBeenCalledWith("user_owner");
    expect(m.getDeckDetail).not.toHaveBeenCalled();
  });

  it("is null when the link ended while the deck was read", async () => {
    m.still.mockResolvedValue([]);
    expect(await loadPublicDeck(T)).toBeNull();
  });
});

describe("publicCard", () => {
  it("is spelled out field by field: the deck's printing and film, and no price, plan, part-foil count or ownership", () => {
    const card = {
      oracleId: RING, name: "Sol Ring", typeLine: "Artifact", cardTypeGroup: "Artifacts",
      role: "ramp", cmc: 1, quantity: 1, manaCost: "{1}", imageUri: "https://cards.scryfall.io/owners-printing.jpg", printedName: null, printedSetCode: "c21",
      printedCollectorNumber: "263", printedFoil: null, foil: "foil", layout: "normal", catalogLayout: "normal", commander: false,
      foilCopies: 2, owned: true, auto: true, priceCents: 199, locked: true, proxy: true,
    } as unknown as DeckDetailCard;
    const art = new Map([[RING, { imageUri: "https://cards.scryfall.io/catalog.jpg", artCropUri: null }]]);
    const cut = publicCard(card, art);
    expect(Object.keys(cut).sort()).toEqual([
      "cardTypeGroup", "cmc", "commander", "foil", "imageUri", "layout", "manaCost", "name", "oracleId", "printing", "quantity", "role", "slug", "typeLine",
    ].sort());
    expect(cut.slug).toBe("sol-ring-222222222222");
    expect(cut).toMatchObject({ imageUri: "https://cards.scryfall.io/owners-printing.jpg", foil: "foil", printing: "C21 · 263" });
  });
});

describe("publicCard: not legal in Commander (banned mark handoff, C2)", () => {
  it("carries the catalog's flag, which says nothing about the owner", () => {
    const card = { oracleId: RING, name: "Mana Crypt", typeLine: "Artifact", quantity: 1, notLegal: true } as unknown as DeckDetailCard;
    expect(publicCard(card, new Map()).notLegal).toBe(true);
    expect("notLegal" in publicCard({ ...card, notLegal: undefined } as unknown as DeckDetailCard, new Map())).toBe(false);
  });
});
