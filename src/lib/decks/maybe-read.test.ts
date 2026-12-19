import { beforeEach, describe, expect, it, vi } from "vitest";

// `loadMaybeCards` draws each card with the printing card details opens on (`chainArt`: the deck's pick, the owned
// printing, else the opening printing), not `cards.image_uri`, which is one arbitrary printing per card.
let meta: unknown[] = [];
vi.mock("../../db", () => ({
  db: { select: () => ({ from: () => ({ where: async () => meta }) }) },
}));
vi.mock("./maybe", () => ({
  readMaybe: vi.fn(async () => [{ oracleId: "sol" }, { oracleId: "tam" }]),
}));
vi.mock("./tuning-read", () => ({ readOwnedOracleIds: vi.fn(async () => new Set(["sol"])) }));
const chainArt = vi.fn();
vi.mock("../cards/chain-art", () => ({ chainArt: (...args: unknown[]) => chainArt(...args) }));

const { loadMaybeCards } = await import("./maybe-read");

const row = (oracleId: string, name: string) => ({
  oracleId, name, manaCost: null, typeLine: "Artifact", imageUri: `catalog-${oracleId}.jpg`,
  layout: "normal", commanderLegal: true, unreleased: false,
});

beforeEach(() => {
  meta = [row("sol", "Sol Ring"), row("tam", "Tam")];
  chainArt.mockReset();
});

describe("loadMaybeCards", () => {
  it("draws the owned printing for the deck, the catalog's where the chain has none", async () => {
    chainArt.mockResolvedValue(new Map([["sol", "owned-sol.jpg"]]));
    const cards = await loadMaybeCards("user", "deck", "manapool");
    expect(chainArt).toHaveBeenCalledWith("user", "deck", ["sol", "tam"], "manapool");
    expect(cards.map((c) => [c.oracleId, c.imageUri, c.owned])).toEqual([
      ["sol", "owned-sol.jpg", true],
      ["tam", "catalog-tam.jpg", false],
    ]);
  });

  it("keeps the catalog's picture when the chain answers nothing (its failed read)", async () => {
    chainArt.mockResolvedValue(new Map());
    const cards = await loadMaybeCards("user", "deck", "manapool");
    expect(chainArt).toHaveBeenCalledTimes(1);
    expect(cards.map((c) => c.imageUri)).toEqual(["catalog-sol.jpg", "catalog-tam.jpg"]);
  });
});
