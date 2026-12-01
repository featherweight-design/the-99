import { PgDialect } from "drizzle-orm/pg-core";
import { describe, expect, it, vi } from "vitest";

const { execute, ownedDeckArt } = vi.hoisted(() => ({ execute: vi.fn(), ownedDeckArt: vi.fn() }));
vi.mock("../../db", () => ({ db: { execute } }));
vi.mock("../social/rule-zero-art", () => ({ ownedDeckArt }));

import { closeHref, loadPlaySetup, playDecksQuery, playMarker, preselectStart, toPlaySetup } from "./play-setup";

const VIEWER = "user_viewer";

describe("playDecksQuery", () => {
  const q = new PgDialect().sqlToQuery(playDecksQuery(VIEWER));

  it("reads only the viewer's own decks", () => {
    expect(q.sql).toContain("where d.user_id = $1");
    expect(q.params).toEqual([VIEWER]);
  });
});

describe("toPlaySetup", () => {
  const row = (deckId: string) => ({
    deckId,
    name: deckId,
    commanderName: "Atraxa",
    commanderArt: null,
    partnerName: null,
    partnerArt: null,
    partnerType: null,
  });

  it("names no start deck: /play's seat starts on a deck only when one was chosen (#3564)", () => {
    expect(Object.keys(toPlaySetup([row("a"), row("b")]))).toEqual(["decks"]);
  });

  it("marks a Background partner", () => {
    const [d] = toPlaySetup([{ ...row("a"), partnerName: "Raised by Giants", partnerType: "Legendary Enchantment — Background" }]).decks;
    expect(d.partner).toEqual({ name: "Raised by Giants", artCropUri: null, background: true });
  });

  // #3566: the seats drew `cards.art_crop_uri` for every deck, never the printing the deck shows.
  it("draws each deck's commander and partner in the printing that deck shows, over the oracle art", () => {
    const rows = [
      { ...row("a"), commanderArt: "oracle-a", partnerName: "Thrasios", partnerArt: "oracle-pa" },
      { ...row("b"), commanderArt: "oracle-b" },
    ];
    const art = new Map([["a", { commander: "picked-a", partner: "picked-pa" }]]);
    const [a, b] = toPlaySetup(rows, art).decks;
    expect(a.commander.artCropUri).toBe("picked-a");
    expect(a.partner?.artCropUri).toBe("picked-pa");
    expect(b.commander.artCropUri).toBe("oracle-b");
  });

  it("keeps the oracle art for a half its owner does not hold", () => {
    const rows = [{ ...row("a"), commanderArt: "oracle-a", partnerName: "Thrasios", partnerArt: "oracle-pa" }];
    const [a] = toPlaySetup(rows, new Map([["a", { commander: null, partner: "picked-pa" }]])).decks;
    expect(a.commander.artCropUri).toBe("oracle-a");
    expect(a.partner?.artCropUri).toBe("picked-pa");
  });
});

describe("loadPlaySetup", () => {
  // #3566: the read must resolve the viewer's decks through the shared deck-art rule, not stop at the oracle art.
  it("draws the viewer's decks in the printing each deck shows", async () => {
    execute.mockResolvedValueOnce({
      rows: [{
        deckId: "a", name: "a", commanderName: "Atraxa", commanderArt: "oracle-a",
        partnerName: null, partnerArt: null, partnerType: null,
      }],
    });
    ownedDeckArt.mockResolvedValueOnce(new Map([["a", { commander: "picked-a", partner: null }]]));
    const setup = await loadPlaySetup(VIEWER);
    expect(ownedDeckArt).toHaveBeenCalledWith(VIEWER, ["a"]);
    expect(setup.decks[0].commander.artCropUri).toBe("picked-a");
  });

  it("keeps the oracle art when the deck-art resolve fails", async () => {
    execute.mockResolvedValueOnce({
      rows: [{
        deckId: "a", name: "a", commanderName: "Atraxa", commanderArt: "oracle-a",
        partnerName: null, partnerArt: null, partnerType: null,
      }],
    });
    ownedDeckArt.mockRejectedValueOnce(new Error("resolve down"));
    const setup = await loadPlaySetup(VIEWER);
    expect(setup.decks[0].commander.artCropUri).toBe("oracle-a");
  });
});

describe("playMarker", () => {
  it("is stable per account and differs between accounts, naming neither", () => {
    expect(playMarker("user_a")).toBe(playMarker("user_a"));
    expect(playMarker("user_a")).not.toBe(playMarker("user_b"));
    expect(playMarker("user_a")).toMatch(/^[0-9a-f]{16}$/);
  });
});

describe("preselectStart", () => {
  const deck = (deckId: string) => ({ deckId, name: deckId, commander: { name: "Atraxa", artCropUri: null }, partner: null });
  const mine = [deck("11111111-1111-4111-8111-111111111111"), deck("22222222-2222-4222-8222-222222222222")];

  it("takes the requested deck when it is one of the viewer's own", () => {
    expect(preselectStart(mine, mine[1].deckId)).toBe(mine[1].deckId);
  });

  it("starts on no deck with nothing chosen, so Home's Start draws the signature card, not a deck's art (#3564)", () => {
    expect(preselectStart(mine, undefined)).toBeNull();
  });

  it("starts on no deck for a deck that is not the viewer's, a malformed id or an array", () => {
    expect(preselectStart(mine, "33333333-3333-4333-8333-333333333333")).toBeNull();
    expect(preselectStart(mine, "not-a-uuid")).toBeNull();
    expect(preselectStart(mine, [mine[1].deckId])).toBeNull();
    expect(preselectStart([], mine[1].deckId)).toBeNull();
  });
});

describe("closeHref", () => {
  it("returns a Track a game close to the deck it came from, and any other close to Home (#3565)", () => {
    expect(closeHref("11111111-1111-4111-8111-111111111111")).toBe("/decks/11111111-1111-4111-8111-111111111111?tab=games");
    expect(closeHref(null)).toBe("/");
  });
});
