// What a friend's spare says about the VIEWER's own wishlist line (spares by deck addendum): the source, date and decks
// ride the line only when the caller asks. `loadOwnSparesFor` runs the read as the friend, so by default none of it does.
import { describe, expect, it, vi } from "vitest";

const CARD = "11111111-1111-4111-8111-111111111111";
const OTHER = "22222222-2222-4222-8222-222222222222";
const DECK = "33333333-3333-4333-8333-333333333333";

vi.mock("../../db", () => {
  const rows = (v: unknown) => (): unknown => new Proxy(() => {}, {
    get: (_t, prop) => (prop === "then" ? (resolve: (x: unknown) => void) => resolve(v) : () => rows(v)()),
  });
  const card = (oracleId: string, name: string) => ({
    oracleId, name, imageUri: null, typeLine: "Creature", colorIdentity: [], layout: "normal", commanderLegal: true, unreleased: false,
  });
  const grant = {
    userId: "user_friend", publicId: "pub_friend", displayName: "Fran",
    commanderOracleId: null, commanderName: null, commanderArt: null, direct: true, pods: [],
  };
  const tx = {
    select: rows([grant]),
    selectDistinct: rows([{ oracleId: CARD }, { oracleId: OTHER }]),
    execute: async () => ({ rows: [] }),
  };
  return {
    db: {
      select: rows([card(CARD, "Wanted Card"), card(OTHER, "Other Card")]),
      // The viewer's wishlist lines, as `ownerLinesQuery` answers them.
      execute: async () => ({ rows: [{ oracle_id: CARD, source: "deck", added_at: "2026-12-01 10:00:00+00", deck_ids: [DECK] }] }),
      transaction: async (fn: (t: unknown) => unknown) => fn(tx),
    },
  };
});
vi.mock("./access", () => ({ resolveFriend: async () => "user_friend" }));
vi.mock("./spare-settings", () => ({ spareSettingsIn: async () => ({ min: 1, kept: new Set() }) }));
vi.mock("../decks/availability-query", () => ({
  loadAvailability: async (_userId: string, opts?: { oracleIds?: string[] }) =>
    new Map((opts?.oracleIds ?? []).map((id) => [id, { owned: 2, hard: 0, soft: 0 }])),
}));

const { loadFriendSpareList } = await import("./spares");
const line = async (wishLines?: boolean) => {
  const list = await loadFriendSpareList("user_viewer", "pub_friend", true, wishLines);
  return (id: string) => list!.lines.find((l) => l.oracleId === id)!;
};

describe("loadFriendSpareList's wishlist line", () => {
  it("carries the line's source, date and decks when asked, only on a card on the wishlist", async () => {
    const by = await line(true);
    expect(by(CARD)).toMatchObject({ onWishlist: true, wish: { source: "deck", addedAt: "2026-12-01T10:00:00.000Z", deckIds: [DECK] } });
    expect(by(OTHER).onWishlist).toBe(false);
    expect(by(OTHER)).not.toHaveProperty("wish");
  });
  it("says only that the card is on the wishlist by default", async () => {
    const by = await line();
    expect(by(CARD).onWishlist).toBe(true);
    expect(by(CARD)).not.toHaveProperty("wish");
  });
});
