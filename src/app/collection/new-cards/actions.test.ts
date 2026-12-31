import { beforeEach, describe, expect, it, vi } from "vitest";
import { maybeCopy } from "../../../lib/copy/maybe";

// Both actions are public endpoints: the switch and every argument are checked again here.
const state = vi.hoisted(() => ({ on: true, afters: [] as (() => unknown)[] }));
vi.mock("next/server", () => ({ after: (fn: () => unknown) => state.afters.push(fn) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("../../../lib/auth", () => ({ requireUserId: async () => "user_1" }));
vi.mock("../../../lib/flags/request", () => ({ requestFlags: async () => ({ NEW_CARDS_ENABLED: state.on ? "true" : "false" }) }));
vi.mock("../../../lib/new-cards/read", () => ({ loadNewCards: vi.fn(async () => ({ all: 0 })) }));
vi.mock("../../../lib/new-cards/placed", () => ({ loadPlaced: vi.fn(async () => ({ taken: [], parked: [] })) }));
vi.mock("../../../lib/sentry/survived", () => ({ reportSurvived: vi.fn() }));
vi.mock("../../../lib/decks/maybe", () => ({
  MAYBE_LIMIT: 3,
  parkFor: vi.fn(async () => ({ ok: true, changed: true })),
  parkManyFor: vi.fn(async () => ({ ok: true, changed: true })),
  unparkFor: vi.fn(async () => ({ ok: true, changed: true })),
  unparkManyFor: vi.fn(async () => ({ ok: true, changed: true })),
}));

const { moveNewCards, readNewCards, readPlaced } = await import("./actions");
const { loadNewCards } = await import("../../../lib/new-cards/read");
const { loadPlaced } = await import("../../../lib/new-cards/placed");
const { reportSurvived } = await import("../../../lib/sentry/survived");
const { parkFor, parkManyFor, unparkFor, unparkManyFor } = await import("../../../lib/decks/maybe");
const { revalidatePath } = await import("next/cache");

const DECK = "11111111-1111-4111-8111-111111111111";
const A = "22222222-2222-4222-8222-222222222222";
const B = "33333333-3333-4333-8333-333333333333";

beforeEach(() => { state.on = true; state.afters = []; vi.clearAllMocks(); });

describe("readNewCards", () => {
  it("reads a known range for the signed-in reader, and refuses any other, or the switch off", async () => {
    expect(await readNewCards("7")).toEqual({ all: 0 });
    expect(loadNewCards).toHaveBeenCalledWith("user_1", "7", expect.anything());
    expect(await readNewCards("8")).toBeNull();
    state.on = false;
    expect(await readNewCards("7")).toBeNull();
    expect(loadNewCards).toHaveBeenCalledTimes(1);
  });

  it("answers null and reports it when the read fails", async () => {
    vi.mocked(loadNewCards).mockRejectedValueOnce(new Error("down"));
    expect(await readNewCards("30")).toBeNull();
    expect(reportSurvived).toHaveBeenCalled();
  });
});

describe("readPlaced", () => {
  it("asks for the signed-in reader's cards, and says nothing for bad ids or the switch off", async () => {
    expect(await readPlaced([A])).toEqual({ taken: [], parked: [] });
    expect(loadPlaced).toHaveBeenCalledWith("user_1", [A]);
    expect(await readPlaced(["a"])).toBeNull();
    expect(await readPlaced([])).toBeNull();
    state.on = false;
    expect(await readPlaced([A])).toBeNull();
    expect(loadPlaced).toHaveBeenCalledTimes(1);
  });
});

describe("moveNewCards", () => {
  it("sends one card or many, and takes them back", async () => {
    await moveNewCards(DECK, [A], true);
    expect(parkFor).toHaveBeenCalledWith("user_1", DECK, A, "fits");
    await moveNewCards(DECK, [A, B], true);
    expect(parkManyFor).toHaveBeenCalledWith("user_1", DECK, [A, B], "fits");
    await moveNewCards(DECK, [A], false);
    expect(unparkFor).toHaveBeenCalledWith("user_1", DECK, A);
    await moveNewCards(DECK, [A, B], false);
    expect(unparkManyFor).toHaveBeenCalledWith("user_1", DECK, [A, B]);
  });

  it("refreshes the deck only after the reply", async () => {
    expect(await moveNewCards(DECK, [A], true)).toEqual({ ok: true });
    expect(revalidatePath).not.toHaveBeenCalled();
    state.afters.forEach((fn) => fn());
    expect(revalidatePath).toHaveBeenCalled();
  });

  it("refuses bad ids, an empty list, more than a Maybeboard holds, and the switch off", async () => {
    const no = { ok: false, message: maybeCopy.error.fallback };
    expect(await moveNewCards("deck", [A], true)).toEqual(no);
    expect(await moveNewCards(DECK, ["a"], true)).toEqual(no);
    expect(await moveNewCards(DECK, [], true)).toEqual(no);
    expect(await moveNewCards(DECK, [A, A, A, A], true)).toEqual({ ok: false, message: maybeCopy.error.full });
    state.on = false;
    expect(await moveNewCards(DECK, [A], true)).toEqual(no);
    expect(parkFor).not.toHaveBeenCalled();
  });
});
