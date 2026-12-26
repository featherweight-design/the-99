import { beforeEach, describe, expect, it, vi } from "vitest";

const lib = vi.hoisted(() => ({ parkManyFor: vi.fn(), unparkManyFor: vi.fn() }));
vi.mock("../../lib/auth", () => ({ requireUserId: async () => "u1" }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("../../lib/decks/maybe", () => ({
  parkManyFor: (...a: unknown[]) => lib.parkManyFor(...a), unparkManyFor: (...a: unknown[]) => lib.unparkManyFor(...a), isMaybeSource: (s: unknown) => s === "suggested",
  parkFor: vi.fn(), parseMaybeUndo: vi.fn(), promoteFor: vi.fn(), sendOutFor: vi.fn(), undoFor: vi.fn(), unparkFor: vi.fn(),
}));

import { parkCards, unparkCards } from "./maybe-actions";

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const DECK = id(1);

beforeEach(() => {
  lib.parkManyFor.mockReset().mockResolvedValue({ ok: true, changed: true, undo: null, deckChanged: false, sent: [id(2)] });
  lib.unparkManyFor.mockReset().mockResolvedValue({ ok: true, changed: true, undo: null, deckChanged: false });
});

describe("several cards on or off the Maybeboard", () => {
  it("moves them for the reader, and says which it sent", async () => {
    expect(await parkCards(DECK, [id(2), id(3)], "suggested")).toMatchObject({ ok: true, sent: [id(2)] });
    expect(lib.parkManyFor).toHaveBeenCalledWith("u1", DECK, [id(2), id(3)], "suggested");
    expect(await unparkCards(DECK, [id(2)])).toMatchObject({ ok: true });
    expect(lib.unparkManyFor).toHaveBeenCalledWith("u1", DECK, [id(2)]);
  });

  it.each([
    ["a deck that is not an id", "nope", [id(2)]],
    ["a card that is not an id", DECK, [id(2), "nope"]],
    ["no cards", DECK, []],
    ["more than a strategy could name", DECK, Array.from({ length: 41 }, (_, n) => id(n))],
    ["something that is not a list", DECK, "nope" as unknown as string[]],
  ])("refuses %s before it reads anything", async (_, deck, ids) => {
    expect(await parkCards(deck, ids, "suggested")).toMatchObject({ ok: false });
    expect(await unparkCards(deck, ids)).toMatchObject({ ok: false });
    expect(lib.parkManyFor).not.toHaveBeenCalled();
    expect(lib.unparkManyFor).not.toHaveBeenCalled();
  });

  it("refuses a source it does not know", async () => {
    expect(await parkCards(DECK, [id(2)], "elsewhere")).toMatchObject({ ok: false });
    expect(lib.parkManyFor).not.toHaveBeenCalled();
  });
});
