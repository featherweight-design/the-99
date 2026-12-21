import { describe, expect, it } from "vitest";
import { DRAFT_ROLES } from "./v2/prompt";
import { READY_ROLE_ORDER, roleTiles } from "./ready-v2";

describe("ready-v2", () => {
  it("keeps the tile order equal to the draft's roles", () => {
    expect([...READY_ROLE_ORDER]).toEqual([...DRAFT_ROLES]);
  });

  it("draws Lands first, then roles in draft order, leaving out empty roles and drawing an unknown one last", () => {
    const card = { oracleId: "x", name: "x", imageUri: null, reason: null, kept: false, buy: false, price: null };
    const tiles = roleTiles([
      { role: "theme", cards: [card, card] },
      { role: "ramp", cards: [card] },
      { role: "wipe", cards: [] },
      { role: "mystery", cards: [card] },
    ], 29);
    expect(tiles).toEqual([{ role: "lands", n: 29 }, { role: "ramp", n: 1 }, { role: "theme", n: 2 }, { role: "mystery", n: 1 }]);
  });
});
