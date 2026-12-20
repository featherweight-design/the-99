// `rebuildPinned` (Hugh, 2026-12-20: Kratos read as never analyzed after a PROFILE_VERSION bump): an
// older version's reading of an EDITED deck is rebuilt from the version it is pinned to and shown
// stale. The SQL itself is proven by `probe:profile-store` (10b2); this pins the decisions around it.
import { beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({ select: vi.fn(), update: vi.fn() }));
vi.mock("../../db", () => ({ db }));
vi.mock("./load", () => ({
  cachedDeckProfile: vi.fn(), loadDeckProfile: vi.fn(), readProfileHead: vi.fn(),
  loadDeckProfileFromHead: vi.fn(async () => ({ fingerprint: "rebuilt" })),
}));
vi.mock("../cache/catalog-generation", () => ({ catalogGeneration: vi.fn() }));
vi.mock("../decks/versions", () => ({ newestVersion: vi.fn(), versionCards: vi.fn() }));
vi.mock("../bracket/slot", () => ({ slotDeck: vi.fn(() => ({ permits: [4, 3] })) }));

const { rebuildPinned } = await import("./stored");
const { versionCards } = await import("../decks/versions");
const { loadDeckProfileFromHead } = await import("./load");
const { listFingerprint } = await import("./fingerprint");
const { PROFILE_VERSION } = await import("./version");

const env = {} as NodeJS.ProcessEnv;
const deps = { generation: vi.fn(), compute: vi.fn(), env };
const analyzedCards = [{ oracleId: "a", quantity: 1 }, { oracleId: "island", quantity: 30 }];
const analyzedList = listFingerprint({ commanderOracleId: "cmd", partnerOracleId: null, cards: analyzedCards });
// The draft the player edited to since: one card swapped.
const head = {
  deckId: "d", userId: "u", commanderOracleId: "cmd", partnerOracleId: null, declaredBracket: 3,
  cards: [{ oracleId: "b", quantity: 1 }, { oracleId: "island", quantity: 30 }],
};
const computedAt = new Date("2026-12-18T18:39:32Z");
const row = {
  profile: { old: true } as never, fingerprint: analyzedList, profileVersion: PROFILE_VERSION - 1, dirty: true,
  versionId: "v1", versionNumber: 4, computedAt, seenSeq: 0, rulesVersion: 2, analyzedOracleIds: [],
};

let setArgs: unknown;
function wire(version: { commanderOracleId: string; partnerOracleId: string | null } | null, written = 1) {
  db.select.mockReturnValue({ from: () => ({ where: async () => (version ? [version] : []) }) });
  db.update.mockReturnValue({
    set: (args: unknown) => {
      setArgs = args;
      return { where: () => ({ returning: async () => Array.from({ length: written }, () => ({ deckId: "d" })) }) };
    },
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  setArgs = undefined;
  vi.mocked(versionCards).mockResolvedValue(analyzedCards);
});

describe("rebuildPinned", () => {
  it("rebuilds the pinned list under this version and answers stale, keeping the date and pin", async () => {
    wire({ commanderOracleId: "cmd", partnerOracleId: null });
    const reading = await rebuildPinned("d", "u", head, row, deps);
    expect(reading).toEqual({
      profile: { fingerprint: "rebuilt" }, analyzedAt: computedAt, fresh: false, versionId: "v1", versionNumber: 4,
    });
    // Built from the VERSION's list, never the draft's.
    expect(vi.mocked(loadDeckProfileFromHead).mock.calls[0]?.[0].cards).toEqual(analyzedCards);
    // Only the document moves: no fingerprint, pin, date or dirty in the write.
    expect(setArgs).toEqual({ profile: { fingerprint: "rebuilt" }, permits: [3, 4], profileVersion: PROFILE_VERSION });
  });

  it("reads as nothing without a pin, or for a legacy row", async () => {
    wire({ commanderOracleId: "cmd", partnerOracleId: null });
    expect(await rebuildPinned("d", "u", head, { ...row, versionId: null }, deps)).toBeNull();
    expect(await rebuildPinned("d", "u", head, { ...row, profileVersion: 0 }, deps)).toBeNull();
    expect(loadDeckProfileFromHead).not.toHaveBeenCalled();
  });

  it("builds nothing when the pin does not hold the list the reading analyzed", async () => {
    wire({ commanderOracleId: "another-commander", partnerOracleId: null });
    expect(await rebuildPinned("d", "u", head, row, deps)).toBeNull();
    wire(null);
    expect(await rebuildPinned("d", "u", head, row, deps)).toBeNull();
    expect(loadDeckProfileFromHead).not.toHaveBeenCalled();
  });

  it("answers nothing when a press won the row while it built", async () => {
    wire({ commanderOracleId: "cmd", partnerOracleId: null }, 0);
    expect(await rebuildPinned("d", "u", head, row, deps)).toBeNull();
  });
});
