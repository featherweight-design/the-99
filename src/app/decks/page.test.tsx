// /decks hands its zero state Help me choose's switch as this reader resolves it (discovery R3 E1): the boundary
// between the page and DecksZeroActions. Every loader is stubbed; what is asserted is the element the page returns.
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactElement } from "react";
import type { HistoryAggregates } from "../../lib/games/history";

const stub = vi.hoisted(() => ({ env: {} as Record<string, string> }));

vi.mock("../../lib/auth", () => ({ requireUserId: async () => "user_1" }));
vi.mock("../../lib/flags/request", () => ({ requestFlags: async () => stub.env as NodeJS.ProcessEnv }));
vi.mock("../../lib/cache/page-cache", () => ({
  cachePageForUser: async (_u: string, _p: string, k: string[], load: (env: NodeJS.ProcessEnv) => Promise<{ value: unknown }>, env: NodeJS.ProcessEnv) =>
    (keys.seen.push(k), (await load(env)).value),
}));
vi.mock("../../lib/decks/read", () => ({ listDecksWithStats: async () => [] }));
vi.mock("../../lib/decks/folders", () => ({ listFolders: async () => [] }));
vi.mock("../../lib/wishlist/sync-pref", () => ({ readWishlistSync: async () => false }));
const rollup = vi.hoisted(() => ({ load: vi.fn(async (..._a: unknown[]): Promise<unknown> => ({})) }));
vi.mock("../../lib/decks/shopping-rollup", () => ({ loadShoppingRollup: rollup.load }));
const keys = vi.hoisted(() => ({ seen: [] as string[][] }));
const reader = vi.hoisted(() => ({ store: vi.fn(async (..._a: unknown[]): Promise<string> => "manapool") }));
vi.mock("../../lib/stores/preference", () => ({ readerStoreForPage: reader.store }));
vi.mock("../../lib/recs/ranked-list", () => ({ getRankedList: async () => null }));
vi.mock("../../lib/home/summary", () => ({ getCollectionStats: async () => ({ totalCards: 0, uniqueCards: 0 }) }));
vi.mock("../../lib/precons/summary", () => ({ readPreconSummary: async () => null }));
const guided = vi.hoisted(() => ({ tried: vi.fn(async () => false) }));
vi.mock("../../lib/guided/tried", () => ({ guidedTried: guided.tried }));
const lineup = vi.hoisted(() => ({ read: vi.fn(async (): Promise<unknown> => null) }));
vi.mock("../../lib/lineup/cached", () => ({ readLineupCached: lineup.read }));
const history = vi.hoisted(() => ({ load: vi.fn(async (..._a: unknown[]): Promise<unknown> => null) }));
vi.mock("../../lib/games/history", () => ({ loadGameHistory: history.load }));
const jar = vi.hoisted(() => ({ sort: undefined as string | undefined }));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: (name: string) => (name === "decks_sort" && jar.sort !== undefined ? { name, value: jar.sort } : undefined) }),
}));
vi.mock("../../lib/zone/server", () => ({ resolveZone: async () => "America/Denver" }));

const { default: DecksPage } = await import("./page");
const { DecksView } = await import("../../components/decks/decks-view");

// The page draws the landing's mount beside the view (discovery R2·3): the view is the fragment's last child.
const visit = async (searchParams: Record<string, string> = {}) => {
  const children = ((await DecksPage({ searchParams: Promise.resolve(searchParams) })) as ReactElement<{ children: ReactElement[] }>).props.children;
  // The view sits inside the page's ZoneProvider (the fragment's last child), then its StoreProvider.
  const provider = children[children.length - 1] as ReactElement<{ children: ReactElement }>;
  return (provider.props.children as ReactElement<{ children: ReactElement }>).props.children as ReactElement<{ storedSort?: string | null; lineup?: { data: unknown; view: string } | null; games?: { data: { games: unknown[]; next: string | null; aggregates: Record<string, unknown>; filter?: unknown } | null; failed: boolean } | null }>;
};

beforeEach(() => {
  stub.env = {};
  jar.sort = undefined;
  lineup.read.mockClear();
  rollup.load.mockClear();
  reader.store.mockReset();
  reader.store.mockResolvedValue("manapool");
  keys.seen.length = 0;
  history.load.mockReset();
});

describe("/decks' commander address", () => {
  it("carries the strategy to New deck beside the commander, and the address as it was without one", async () => {
    const lands = (sp: Record<string, string>) => visit(sp).then(() => null, (e: { digest?: string }) => e.digest);
    expect(await lands({ commander: "c1", strategy: "boss-1" })).toContain("/decks/new?commander=c1&strategy=boss-1;");
    expect(await lands({ commander: "c1", strategy: "" })).toContain("/decks/new?commander=c1;");
  });
});

describe("/decks' stored order", () => {
  it("hands the view the cookie's order, and none for a missing or unknown one", async () => {
    expect((await visit()).props.storedSort).toBeNull();
    jar.sort = "bracketAsc";
    expect((await visit()).props.storedSort).toBe("bracketAsc");
    jar.sort = "popularity";
    expect((await visit()).props.storedSort).toBeNull();
  });
});

describe("/decks' zero-state door (discovery R3 E1)", () => {
  // HELP_ME_CHOOSE_ENABLED is retired: the zero state always draws the door, so the view is handed no switch for it.
  it("hands the view no Help me choose switch, whatever the variable says", async () => {
    stub.env = { HELP_ME_CHOOSE_ENABLED: "off" };
    const page = await visit();
    expect(page.type).toBe(DecksView);
    expect(page.props).not.toHaveProperty("helpMeChoose");
  });
});

