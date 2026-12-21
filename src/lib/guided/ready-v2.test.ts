import { describe, expect, it } from "vitest";
import { DRAFT_ROLES } from "./v2/prompt";
import { KEY_CARD_COUNT, keyCards, READY_ROLE_ORDER, roleTiles, winCards, type ReadyCard } from "./ready-v2";

describe("ready-v2", () => {
  it("keeps the tile order equal to the draft's roles", () => {
    expect([...READY_ROLE_ORDER]).toEqual([...DRAFT_ROLES]);
  });

  it("draws Lands first, then roles in draft order, leaving out empty roles and win conditions and drawing an unknown one last", () => {
    const card = { oracleId: "x", name: "x", imageUri: null, reason: null, kept: false, buy: false, price: null };
    const tiles = roleTiles([
      { role: "theme", cards: [card, card] },
      { role: "ramp", cards: [card] },
      { role: "wipe", cards: [] },
      { role: "wincon", cards: [card] },
      { role: "mystery", cards: [card] },
    ], 29);
    expect(tiles).toEqual([{ role: "lands", n: 29 }, { role: "ramp", n: 1 }, { role: "theme", n: 2 }, { role: "mystery", n: 1 }]);
  });

  describe("keyCards", () => {
    const card = (id: string, more: Partial<ReadyCard> = {}): ReadyCard => ({ oracleId: id, name: id, imageUri: `${id}.jpg`, reason: "Why.", kept: false, buy: false, price: null, ...more });
    const ids = (roles: Parameters<typeof keyCards>[0], shown: string[] = []) => keyCards(roles, new Set(shown)).map((k) => k.card.oracleId);

    it("takes one card per role before a second from any, and stops at the count", () => {
      const roles = [
        { role: "ramp", cards: [card("r1")] },
        { role: "wincon", cards: [card("w1")] },
        { role: "payoff", cards: [card("p1"), card("p2"), card("p3"), card("p4")] },
        { role: "engine", cards: [card("e1"), card("e2"), card("e3")] },
      ];
      expect(ids(roles)).toEqual(["p1", "e1", "p2", "e2", "p3", "e3"]);
      expect(ids(roles)).toHaveLength(KEY_CARD_COUNT);
    });

    it("passes over kept cards, cards the game plan shows, and cards with no reason or image", () => {
      const cards = [card("kept", { kept: true }), card("shown"), card("mute", { reason: null }), card("bare", { imageUri: null }), card("ok")];
      expect(ids([{ role: "payoff", cards }], ["shown"])).toEqual(["ok"]);
    });

    it("reads win conditions from the role, then the named cards of other roles, those with a sentence first", () => {
      const roles = [
        { role: "engine", cards: [card("e1"), card("named")] },
        { role: "wincon", cards: [card("mute", { reason: null }), card("w1")] },
      ];
      expect(winCards(roles, ["named", "w1"]).map((c) => c.name)).toEqual(["w1", "named", "mute"]);
    });
  });
});
