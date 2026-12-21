// savePreferredStore (store preference PR 3a): refused for anything but a store the app quotes; Settings revalidates only after a write that changed the choice.
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ set: vi.fn(), revalidatePath: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: m.revalidatePath }));
vi.mock("../../lib/auth", () => ({ requireUserId: async () => "u1" }));
vi.mock("../../lib/stores/preference", async (orig) => ({
  ...(await orig<typeof import("../../lib/stores/preference")>()),
  setPreferredStore: m.set,
}));

import { savePreferredStore } from "./store-actions";

beforeEach(() => {
  vi.clearAllMocks();
  m.set.mockResolvedValue(true);
});

describe("savePreferredStore", () => {
  it("refuses anything but a store the app quotes", async () => {
    for (const v of ["ebay", "", null, 1, { store: "tcgplayer" }]) {
      expect(await savePreferredStore(v)).toEqual({ ok: false, reason: "invalid" });
    }
    expect(m.set).not.toHaveBeenCalled();
  });

  it("saves the reader's store and revalidates Settings only on a change", async () => {
    expect(await savePreferredStore("cardkingdom")).toEqual({ ok: true, changed: true });
    expect(m.set).toHaveBeenCalledWith("u1", "cardkingdom");
    expect(m.revalidatePath).toHaveBeenCalledWith("/settings");
    m.revalidatePath.mockClear();
    m.set.mockResolvedValue(false);
    expect(await savePreferredStore("cardkingdom")).toEqual({ ok: true, changed: false });
    expect(m.revalidatePath).not.toHaveBeenCalled();
  });
});
