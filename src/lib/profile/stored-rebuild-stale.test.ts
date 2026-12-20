// `rebuildStale` and `analyzedListOf` (Hugh, 2026-12-20: Kratos read as never analyzed after a
// PROFILE_VERSION bump): an older version's reading of an EDITED deck is rebuilt from the list it
// analyzed, read off the document itself, and shown stale. The SQL itself is proven by
// `probe:profile-store` (step 9); this pins the decisions around it.
import { beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({ update: vi.fn(), transaction: vi.fn() }));
vi.mock("../../db", () => ({ db }));
vi.mock("./load", () => ({
  cachedDeckProfile: vi.fn(), loadDeckProfile: vi.fn(), readProfileHead: vi.fn(),
  loadDeckProfileFromHead: vi.fn(async () => ({ fingerprint: "rebuilt" })),
}));
vi.mock("../cache/catalog-generation", () => ({ catalogGeneration: vi.fn() }));
vi.mock("../bracket/slot", () => ({ slotDeck: vi.fn(() => ({ permits: [4, 3] })) }));

const { analyzedListOf, rebuildStale, readStoredReading } = await import("./stored");
const { loadDeckProfileFromHead } = await import("./load");
const { listFingerprint } = await import("./fingerprint");
const { PROFILE_VERSION } = await import("./version");

const deps = { generation: vi.fn(), compute: vi.fn(), env: {} as NodeJS.ProcessEnv };
// The analyzed body; the document also holds the commander, which the loader appended.
const body = [{ oracleId: "a", quantity: 1 }, { oracleId: "island", quantity: 30 }];
const analyzedList = listFingerprint({ commanderOracleId: "cmd", partnerOracleId: null, cards: body });
const doc = {
  commanderOracleIds: ["cmd"],
  cards: [...body, { oracleId: "cmd", quantity: 1 }].map((c) => ({ ...c, name: c.oracleId, typeLine: "", cmc: 0, layout: "normal" })),
} as never;
// The draft the player edited to since: one card swapped.
const head = {
  deckId: "d", userId: "u", commanderOracleId: "cmd", partnerOracleId: null, declaredBracket: 3,
  cards: [{ oracleId: "b", quantity: 1 }, { oracleId: "island", quantity: 30 }],
};
const computedAt = new Date("2026-12-18T18:39:32Z");
const row = {
  profile: doc, fingerprint: analyzedList, profileVersion: PROFILE_VERSION - 1, dirty: true,
  versionId: "v1", versionNumber: 4, computedAt, seenSeq: 0, rulesVersion: 2, analyzedOracleIds: [],
};

let setArgs: unknown;
function wire(written: number) {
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
});

describe("analyzedListOf", () => {
  it("reads the analyzed body off the document, commanders out", () => {
    expect(analyzedListOf("d", "u", row, 3)).toEqual({
      deckId: "d", userId: "u", commanderOracleId: "cmd", partnerOracleId: null, declaredBracket: 3, cards: body,
    });
  });

  it("takes the second commander as the partner", () => {
    const partnered = listFingerprint({ commanderOracleId: "cmd", partnerOracleId: "p", cards: body });
    const withPartner = {
      ...row, fingerprint: partnered,
      profile: { commanderOracleIds: ["cmd", "p"], cards: [...body, { oracleId: "cmd", quantity: 1 }, { oracleId: "p", quantity: 1 }] } as never,
    };
    expect(analyzedListOf("d", "u", withPartner, null)?.partnerOracleId).toBe("p");
  });

  it("is null when the list it reads is not the one the row fingerprinted, or for a legacy row", () => {
    expect(analyzedListOf("d", "u", { ...row, fingerprint: "another-list" }, 3)).toBeNull();
    expect(analyzedListOf("d", "u", { ...row, profileVersion: 0 }, 3)).toBeNull();
    expect(analyzedListOf("d", "u", { ...row, profile: {} as never }, 3)).toBeNull();
  });
});

describe("rebuildStale", () => {
  it("rebuilds the analyzed list under this version and answers stale, keeping the date and pin", async () => {
    wire(1);
    const reading = await rebuildStale("d", "u", head, row, deps);
    expect(reading).toEqual({
      profile: { fingerprint: "rebuilt" }, analyzedAt: computedAt, fresh: false, versionId: "v1", versionNumber: 4,
    });
    // Built from the ANALYZED list, never the draft's.
    expect(vi.mocked(loadDeckProfileFromHead).mock.calls[0]?.[0].cards).toEqual(body);
    // Only the document moves: no fingerprint, pin, date or dirty in the write.
    expect(setArgs).toEqual({ profile: { fingerprint: "rebuilt" }, permits: [3, 4], profileVersion: PROFILE_VERSION });
  });

  it("builds nothing for a document that cannot say its list", async () => {
    wire(1);
    expect(await rebuildStale("d", "u", head, { ...row, fingerprint: "another-list" }, deps)).toBeNull();
    expect(loadDeckProfileFromHead).not.toHaveBeenCalled();
  });

  it("answers with what the store holds when another write took the row first", async () => {
    wire(0);
    const current = { head: null, row: null, editedAt: null };
    db.transaction.mockResolvedValue(current);
    expect(await rebuildStale("d", "u", head, row, deps)).toBeNull();
    expect(db.transaction).toHaveBeenCalledTimes(1);
  });
});

describe("readStoredReading over an older version", () => {
  // THE KRATOS CASE: an older version's reading of an edited deck. It used to read as nothing.
  it("answers the edited deck's reading stale rather than nothing", async () => {
    wire(1);
    db.transaction.mockResolvedValue({ head, row, editedAt: null });
    const reading = await readStoredReading("d", "u", deps);
    expect(reading && { fresh: reading.fresh, analyzedAt: reading.analyzedAt }).toEqual({ fresh: false, analyzedAt: computedAt });
    expect(deps.compute).not.toHaveBeenCalled();
  });

  it("still reads a row a newer deployment wrote as nothing", async () => {
    db.transaction.mockResolvedValue({ head, row: { ...row, profileVersion: PROFILE_VERSION + 1 }, editedAt: null });
    expect(await readStoredReading("d", "u", deps)).toBeNull();
    expect(loadDeckProfileFromHead).not.toHaveBeenCalled();
  });
});
