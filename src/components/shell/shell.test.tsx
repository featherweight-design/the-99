// The shell: what it mounts around every page (the locked tab bar's height, the Friends badge, the menus' doors).
// The one-time About sheet it once mounted retired with About visual PR 6b.

import { act, cleanup, render, screen } from "@testing-library/react";
import { landingCopy } from "../../lib/copy/landing";
import { fanContentNotice, passageTwoFor } from "../../lib/copy/fan-content-notice";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

let requestHeaders = new Headers();
vi.mock("next/headers", () => ({ headers: async () => requestHeaders }));
const prefs = vi.hoisted(() => ({
  readShellPrefs: vi.fn(async () => ({ spentMoments: [] as string[], installed: false, preferredStore: null as string | null })),
}));
vi.mock("../../lib/shell/prefs", () => prefs);
vi.mock("../../lib/social/after-game", () => ({ friendsAfterGameDue: async () => false }));
// The navigation-pending provider runs code-started pushes, so it reads the router; this suite
// renders it outside an app router, where the real hook throws.
let currentPath: string | null = "/somewhere";
afterEach(() => { currentPath = "/somewhere"; });
vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  useRouter: () => ({ push: () => {} }),
  usePathname: () => currentPath,
}));
let signedInUser: string | null = "user_1";
// Set to make `auth()` throw, as Clerk does where the proxy never ran (a dotted 404, THE-99-1).
let authError: Error | null = null;
vi.mock("@clerk/nextjs/server", () => ({
  auth: async () => {
    if (authError) throw authError;
    return { userId: signedInUser };
  },
}));
let uniqueCards = 5;
// `hasAnyDeck`: the open lock reads it while locked (collection editing is retired, always on).
vi.mock("../../lib/home/summary", () => ({ getCollectionStats: async () => ({ uniqueCards }), hasAnyDeck: async () => false }));
// The props each nav call site is handed, so the Friends badge can be read off them.
const navProps = vi.hoisted(() => [] as Record<string, unknown>[]);
vi.mock("./nav", () => ({
  NavRail: (p: Record<string, unknown>) => (navProps.push(p), null),
  TabBar: () => null,
  MobileHeader: (p: Record<string, unknown>) => (navProps.push(p), null),
}));
// The Friends badge (menu and Home PR 7): its count and the after() notice, read off the calls.
const feed = vi.hoisted(() => ({ unseenFriendsCount: vi.fn(async (..._a: unknown[]) => 3), noticeTradeMatches: vi.fn(async (..._a: unknown[]) => 0), after: vi.fn((_fn: () => unknown) => {}) }));
vi.mock("../../lib/feed/read", () => ({ unseenFriendsCount: feed.unseenFriendsCount, unseenCount: async () => 0 }));
vi.mock("../../lib/social/trade-match", () => ({ noticeTradeMatches: feed.noticeTradeMatches }));
// The waiting-asks half of the Friends badge: none here.
vi.mock("../../lib/social/spare-requests", () => ({ waitingAsksCount: async () => 0 }));
vi.mock("../../lib/social/spare-offers", () => ({ waitingOffersCount: async () => 0 }));
vi.mock("../../lib/social/friend-requests", () => ({ waitingFriendRequestsCount: async () => 0 }));
vi.mock("../../lib/social/friends", () => ({ ownHeaderFace: async () => null }));
// The seat toast reads the reader's notices through a server action; this suite draws the shell only, and a marker stands for the host.
vi.mock("../rule-zero/seat-notice-host", () => ({ SeatNoticeHost: () => <div data-testid="seat-notice-host" /> }));
// The toast the shell now draws (add a card from anywhere O1): its Undo's revert and settle are actions, not read here.
vi.mock("../../app/collection/edit-actions", () => ({ settleCollectionWrite: async () => {} }));
vi.mock("../collection/revert-confirm", () => ({ RevertConfirm: () => null }));
vi.mock("next/server", async (importOriginal) => ({ ...(await importOriginal<typeof import("next/server")>()), after: feed.after }));

