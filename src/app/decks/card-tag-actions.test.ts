import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/server", () => ({ after: (fn: () => void) => fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("../../lib/auth", () => ({ requireUserId: async () => "user_1" }));
const lib = vi.hoisted(() => ({
  setCardTagFor: vi.fn(), renameDeckTagFor: vi.fn(), deleteDeckTagFor: vi.fn(), restoreDeckTagFor: vi.fn(),
}));
vi.mock("../../lib/decks/card-tags", () => lib);

import { revalidatePath } from "next/cache";
import { deleteDeckTag, restoreDeckTag, setCardTag } from "./card-tag-actions";
import { deckCardTagsCopy } from "../../lib/copy/deck-card-tags";

const DECK = "11111111-1111-4111-8111-111111111111";
const CARD = "22222222-2222-4222-8222-222222222222";

beforeEach(() => { for (const f of Object.values(lib)) f.mockReset(); vi.mocked(revalidatePath).mockReset(); });

describe("card tag actions", () => {
  it("refuse malformed wire input in words before the lib runs", async () => {
    expect(await setCardTag("nope", CARD, "Ramp", true)).toEqual({ ok: false, message: deckCardTagsCopy.refused });
    expect(await setCardTag(DECK, CARD, "Ramp", "yes" as unknown as boolean)).toEqual({ ok: false, message: deckCardTagsCopy.refused });
    expect(await restoreDeckTag(DECK, "Ramp", ["nope"])).toEqual({ ok: false, message: deckCardTagsCopy.undoRefused("Ramp") });
    expect(await restoreDeckTag(DECK, "Ramp", [CARD], ["nope"])).toEqual({ ok: false, message: deckCardTagsCopy.undoRefused("Ramp") });
    expect(lib.setCardTagFor).not.toHaveBeenCalled();
    expect(lib.restoreDeckTagFor).not.toHaveBeenCalled();
  });

  it("answer with the stored spelling and revalidate only on success", async () => {
    lib.setCardTagFor.mockResolvedValueOnce({ ok: true, tag: "Stax" });
    expect(await setCardTag(DECK, CARD, "stax", true)).toEqual({ ok: true, tag: "Stax" });
    expect(revalidatePath).toHaveBeenCalled();
    vi.mocked(revalidatePath).mockReset();
    lib.setCardTagFor.mockResolvedValueOnce({ ok: false, reason: "gone" });
    expect(await setCardTag(DECK, CARD, "stax", true)).toEqual({ ok: false, message: deckCardTagsCopy.refused });
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("name the tag in a refused delete", async () => {
    lib.deleteDeckTagFor.mockResolvedValueOnce({ ok: false, reason: "gone" });
    expect(await deleteDeckTag(DECK, "Ramp")).toEqual({ ok: false, message: deckCardTagsCopy.deleteRefused("Ramp") });
  });
});
