import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ on: true, save: vi.fn(), remove: vi.fn() }));
vi.mock("../../../lib/auth", () => ({ requireUserId: async () => "u1" }));
vi.mock("../../../lib/flags/request", () => ({ requestFlags: async () => ({ PRECON_PRICES_ENABLED: h.on ? "true" : "false" }) }));
vi.mock("../../../lib/stores/preference", () => ({ readerStore: async () => "tcgplayer" }));
vi.mock("../../../lib/precons/price-alerts", async (original) => ({
  parseAlertInput: (await original<typeof import("../../../lib/precons/price-alerts")>()).parseAlertInput, savePreconAlert: h.save, removePreconAlert: h.remove,
}));

const { savePreconAlertAction } = await import("./price-actions");
const input = { key: "MSC:doomprevails", edition: "regular", deck: "Doom Prevails", cents: 7000 };
beforeEach(() => { h.on = true; h.save.mockReset().mockResolvedValue({ ok: true }); h.remove.mockReset(); });

describe("savePreconAlertAction", () => {
  it("saves for the signed-in reader, against their own store", async () => {
    expect(await savePreconAlertAction(input)).toEqual({ ok: true });
    expect(h.save).toHaveBeenCalledWith("u1", "tcgplayer", input);
  });
  it("saves nothing with the switch off, but still removes", async () => {
    h.on = false;
    expect(await savePreconAlertAction(input)).toEqual({ ok: false, reason: "off" });
    expect(h.save).not.toHaveBeenCalled();
    expect(await savePreconAlertAction({ ...input, cents: null })).toEqual({ ok: true });
    expect(h.remove).toHaveBeenCalledWith("u1", "MSC:doomprevails", "regular");
  });
  it("refuses what is not an alert", async () => {
    expect(await savePreconAlertAction({ ...input, deck: "Another" })).toEqual({ ok: false, reason: "invalid" });
  });
});
