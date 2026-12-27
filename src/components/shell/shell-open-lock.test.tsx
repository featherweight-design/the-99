// The shell's half of the open lock (no-collection entry, call 6): it hands the nav `openLock` only while locked
// with the line's switch on, and reads the deck probe only then, so every other render keeps the shipped reads.
import { render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }), headers: async () => new Headers() }));
vi.mock("../../lib/shell/prefs", () => ({ readShellPrefs: async () => ({ spentMoments: [], installed: false }) }));
vi.mock("../../lib/social/after-game", () => ({ friendsAfterGameDue: async () => false }));
vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  useRouter: () => ({ push: () => {} }),
}));
vi.mock("@clerk/nextjs/server", () => ({ auth: async () => ({ userId: "user_1" }) }));
const state = vi.hoisted(() => ({ uniqueCards: 0, hasDecks: false, env: {} as NodeJS.ProcessEnv }));
const hasAnyDeck = vi.fn(async () => state.hasDecks);
vi.mock("../../lib/home/summary", () => ({
  getCollectionStats: async () => ({ uniqueCards: state.uniqueCards }),
  hasAnyDeck: (...a: unknown[]) => hasAnyDeck(...(a as [])),
}));
vi.mock("../../lib/feed/read", () => ({ unseenCount: async () => 0, unseenFriendsCount: async () => 0 }));
// The Friends badge's reads, made on every signed-in render now that Friends is always in the bar: none here.
vi.mock("../../lib/social/spare-requests", () => ({ waitingAsksCount: async () => 0 }));
vi.mock("../../lib/social/spare-offers", () => ({ waitingOffersCount: async () => 0 }));
vi.mock("../../lib/social/friend-requests", () => ({ waitingFriendRequestsCount: async () => 0 }));
vi.mock("../../lib/social/friends", () => ({ ownHeaderFace: async () => null }));
vi.mock("../../lib/social/trade-match", () => ({ noticeTradeMatches: async () => 0 }));
// The seat toast reads the reader's notices through a server action; these suites draw the shell only.
vi.mock("../rule-zero/seat-notice-host", () => ({ SeatNoticeHost: () => null }));
const takeover = vi.hoisted(() => ({ on: undefined as boolean | undefined }));
vi.mock("../release/release-takeover-host", () => ({ ReleaseTakeoverHost: (p: { on: boolean }) => ((takeover.on = p.on), null) }));
const rewards = vi.hoisted(() => ({ mounts: 0 }));
vi.mock("../rewards/reward-host", () => ({ RewardHost: () => ((rewards.mounts += 1), null) }));
vi.mock("next/server", async (importOriginal) => ({ ...(await importOriginal<typeof import("next/server")>()), after: () => {} }));
vi.mock("../../lib/flags/request", () => ({ requestFlags: async () => state.env }));
const seen = vi.hoisted(() => ({ rail: undefined as unknown, tab: undefined as unknown }));
vi.mock("./nav", () => ({
  NavRail: (p: { openLock?: unknown }) => ((seen.rail = p.openLock), null),
  TabBar: (p: { openLock?: unknown }) => ((seen.tab = p.openLock), null),
  MobileHeader: () => null,
}));

vi.mock("./ghost-session", () => ({ GhostSession: () => null }));
const Shell = (await import("./shell")).default;
const { DEFAULT_THEME } = await import("../../lib/theme/themes");

async function renderShell() {
  render(await Shell({ children: <p>page</p>, theme: DEFAULT_THEME }));
}

afterEach(() => {
  Object.assign(state, { uniqueCards: 0, hasDecks: false, env: {} });
  hasAnyDeck.mockClear();
});

describe("Shell and the open lock", () => {
  it("opens the lock on first run (no cards, no decks)", async () => {
    await renderShell();
    expect(seen.rail).toEqual({ hasDecks: false });
    expect(seen.tab).toEqual({ hasDecks: false });
  });

  it("says so when the account has a deck", async () => {
    state.hasDecks = true;
    await renderShell();
    expect(seen.rail).toEqual({ hasDecks: true });
  });

  it("reads no deck once a card lands", async () => {
    state.uniqueCards = 3;
    await renderShell();
    expect(seen.rail).toBeNull();
    expect(hasAnyDeck).not.toHaveBeenCalled();
  });

  // Set release R13 / C28: the release-day takeover never opens over the locked first run, nor with its flag off.
  it("asks for the release-day takeover only unlocked and with RELEASE_ENABLED on", async () => {
    state.env = { RELEASE_ENABLED: "true" } as unknown as NodeJS.ProcessEnv;
    await renderShell();
    expect(takeover.on).toBe(false);
    state.uniqueCards = 3;
    await renderShell();
    expect(takeover.on).toBe(true);
    state.env = {} as NodeJS.ProcessEnv;
    await renderShell();
    expect(takeover.on).toBe(false);
  });
});

describe("Shell and the earned credit message (reward credits)", () => {
  it("mounts it with the switch on, locked or not, and never with it off", async () => {
    rewards.mounts = 0;
    await renderShell();
    expect(rewards.mounts).toBe(0);
    state.env = { REWARD_CREDITS_ENABLED: "true" } as unknown as NodeJS.ProcessEnv;
    await renderShell();
    expect(rewards.mounts).toBeGreaterThan(0);
  });
});
