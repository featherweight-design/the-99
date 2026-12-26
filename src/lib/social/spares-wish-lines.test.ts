// What a friend's spare says about the VIEWER's own wishlist line (spares by deck addendum): the source, date and decks
// ride the line only when the caller asks. `loadOwnSparesFor` runs the read as the friend, so by default none of it does.
import { PgDialect } from "drizzle-orm/pg-core";
import type { SQL } from "drizzle-orm";
import { describe, expect, it, vi } from "vitest";
import type { SpareWishes } from "./spares";

const CARD = "11111111-1111-4111-8111-111111111111";
const OTHER = "22222222-2222-4222-8222-222222222222";
const DECK = "33333333-3333-4333-8333-333333333333";

const { sent } = vi.hoisted(() => ({ sent: [] as unknown[] }));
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
      execute: async (q: unknown) => (sent.push(q), { rows: [{ oracle_id: CARD, source: "deck", added_at: "2026-12-01 10:00:00+00", deck_ids: [DECK] }] }),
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
const line = async (wishes?: SpareWishes) => {
  const list = await loadFriendSpareList("user_viewer", "pub_friend", true, wishes);
  return (id: string) => list!.lines.find((l) => l.oracleId === id)!;
};

describe("loadFriendSpareList's wishlist line", () => {
  it("carries the line's source, date and decks when asked, only on a card on the wishlist", async () => {
    const by = await line("lines");
    expect(by(CARD)).toMatchObject({ onWishlist: true, wish: { source: "deck", addedAt: "2026-12-01T10:00:00.000Z", deckIds: [DECK] } });
    expect(by(OTHER).onWishlist).toBe(false);
    expect(by(OTHER)).not.toHaveProperty("wish");
  });
  it("says only that the card is on the wishlist by default", async () => {
    const by = await line();
    expect(by(CARD).onWishlist).toBe(true);
    expect(by(CARD)).not.toHaveProperty("wish");
  });
  it("marks a list the friend will read only with what they may see of the wishlist", async () => {
    sent.length = 0;
    const by = await line("seen");
    expect(by(CARD).onWishlist).toBe(true);
    expect(by(OTHER).onWishlist).toBe(false);
    expect(by(CARD)).not.toHaveProperty("wish");
    expect(sent).toHaveLength(1);
    const { sql, params } = new PgDialect().sqlToQuery(sent[0] as SQL);
    // The Wishlist tab's own cut: a line stands only when a deck the friend can see put it there.
    expect(sql).toContain("having bool_or(");
    expect(sql).toContain("hidden_from_friends");
    expect(sql).toMatch(/fl\.user_id = \$\d+ and fl\.friend_user_id = \$\d+/);
    // Granted to the friend, reading the viewer's lines.
    expect(params.slice(0, 2)).toEqual(["user_friend", "user_viewer"]);
  });
});
