import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ load: vi.fn(), rows: [] as unknown[] }));
vi.mock("../../../lib/auth", () => ({ requireUserId: async () => "user_1" }));
vi.mock("../../../lib/decks/partner-choices", () => ({ loadPartnerChoices: m.load }));
vi.mock("../../../db", () => ({ db: { select: () => ({ from: () => ({ where: async () => m.rows }) }) } }));
const { partnerChoicesAction } = await import("./partner-actions");

const ID = "0000aaaa-0000-4000-8000-00000000000c";
const tymna = { oracleId: ID, name: "Tymna the Weaver", typeLine: "Legendary Creature — Human Cleric", oracleText: "Partner", manaCost: "{1}{W}{B}", layout: "normal", commanderLegal: true };

describe("partnerChoicesAction", () => {
  beforeEach(() => { m.load.mockReset().mockResolvedValue(null); m.rows = [tymna]; });

  it("reads the list for the signed-in reader's own collection", async () => {
    await partnerChoicesAction(ID);
    expect(m.load).toHaveBeenCalledWith("user_1", tymna);
  });

  it("refuses an id of the wrong shape, an unknown card, and one that cannot lead", async () => {
    await expect(partnerChoicesAction("nope")).rejects.toThrow("commander not found");
    m.rows = [];
    await expect(partnerChoicesAction(ID)).rejects.toThrow("commander not found");
    m.rows = [{ ...tymna, commanderLegal: false }];
    await expect(partnerChoicesAction(ID)).rejects.toThrow("commander not found");
    expect(m.load).not.toHaveBeenCalled();
  });
});
