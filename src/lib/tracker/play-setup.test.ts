import { PgDialect } from "drizzle-orm/pg-core";
import { describe, expect, it, vi } from "vitest";

const { execute, ownedDeckArt } = vi.hoisted(() => ({ execute: vi.fn(), ownedDeckArt: vi.fn() }));
vi.mock("../../db", () => ({ db: { execute } }));
vi.mock("../social/rule-zero-art", () => ({ ownedDeckArt }));

import { loadPlaySetup, playDecksQuery, playMarker, preselectStart, toPlaySetup } from "./play-setup";

const VIEWER = "user_viewer";

describe("playDecksQuery", () => {
  const q = new PgDialect().sqlToQuery(playDecksQuery(VIEWER));

  it("reads a deck's last game from that deck's own games, aliased and qualified", () => {
    expect(q.sql).toContain('(select max(g.played_at) from "deck_games" g where g.deck_id = d.id)');
  });

  it("reads only the viewer's own decks", () => {
    expect(q.sql).toContain("where d.user_id = $1");
    expect(q.params).toEqual([VIEWER]);
  });
});

describe("toPlaySetup", () => {
  const row = (deckId: string, lastPlayed: string | null, lastEdited: string) => ({
    deckId,
    name: deckId,
    commanderName: "Atraxa",
    commanderArt: null,
    partnerName: null,
    partnerArt: null,
    partnerType: null,
    lastPlayed,
    lastEdited,
  });

  it("starts on the most recently played deck, else the most recently edited", () => {
    expect(toPlaySetup([row("a", null, "2026-11-20"), row("b", "2026-11-01", "2026-10-01")]).start).toBe("b");
    expect(toPlaySetup([row("a", null, "2026-11-01"), row("b", null, "2026-11-20")]).start).toBe("b");
    expect(toPlaySetup([]).start).toBeNull();
  });

  it("marks a Background partner", () => {
    const [d] = toPlaySetup([{ ...row("a", null, "2026-11-01"), partnerName: "Raised by Giants", partnerType: "Legendary Enchantment — Background" }]).decks;
    expect(d.partner).toEqual({ name: "Raised by Giants", artCropUri: null, background: true });
  });

  // #3566: the seats drew `cards.art_crop_uri` for every deck, never the printing the deck shows.
  it("draws each deck's commander and partner in the printing that deck shows, over the oracle art", () => {
    const rows = [
      { ...row("a", null, "2026-11-01"), commanderArt: "oracle-a", partnerName: "Thrasios", partnerArt: "oracle-pa" },
      { ...row("b", null, "2026-11-02"), commanderArt: "oracle-b" },
    ];
    const art = new Map([["a", { commander: "picked-a", partner: "picked-pa" }]]);
    const [a, b] = toPlaySetup(rows, art).decks;
    expect(a.commander.artCropUri).toBe("picked-a");
    expect(a.partner?.artCropUri).toBe("picked-pa");
    expect(b.commander.artCropUri).toBe("oracle-b");
  });

  it("keeps the oracle art for a half its owner does not hold", () => {
    const rows = [{ ...row("a", null, "2026-11-01"), commanderArt: "oracle-a", partnerName: "Thrasios", partnerArt: "oracle-pa" }];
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
        partnerName: null, partnerArt: null, partnerType: null, lastPlayed: null, lastEdited: "2026-11-01",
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
        partnerName: null, partnerArt: null, partnerType: null, lastPlayed: null, lastEdited: "2026-11-01",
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
  const start = mine[0].deckId;

  it("takes the requested deck when it is one of the viewer's own", () => {
    expect(preselectStart(mine, start, mine[1].deckId)).toBe(mine[1].deckId);
  });

  it("ignores a deck that is not the viewer's, a malformed id, an array and nothing at all", () => {
    expect(preselectStart(mine, start, "33333333-3333-4333-8333-333333333333")).toBe(start);
    expect(preselectStart(mine, start, "not-a-uuid")).toBe(start);
    expect(preselectStart(mine, start, [mine[1].deckId])).toBe(start);
    expect(preselectStart(mine, start, undefined)).toBe(start);
  });

  it("keeps a null start when the viewer has no decks", () => {
    expect(preselectStart([], null, mine[1].deckId)).toBeNull();
  });
});