vi.mock("../rewards/reward-host", () => ({ RewardHost: () => <div data-testid="reward-host" /> }));
vi.mock("./ghost-session", () => ({ GhostSession: () => null }));
vi.mock("./source-link-mark", () => ({ SourceLinkMark: ({ signedIn }: { signedIn: boolean }) => <i data-testid="source-link-mark" data-in={String(signedIn)} /> }));
const Shell = (await import("./shell")).default;
const { DEFAULT_THEME } = await import("../../lib/theme/themes");
const { useCollectionEditScope } = await import("../cards/collection-edit-scope");
const { announceEditToast, armEditToast } = await import("../collection/edit-toast");
const { COVERED_WITH_MAIN } = await import("./covered-layer");

describe("Shell on a path the proxy never ran on (THE-99-1)", () => {
  it("draws the page signed out instead of throwing Clerk's error", async () => {
    authError = new Error("Clerk: auth() was called but Clerk can't detect usage of clerkMiddleware(). Please ensure the following:");
    try {
      await renderShell();
      expect(screen.getByText("page")).toBeTruthy();
    } finally {
      authError = null;
    }
  });
});

async function renderShell() {
  render(await Shell({ children: <p>page</p>, theme: DEFAULT_THEME }));
}

beforeEach(() => {
  requestHeaders = new Headers();
});
afterEach(() => {
  uniqueCards = 5;
  signedInUser = "user_1";
});

describe("Shell and the source link's cookie", () => {
  it("looks for it on every page, signed in or out", async () => {
    await renderShell();
    expect(screen.getByTestId("source-link-mark").dataset.in).toBe("true");
    cleanup();
    signedInUser = null;
    await renderShell();
    expect(screen.getByTestId("source-link-mark").dataset.in).toBe("false");
  });
});

describe("Shell and the seat notice host (Rule 0 revisions, item 6)", () => {
  it("mounts the host for a signed-in reader", async () => {
    await renderShell();
    expect(screen.getByTestId("seat-notice-host")).toBeTruthy();
  });

  it("mounts no host for a signed-out reader", async () => {
    signedInUser = null;
    await renderShell();
    expect(screen.queryByTestId("seat-notice-host")).toBeNull();
  });
});

describe("Shell and the retired About sheet (About visual PR 6b)", () => {
  it("mounts no sheet, whatever a request's headers say", async () => {
    requestHeaders = new Headers({ "x-about-sheet-on": "1", "x-about-sheet": "0" });
    await renderShell();
    expect(document.querySelector("[data-about-sheet]")).toBeNull();
    expect(screen.queryByRole("region", { name: /^(New in About|About The\s99)$/ })).toBeNull();
  });
});

// The lock's tab bar is 88px (first-run-locked-nav 4.1). Set on the shell's
// wrapper, so the bar and every surface reserving its height read one figure.
describe("Shell and the locked tab bar height", () => {
  it("sets --tabbar-h to 88px while locked, around the bar and the main column", async () => {
    uniqueCards = 0;
    await renderShell();
    const main = screen.getByText("page").closest("main")!;
    const wrapper = main.closest<HTMLElement>("[style]")!;
    expect(wrapper.style.getPropertyValue("--tabbar-h")).toBe("88px");
    // The reserve is on the column <main> sits in (the Fan Content notice, a sibling of <main>, sits above it), not on <main>.
    expect(main.className).not.toContain("pb-[calc(var(--tabbar-h)");
    expect(main.parentElement!.className).toContain("pb-[var(--tabbar-h)]");
    // Outside the pending provider, whose loading overlay renders beside the shell rather than
    // inside it: that overlay has to read the same 88px or its foot sits under the bar.
    expect(wrapper.className).toBe("contents");
    expect(wrapper.parentElement?.closest("[style*='--tabbar-h']") ?? null).toBeNull();
  });

  it("leaves the global 74px alone once unlocked", async () => {
    await renderShell();
    const main = screen.getByText("page").closest("main")!;
    expect(main.closest<HTMLElement>("[style*='--tabbar-h']")).toBeNull();
  });
});

