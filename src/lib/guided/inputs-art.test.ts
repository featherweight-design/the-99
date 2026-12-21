import { beforeEach, describe, expect, it, vi } from "vitest";

// How it works draws the commander as the player owns it (Hugh, 2026-12-21): the Collection's printing over the catalog's crop.
const m = vi.hoisted(() => ({ rows: [] as { art: string | null; image: string | null }[], owned: vi.fn() }));

vi.mock("../../db", () => ({
  db: { select: () => ({ from: () => ({ where: () => ({ limit: async () => m.rows }) }) }) },
}));
vi.mock("../collection/owned-printings", () => ({ withOwnedCardArt: m.owned }));

import { loadCommanderArt } from "./inputs";

beforeEach(() => {
  m.owned.mockReset();
  m.rows = [{ art: "catalog-crop", image: "catalog-image" }];
});

describe("loadCommanderArt", () => {
  it("draws the printing the player owns", async () => {
    m.owned.mockImplementation(async (_user: string, list: { oracleId: string }[]) => list.map((c) => ({ ...c, artCropUri: "owned-crop" })));
    expect(await loadCommanderArt("u1", "cmdr")).toBe("owned-crop");
    expect(m.owned).toHaveBeenCalledWith("u1", [{ oracleId: "cmdr", imageUri: "catalog-image", artCropUri: "catalog-crop" }]);
  });

  it("keeps the catalog crop when the player owns no other printing", async () => {
    m.owned.mockImplementation(async (_user: string, list: unknown[]) => list);
    expect(await loadCommanderArt("u1", "cmdr")).toBe("catalog-crop");
  });

  it("is null for a commander the catalog does not hold", async () => {
    m.rows = [];
    expect(await loadCommanderArt("u1", "cmdr")).toBeNull();
    expect(m.owned).not.toHaveBeenCalled();
  });
});