// Stats for your decks is unconditional (its switch is retired): the page always hands the view a lineup prop, and
// reads the Stats payload for `?view=stats` alone. Every visit here has no retired switch set.
describe("/decks' lineup prop", () => {
  it("hands a bare visit the Tiles view and reads no Stats payload", async () => {
    const page = await visit();
    expect(page.props.lineup).toEqual({ data: null, view: "tiles" });
    expect(lineup.read).not.toHaveBeenCalled();
  });

  it("hands ?view=stats the Stats payload it loaded", async () => {
    const payload = { stats: "loaded" };
    lineup.read.mockResolvedValueOnce(payload);
    const page = await visit({ view: "stats" });
    expect(lineup.read).toHaveBeenCalledTimes(1);
    expect(page.props.lineup).toEqual({ data: payload, view: "stats" });
  });
});

// The cross-deck Games view (game history, build PR 2+3): read for `?view=games` alone, per request and outside the cached
// payload, and a read that throws draws the tiles with a failed flag instead of an empty history.
describe("/decks' games prop", () => {
  const aggregates: HistoryAggregates = {
    total: 1,
    byResult: { wins: 1, losses: 0, draws: 0 },
    byDeck: [{ deckId: "11111111-1111-4111-8111-111111111111", games: 1 }],
    months: [{ month: "2026-09", games: 1, wins: 1, losses: 0, draws: 0 }],
    summary: {
      games: 1, wins: 1, losses: 0, draws: 0, decks: 1, podMin: 4, podMax: 4, firstPlayedAt: null, lastPlayedAt: null,
      mostPlayed: null, friendWonLosses: null,
    },
    playedAgainst: { friends: [], commanders: [] },
  };
  const FIRST = {
    games: [{ id: "g1" }],
    next: "2026-09-19 12:00:00|11111111-1111-4111-8111-111111111111",
    aggregates,
  };

  it("offers the Games segment on a bare visit and reads no history", async () => {
    const page = await visit();
    expect(page.props.games).toEqual({ data: null, failed: false });
    expect(history.load).not.toHaveBeenCalled();
  });

  it("reads no history for ?view=stats either", async () => {
    await visit({ view: "stats" });
    expect(history.load).not.toHaveBeenCalled();
  });

  it("hands ?view=games the first window for the signed-in reader, with the filters' options, and draws no Stats", async () => {
    history.load.mockResolvedValueOnce(FIRST);
    const page = await visit({ view: "games" });
    expect(history.load).toHaveBeenCalledTimes(1);
    expect(history.load).toHaveBeenCalledWith("user_1", { store: "manapool", filter: {}, zone: "America/Denver" });
    expect(page.props.games?.failed).toBe(false);
    expect(page.props.games?.data?.games).toEqual(FIRST.games);
    expect(page.props.games?.data?.next).toBe(FIRST.next);
    expect(page.props.games?.data?.aggregates).toEqual(FIRST.aggregates);
    // The wire carries the filters' counts: Result and deck options read them.
    expect(page.props.games?.data?.aggregates).toMatchObject({ byResult: { wins: 1, losses: 0, draws: 0 }, byDeck: [{ games: 1 }] });
    expect(page.props.games?.data?.filter).toEqual({});
    expect(page.props.lineup).toEqual({ data: null, view: "tiles" });
    expect(lineup.read).not.toHaveBeenCalled();
  });

  it("reads the filters off the address and hands them to the read and to the view", async () => {
    history.load.mockResolvedValueOnce(FIRST);
    const page = await visit({ view: "games", deck: "d1", result: "win", friend: "f1", against: "c1" });
    // Played against is one choice: the friend wins over a commander the address also names.
    const filter = { deckId: "d1", result: "win", friend: "f1" };
    expect(history.load).toHaveBeenCalledWith("user_1", { store: "manapool", filter, zone: "America/Denver" });
    expect(page.props.games?.data?.filter).toEqual(filter);
  });

  it("says the read failed, and still draws the tiles, when it returns no aggregates", async () => {
    history.load.mockResolvedValueOnce({ games: [], next: null, aggregates: null });
    const page = await visit({ view: "games" });
    expect(page.props.games).toEqual({ data: null, failed: true });
  });

  it("says the read failed, and still draws the tiles, when it throws", async () => {
    history.load.mockRejectedValueOnce(new Error("down"));
    const page = await visit({ view: "games" });
    expect(page.props.games).toEqual({ data: null, failed: true });
  });
});

// Store choice (#3200): the reader's store prices the tiles' To buy figures and the Stats values, keys the cached
// payload, and reaches the view's StoreProvider, so every figure and caption on the page is from that one store.
describe("/decks' store", () => {
  it("reads every figure in the reader's store and keys the cache on it", async () => {
    reader.store.mockResolvedValue("tcgplayer");
    const children = ((await DecksPage({ searchParams: Promise.resolve({ view: "stats" }) })) as ReactElement<{ children: ReactElement[] }>).props.children;
    const zone = children[children.length - 1] as ReactElement<{ children: ReactElement<{ store: string }> }>;
    expect(zone.props.children.props.store).toBe("tcgplayer");
    expect(rollup.load).toHaveBeenCalledWith("user_1", undefined, "tcgplayer");
    expect(lineup.read).toHaveBeenCalledWith("user_1", expect.anything(), "tcgplayer");
    expect(keys.seen).toContainEqual(["tcgplayer"]);
  });
});