describe("Shell and the Friends badge (menu and Home PR 7)", () => {
  // Friends is always in the bar, so the count is read on every signed-in render, with no switch set.
  it("counts the unseen trade matches onto the Friends slot, and notices new ones after the response", async () => {
    navProps.length = 0;
    feed.unseenFriendsCount.mockClear();
    feed.after.mockClear();
    feed.noticeTradeMatches.mockClear();
    await renderShell();
    expect(feed.unseenFriendsCount).toHaveBeenCalledWith("user_1", expect.anything());
    expect(navProps.some((n) => "badges" in n)).toBe(true);
    for (const p of navProps.filter((n) => "badges" in n)) expect(p.badges).toEqual({ friends: 3, friendsAt: expect.any(String) });
    expect(feed.noticeTradeMatches).not.toHaveBeenCalled();
    await feed.after.mock.calls[0][0]();
    expect(feed.noticeTradeMatches).toHaveBeenCalledWith("user_1", expect.anything());
  });

  it("draws no Friends count when the read fails, and the page still renders", async () => {
    navProps.length = 0;
    feed.unseenFriendsCount.mockRejectedValueOnce(new Error("down"));
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    await renderShell();
    expect(screen.getByText("page")).toBeTruthy();
    for (const p of navProps.filter((n) => "badges" in n)) expect(p.badges).toEqual({ friends: 0, friendsAt: expect.any(String) });
    err.mockRestore();
  });
});

