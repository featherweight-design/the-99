import { describe, expect, it, vi } from "vitest";

vi.mock("../../db", () => ({ db: {} }));
const { RULES_CARD_NAMES, byName } = await import("./cards");

describe("the cards Brackets and bans names", () => {
  it("lists each once, though a card can move in two posts", () => {
    expect(RULES_CARD_NAMES).toContain("Griselbrand");
    expect(RULES_CARD_NAMES).toContain("Farewell");
    expect(new Set(RULES_CARD_NAMES).size).toBe(RULES_CARD_NAMES.length);
  });

  it("keeps the same row when two share a name", () => {
    const a = { oracleId: "a", name: "Entomb", imageUri: null };
    const b = { oracleId: "b", name: "Entomb", imageUri: null };
    expect(byName([b, a])).toEqual({ Entomb: a });
    expect(byName([a, b])).toEqual({ Entomb: a });
  });
});