// The Fan Content notice (launch epic A1): two mounts, one per branch, and nowhere else.
describe("Shell and the Fan Content notice", () => {
  it("mounts it once in the signed-in column, a sibling AFTER <main>, inside the column that holds the tab-bar reserve", async () => {
    await renderShell();
    const notices = document.querySelectorAll("[data-fan-content-notice]");
    expect(notices).toHaveLength(1);
    const notice = notices[0];
    const main = screen.getByText("page").closest("main")!;
    expect(notice.parentElement).toBe(main.parentElement);
    expect(main.contains(notice)).toBe(false);
    expect(main.compareDocumentPosition(notice) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(notice.tagName).toBe("FOOTER");
    // The notice is the column's footer landmark, not <main>'s: it is not inside the element the pending screen makes inert.
    expect(main.querySelector("footer[data-fan-content-notice]")).toBeNull();
  });

  it("makes <main> at least a screen tall, so the notice starts at or below the fold, and ignores the header height from md", async () => {
    await renderShell();
    const main = screen.getByText("page").closest("main")!;
    expect(main.className).toContain("min-h-[calc(100dvh-var(--header-h,79px)-var(--tabbar-h))]");
    expect(main.className).toContain("md:min-h-dvh");
  });

  it("mounts it once, centered, after the page in the bare signed-out branch, and nothing else is drawn around the page", async () => {
    signedInUser = null;
    render(await Shell({ children: <p>page</p>, theme: DEFAULT_THEME }));
    const notices = document.querySelectorAll("[data-fan-content-notice]");
    expect(notices).toHaveLength(1);
    expect(screen.getByText("page").compareDocumentPosition(notices[0]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(notices[0].querySelector("div")!.className).toContain("text-center");
    expect(document.querySelector("main")).toBeNull();
    // The page sits in a full-viewport column so a short one (the error fallback) still pushes the notice below the fold.
    expect(screen.getByText("page").parentElement!.className).toContain("min-h-dvh");
    expect(screen.getByText("page").parentElement!.contains(notices[0])).toBe(false);
  });

  it("puts the landing's data credit first INSIDE the one notice on /, and leaves every other signed-out page's notice as the two passages", async () => {
    signedInUser = null;
    const paragraphsAt = async (path: string) => {
      currentPath = path;
      const { unmount } = render(await Shell({ children: <p>page</p>, theme: DEFAULT_THEME }));
      const notices = document.querySelectorAll("[data-fan-content-notice]");
      expect(notices).toHaveLength(1);
      const paragraphs = [...notices[0].querySelectorAll("p")].map((p) => p.textContent);
      unmount();
      return paragraphs;
    };
    expect(await paragraphsAt("/")).toEqual([landingCopy.footer.credit, fanContentNotice.passageOne, fanContentNotice.passageTwo]);
    expect(await paragraphsAt("/privacy")).toEqual([fanContentNotice.passageOne, fanContentNotice.passageTwo]);
  });
});


// Add a card from anywhere, D (READINESS O1 and O3): card details adds on every page inside the shell, so the shell
// holds what /collection alone held before: the scope that turns the receipt's link on, and the toast with Undo.
describe("Shell and adding a card from card details", () => {
  function ScopeProbe() {
    return <p>{useCollectionEditScope() ? "in scope" : "no scope"}</p>;
  }

  it("puts every page inside the collection edit scope while signed in", async () => {
    render(await Shell({ children: <ScopeProbe />, theme: DEFAULT_THEME }));
    expect(screen.getByText("in scope")).toBeTruthy();
  });

  it("leaves a signed-out page outside it, so a public page draws no link", async () => {
    signedInUser = null;
    render(await Shell({ children: <ScopeProbe />, theme: DEFAULT_THEME }));
    expect(screen.getByText("no scope")).toBeTruthy();
  });

  it("draws the Edit copies toast once, outside <main> and covered with it, on any page", async () => {
    await renderShell();
    act(() => announceEditToast({ entryId: "e1", removed: false, text: "Saved. Ghalta, Primal Hunger ×1." }));
    act(() => armEditToast());
    const toasts = screen.getAllByText("Saved. Ghalta, Primal Hunger ×1.");
    expect(toasts).toHaveLength(1);
    const main = screen.getByText("page").closest("main")!;
    expect(main.contains(toasts[0])).toBe(false);
    expect(toasts[0].closest(`[${COVERED_WITH_MAIN}]`)).not.toBeNull();
    expect(screen.getByRole("button", { name: "Undo" })).toBeTruthy();
  });

  it("draws no toast for a signed-out page", async () => {
    signedInUser = null;
    await renderShell();
    act(() => announceEditToast({ entryId: "e1", removed: false, text: "Saved. Sol Ring ×1." }));
    expect(screen.queryByText("Saved. Sol Ring ×1.")).toBeNull();
  });
});

describe("Shell and the install stamp (install onboarding call 7)", () => {
  const headerInstalled = () => navProps.filter((n) => "installed" in n).map((n) => n.installed);

  it("hands the phone header the reader's install stamp", async () => {
    navProps.length = 0;
    prefs.readShellPrefs.mockResolvedValueOnce({ spentMoments: [], installed: true, preferredStore: null });
    await renderShell();
    expect(headerInstalled()).toEqual([true]);
  });

  it("asks as before when the read fails, and the page still renders", async () => {
    navProps.length = 0;
    prefs.readShellPrefs.mockRejectedValueOnce(new Error("down"));
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    await renderShell();
    expect(screen.getByText("page")).toBeTruthy();
    expect(headerInstalled()).toEqual([false]);
    err.mockRestore();
  });
});

describe("Shell and the Fan Content notice's store", () => {
  const notice2 = () => document.querySelectorAll("footer[data-fan-content-notice] p")[1]?.textContent;

  it("credits the reader's store", async () => {
    prefs.readShellPrefs.mockResolvedValueOnce({ spentMoments: [], installed: false, preferredStore: "tcgplayer" });
    render(await Shell({ children: <p>page</p>, theme: DEFAULT_THEME }));
    expect(notice2()).toBe(passageTwoFor("TCGplayer"));
  });

  it("keeps Mana Pool when the prefs read fails", async () => {
    prefs.readShellPrefs.mockRejectedValueOnce(new Error("down"));
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    render(await Shell({ children: <p>page</p>, theme: DEFAULT_THEME }));
    expect(notice2()).toBe(fanContentNotice.passageTwo);
    err.mockRestore();
  });
});

describe("Shell and the earned credit message (reward credits)", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("mounts the host for a signed-in reader with the switch on, and for nobody else", async () => {
    await renderShell();
    expect(screen.queryByTestId("reward-host")).toBeNull();
    cleanup();
    vi.stubEnv("REWARD_CREDITS_ENABLED", "true");
    await renderShell();
    expect(screen.getByTestId("reward-host")).toBeTruthy();
    cleanup();
    signedInUser = null;
    await renderShell();
    expect(screen.queryByTestId("reward-host")).toBeNull();
  });
});
