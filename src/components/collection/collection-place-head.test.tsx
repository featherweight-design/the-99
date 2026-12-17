import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ComponentProps, MouseEvent, ReactNode } from "react";
import { CollectionPlaceHead, placeFromPathname, visibleTabs, type CollectionPlace } from "./collection-place-head";
import { collectionTabsCopy } from "../../lib/copy/collection";
import { wishlistCopy } from "../../lib/copy/wishlist";
import { collectionExportCopy } from "../../lib/copy/collection-export";
import { collectionEditCopy } from "../../lib/copy/collection-edit";
import { collectionPlaceCopy } from "../../lib/copy/collection-browse";
import { collectionValueCopy } from "../../lib/copy/collection-value";

let pathname = "/collection";
vi.mock("next/navigation", () => ({ usePathname: () => pathname, useRouter: () => ({ push: vi.fn() }) }));

// The real Link's own click handler returns before calling `onNavigate` at all when it finds
// no AppRouterContext (`if (!router) return;`), so a test with no router provider would never
// exercise it. This mock renders a plain <a> and fires onNavigate on click instead, keeping
// every existing assertion (href, aria-current, data-testid, text) on the real DOM shape.
vi.mock("next/link", () => ({
  default: ({
    href,
    onNavigate,
    children,
    ...rest
  }: ComponentProps<"a"> & { href: string; onNavigate?: (e: MouseEvent) => void; children: ReactNode }) => (
    <a href={href} onClick={(e) => onNavigate?.(e)} {...rest}>
      {children}
    </a>
  ),
  // PendingReporter (inside each tab's Link) reads this; always idle is fine here — this file
  // is not testing the pending overlay, only the optimistic highlight.
  useLinkStatus: () => ({ pending: false }),
}));

vi.mock("../../app/collection/edit-actions", () => ({
  searchCollectionCards: vi.fn(),
  searchCollectionTokenNames: vi.fn(),
  loadPrintingChoices: vi.fn(),
  addToCollection: vi.fn(),
  settleCollectionWrite: vi.fn(),
}));

const refreshCollectionHeader = vi.fn();
vi.mock("../../app/collection/actions", () => ({
  refreshCollectionHeader: (...args: unknown[]) => refreshCollectionHeader(...args),
}));

beforeEach(() => {
  // Pending forever by default, so every existing test's synchronous assertions read the
  // seed props untouched; a test exercising the refresh resolves it explicitly.
  refreshCollectionHeader.mockReset().mockReturnValue(new Promise(() => {}));
});
afterEach(() => {
  pathname = "/collection";
});

const OWNED = { totalCards: 4492, uniqueCards: 2926 };
const EMPTY = { totalCards: 0, uniqueCards: 0 };

const PATH_FOR: Record<CollectionPlace, string> = {
  cards: "/collection",
  sets: "/collection/sets",
  proxies: "/collection/proxies",
  history: "/collection/history",
  wishlist: "/collection/wishlist",
};

function head(current: CollectionPlace, stats: ComponentProps<typeof CollectionPlaceHead>["stats"] = OWNED, lastUpdatedLabel: string | null = null) {
  pathname = PATH_FOR[current];
  return render(<CollectionPlaceHead stats={stats} lastUpdatedLabel={lastUpdatedLabel} />);
}

function strip() {
  return screen.getByRole("navigation", { name: collectionTabsCopy.regionAria });
}

function tabNames() {
  return within(strip())
    .getAllByRole("link")
    .filter((a) => a.getAttribute("href") !== "/collection/replace")
    .map((a) => a.textContent);
}

describe("placeFromPathname", () => {
  it("names exactly the three routes the group's layout mounts on", () => {
    expect(placeFromPathname("/collection")).toBe("cards");
    expect(placeFromPathname("/collection/sets")).toBe("sets");
    expect(placeFromPathname("/collection/proxies")).toBe("proxies");
  });

  it("names nothing past them", () => {
    expect(placeFromPathname("/collection/sets/4ed")).toBe("sets");
    expect(placeFromPathname("/collection/sets/4ed/extra")).toBeNull();
    expect(placeFromPathname("/collection/replace")).toBeNull();
    expect(placeFromPathname("/collection/replace/summary/u1")).toBeNull();
  });
});

describe("the place strip", () => {
  it("is a nav of plain links, one per route, with no query on any of them", () => {
    head("cards");
    const links = within(strip()).getAllByRole("link");
    expect(links.map((a) => a.getAttribute("href"))).toEqual([
      "/collection",
      "/collection/sets",
      "/collection/proxies",
      "/collection/replace",
    ]);
    // Place navigation, not ARIA tabs (E10).
    expect(within(strip()).queryAllByRole("tab")).toEqual([]);
  });

  it.each([
    ["cards", collectionTabsCopy.cards],
    ["sets", collectionTabsCopy.sets],
    ["proxies", collectionTabsCopy.proxies],
  ] as const)("marks %s as the current page, and only it", (place, name) => {
    head(place);
    const current = within(strip())
      .getAllByRole("link")
      .filter((a) => a.getAttribute("aria-current") === "page");
    expect(current.map((a) => a.textContent)).toEqual([name]);
  });

  it("leaves Sets out, not disabled, on an empty collection", () => {
    head("cards", EMPTY);
    expect(tabNames()).toEqual([collectionTabsCopy.cards, collectionTabsCopy.proxies]);
  });

  it("keeps the current route's own tab even then (E10)", () => {
    head("sets", EMPTY);
    expect(tabNames()).toEqual([
      collectionTabsCopy.cards,
      collectionTabsCopy.sets,
      collectionTabsCopy.proxies,
    ]);
  });
});

describe("the title block", () => {
  it("makes Collection the h1 on /collection alone (E11)", () => {
    head("cards");
    expect(screen.getByRole("heading", { level: 1, name: "Collection" })).toBeTruthy();
  });

  it.each(["sets", "proxies"] as const)("leaves the h1 to %s's own section name", (place) => {
    head(place);
    expect(screen.queryByRole("heading", { level: 1 })).toBeNull();
    expect(screen.getByText("Collection").tagName).toBe("P");
  });

  it("keeps the stats line on an empty collection, so the strip does not move", () => {
    head("proxies", EMPTY);
    expect(screen.getByText("0 cards · 0 unique")).toBeTruthy();
  });

  it("links the collection's worth to History's Value box, and draws nothing with nothing priced (V2)", () => {
    head("sets", { ...OWNED, worthCents: 325_000 });
    const link = screen.getByRole("link", { name: collectionValueCopy.headWorthAria(325_000) });
    expect(link.getAttribute("href")).toBe("/collection/history#value");
    cleanup();
    head("sets", { ...OWNED, worthCents: null });
    expect(screen.queryByRole("link", { name: collectionValueCopy.headWorthAria(325_000) })).toBeNull();
  });

  it("says when the collection was last updated, on every route", () => {
    head("sets", OWNED, "today");
    expect(screen.getByText("4,492 cards · 2,926 unique · last updated today")).toBeTruthy();
  });

  it("offers Replace only when there is a collection to replace", () => {
    // Two copies: the phone's link in the strip and the desktop button by the title.
    const { unmount } = head("cards");
    expect(screen.getAllByRole("link", { name: /Replace/ })).toHaveLength(2);
    unmount();
    head("cards", EMPTY);
    expect(screen.queryAllByRole("link", { name: /Replace/ })).toEqual([]);
  });
});

// The layout that mounts this once fetches its two props on its own first mount only, and
// does not re-run on a sibling navigation — so a collection change made in another tab or on
// another device would otherwise leave the header's counts, and Sets/Replace's visibility,
// stuck at whatever they were on arrival (round 2, #1222).
describe("refreshing the two figures", () => {
  it("does not re-read on mount — the layout's own props are already fresh", async () => {
    head("cards", OWNED);
    // Give any accidental effect a tick to fire before asserting it never did (round 5):
    // repeating the exact read the layout just made would cost a server-action round trip
    // and two database reads on every entry into these routes.
    await waitFor(() => expect(refreshCollectionHeader).not.toHaveBeenCalled());
  });

  it("re-reads when the reader switches tabs within the mounted strip", async () => {
    refreshCollectionHeader.mockResolvedValue({ stats: EMPTY, lastUpdatedLabel: null });
    const { rerender } = head("cards", OWNED);
    pathname = "/collection/sets";
    rerender(<CollectionPlaceHead stats={OWNED} lastUpdatedLabel={null} />);
    await waitFor(() => expect(refreshCollectionHeader).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(tabNames()).toEqual([
      collectionTabsCopy.cards,
      collectionTabsCopy.sets,
      collectionTabsCopy.proxies,
    ]));
  });

  it("re-reads on window focus, the same cross-tab trigger DeltaStrip polls on", async () => {
    refreshCollectionHeader.mockResolvedValue({ stats: EMPTY, lastUpdatedLabel: null });
    head("cards", OWNED);
    fireEvent(window, new Event("focus"));
    await waitFor(() => expect(refreshCollectionHeader).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(tabNames()).toEqual([collectionTabsCopy.cards, collectionTabsCopy.proxies]));
  });

  it("leaves the header exactly as it was when a refresh fails", async () => {
    refreshCollectionHeader.mockRejectedValue(new Error("offline"));
    head("cards", OWNED);
    fireEvent(window, new Event("focus"));
    await waitFor(() => expect(refreshCollectionHeader).toHaveBeenCalledTimes(1));
    expect(screen.getByText("4,492 cards · 2,926 unique")).toBeTruthy();
  });

  it("applies only the latest of two in-flight reads", async () => {
    let resolveFirst: (v: { stats: typeof OWNED; lastUpdatedLabel: null }) => void = () => {};
    refreshCollectionHeader
      .mockImplementationOnce(() => new Promise((r) => { resolveFirst = r; }))
      .mockResolvedValueOnce({ stats: EMPTY, lastUpdatedLabel: null });
    const { rerender } = head("cards", OWNED);
    pathname = "/collection/sets";
    rerender(<CollectionPlaceHead stats={OWNED} lastUpdatedLabel={null} />);
    fireEvent(window, new Event("focus"));
    await waitFor(() => expect(refreshCollectionHeader).toHaveBeenCalledTimes(2));
    // The stale first read (the tab switch) resolves last; it must not overwrite the
    // second's (the focus) answer. Read the stats line rather than tabNames: Sets stays
    // visible on its own route even when empty (E10), so it cannot tell the two states
    // apart here.
    resolveFirst({ stats: OWNED, lastUpdatedLabel: null });
    await waitFor(() => expect(screen.getByText("0 cards · 0 unique")).toBeTruthy());
  });
});

function currentTestId(): string | undefined {
  return within(strip())
    .getAllByRole("link")
    .find((a) => a.getAttribute("aria-current") === "page")
    ?.getAttribute("data-testid")
    ?.replace("collection-tab-", "");
}

function pressTab(place: CollectionPlace) {
  fireEvent.click(screen.getByTestId(`collection-tab-${place}`));
}

// A press must move the underline and aria-current to the pressed tab at once, not once its
// content has loaded — pathname (the mocked prop driving `current`) is NEVER changed by these
// presses alone, so any movement proves the optimistic state, not a real commit (#1222 follow-up,
// Hugh's ruling).
describe("optimistic tab highlight", () => {
  it("moves aria-current to the pressed tab before the pathname commits", () => {
    const { rerender } = head("cards");
    pressTab("sets");
    rerender(<CollectionPlaceHead stats={OWNED} lastUpdatedLabel={null} />);
    expect(currentTestId()).toBe("sets");
  });

  it("a second press before the first lands overwrites the target rather than stacking", () => {
    const { rerender } = head("cards");
    pressTab("sets");
    rerender(<CollectionPlaceHead stats={OWNED} lastUpdatedLabel={null} />);
    pressTab("proxies");
    rerender(<CollectionPlaceHead stats={OWNED} lastUpdatedLabel={null} />);
    expect(currentTestId()).toBe("proxies");
  });

  it("reconciles to whatever the pathname actually commits to, not necessarily the press", () => {
    const { rerender } = head("cards");
    pressTab("sets");
    rerender(<CollectionPlaceHead stats={OWNED} lastUpdatedLabel={null} />);
    expect(currentTestId()).toBe("sets");
    // The real navigation lands somewhere else entirely — a race with another press, or a
    // route the reader typed. The optimistic guess is discarded in favor of the real pathname.
    pathname = "/collection/proxies";
    rerender(<CollectionPlaceHead stats={OWNED} lastUpdatedLabel={null} />);
    expect(currentTestId()).toBe("proxies");
  });

  it("reconciles back to the starting tab after a real round trip, with no stuck guess", () => {
    // A Back that genuinely lands the reader on the tab they started from still passes
    // through a REAL commit to get there — Next never re-commits the identical pathname
    // without an intervening navigation, so there is no state where pendingPlace and the
    // live pathname can disagree forever; the effect above fires on every actual commit,
    // whichever route it resolves to.
    const { rerender } = head("cards");
    pressTab("sets");
    rerender(<CollectionPlaceHead stats={OWNED} lastUpdatedLabel={null} />);
    pathname = "/collection/sets";
    rerender(<CollectionPlaceHead stats={OWNED} lastUpdatedLabel={null} />);
    expect(currentTestId()).toBe("sets");
    pressTab("cards");
    rerender(<CollectionPlaceHead stats={OWNED} lastUpdatedLabel={null} />);
    pathname = "/collection";
    rerender(<CollectionPlaceHead stats={OWNED} lastUpdatedLabel={null} />);
    expect(currentTestId()).toBe("cards");
  });
});

describe("rendered on an unrecognised path", () => {
  it("throws rather than guessing", () => {
    pathname = "/collection/replace";
    expect(() => render(<CollectionPlaceHead stats={OWNED} lastUpdatedLabel={null} />)).toThrow(
      /unrecognised path/,
    );
  });
});

describe("CollectionPlaceHead \u00b7 Add cards (collection editing)", () => {
  function withSwitch(editEnabled: boolean, stats = OWNED) {
    pathname = "/collection";
    return render(<CollectionPlaceHead stats={stats} lastUpdatedLabel="today" editEnabled={editEnabled} />);
  }

  it("switch off: Replace sits alone in main's own markup, with no Add and no reserved wrapper", () => {
    withSwitch(false);
    const replace = screen.getByText(collectionPlaceCopy.replaceCollection).closest("a")!;
    expect(replace.className).toContain("hidden md:inline-block");
    expect(replace.parentElement?.className ?? "").not.toContain("md:gap-[10px]");
    expect(screen.queryByTestId("collection-add")).toBeNull();
    expect(screen.queryByTestId("collection-add-phone")).toBeNull();
    expect(screen.getByText("Replace")).toBeInTheDocument();
  });

  it("switch on: + Add beside Replace on desktop, and in place of Replace on the phone strip", () => {
    withSwitch(true);
    expect(screen.getByTestId("collection-add")).toHaveTextContent(collectionEditCopy.head.add);
    expect(screen.getByText(collectionExportCopy.headUpdate)).toBeInTheDocument();
    expect(screen.getByTestId("collection-add-phone")).toHaveTextContent("Add");
    expect(within(strip()).queryByText("Replace")).toBeNull();
    expect(within(strip()).getByText("History")).toBeInTheDocument();
  });

  it.each([
    ["five tabs", true],
    ["four tabs", false],
  ])("switch on, %s: the phone's Add reads `Add +`, named for a reader, and the tabs share the strip equally", (_, wishlist) => {
    pathname = "/collection";
    render(<CollectionPlaceHead stats={OWNED} lastUpdatedLabel="today" editEnabled historyHasEntries wishlistEnabled={wishlist} />);
    expect(tabNames()).toHaveLength(wishlist ? 5 : 4);
    const add = screen.getByTestId("collection-add-phone");
    expect(add).toHaveTextContent(collectionEditCopy.head.addShort);
    expect(add).toHaveAccessibleName(collectionEditCopy.head.add);
    expect(add.className).not.toContain("basis-0");
    // The strip's links are the tabs alone: the Update door lives in the Cards File menu on the phone (update home R1).
    const tabs = within(strip()).getAllByRole("link");
    expect(within(strip()).queryByTestId("collection-update-phone")).toBeNull();
    for (const tab of tabs) expect(tab.className).toContain("max-md:basis-0");
    for (const tab of tabs) expect(tab.className).toContain("max-md:min-w-max");
    expect(within(strip()).getByTestId("collection-tab-cards").className).toContain(wishlist ? "px-[7px]" : "px-[11px]");
    // Five tabs take a 2px phone floor so the equal shares space them beside Add + down to 360 (update door U3).
    expect(within(strip()).getByTestId("collection-tab-cards").className).toContain(wishlist ? "max-md:px-[2px]" : "px-[11px]");
    expect(add.className).toContain("ml-auto");
  });

  it("switch on, empty collection: no Add in the head (the doors live in the empty state)", () => {
    withSwitch(true, EMPTY);
    expect(screen.queryByTestId("collection-add")).toBeNull();
    expect(screen.queryByTestId("collection-add-phone")).toBeNull();
  });

  it.each(["collection-add-phone", "collection-add"])("opens the sheet from %s and returns focus to it on close", async (id) => {
    withSwitch(true);
    const trigger = screen.getByTestId(id);
    trigger.focus();
    fireEvent.click(trigger);
    expect(screen.getByRole("dialog", { name: collectionEditCopy.head.add })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(trigger).toHaveFocus();
  });

  // No-collection entry S18: the layout's decision reaches the sheet, whose row closes it as it opens the pick.
  it("hands the sheet its precon row, which closes the sheet when pressed", async () => {
    pathname = "/collection";
    render(<CollectionPlaceHead stats={OWNED} lastUpdatedLabel="today" editEnabled preconPick />);
    fireEvent.click(screen.getByTestId("collection-add"));
    const row = screen.getByRole("link", { name: "Own precon boxes? Pick them" });
    expect(row).toHaveAttribute("href", "/decks/precons?pick=own&from=collection");
    fireEvent.click(row);
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("draws no precon row without the layout's decision", () => {
    withSwitch(true);
    fireEvent.click(screen.getByTestId("collection-add"));
    expect(screen.queryByRole("link", { name: "Own precon boxes? Pick them" })).toBeNull();
  });
});

describe("History tab", () => {
  it("shows once a refresh says the ledger holds an entry, though it mounted without one", async () => {
    pathname = "/collection";
    refreshCollectionHeader.mockReset().mockResolvedValue({ stats: EMPTY, lastUpdatedLabel: null, historyHasEntries: true });
    render(<CollectionPlaceHead stats={EMPTY} lastUpdatedLabel={null} editEnabled historyHasEntries={false} />);
    expect(screen.queryByTestId("collection-tab-history")).toBeNull();
    fireEvent(window, new Event("focus"));
    expect(await screen.findByTestId("collection-tab-history")).toBeInTheDocument();
  });

  it("is absent with the switch off, whatever the ledger holds", () => {
    expect(visibleTabs("cards", true, { enabled: false, hasEntries: true }).map((t) => t.place)).not.toContain("history");
  });

  it("shows over a collection, and over an empty one only with entries or when it is the current page", () => {
    const on = { enabled: true, hasEntries: false };
    expect(visibleTabs("cards", true, on).map((t) => t.place)).toContain("history");
    expect(visibleTabs("cards", false, on).map((t) => t.place)).not.toContain("history");
    expect(visibleTabs("cards", false, { enabled: true, hasEntries: true }).map((t) => t.place)).toContain("history");
    expect(visibleTabs("history", false, on).map((t) => t.place)).toContain("history");
  });

  it("is a place of its own, matched exactly", () => {
    expect(placeFromPathname("/collection/history")).toBe("history");
    expect(placeFromPathname("/collection/history/x")).toBeNull();
  });
});

describe("Wishlist tab (Social R2)", () => {
  it("shows, last and linked to its route, when the wishlist is on", () => {
    pathname = "/collection";
    render(<CollectionPlaceHead stats={OWNED} lastUpdatedLabel={null} wishlistEnabled />);
    const tab = within(strip()).getByTestId("collection-tab-wishlist");
    expect(tab).toHaveAttribute("href", "/collection/wishlist");
    expect(tab).toHaveTextContent(wishlistCopy.tab);
    expect(tabNames().at(-1)).toBe(wishlistCopy.tab);
  });

  it("is absent with the wishlist off", () => {
    head("cards");
    expect(screen.queryByTestId("collection-tab-wishlist")).toBeNull();
  });

  it("shows over an empty collection too: a wishlist is cards wanted", () => {
    expect(visibleTabs("cards", false, undefined, true).map((t) => t.place)).toContain("wishlist");
  });

  it("is lit, and the only tab lit, on /collection/wishlist", () => {
    pathname = "/collection/wishlist";
    render(<CollectionPlaceHead stats={OWNED} lastUpdatedLabel={null} wishlistEnabled />);
    const current = within(strip())
      .getAllByRole("link")
      .filter((a) => a.getAttribute("aria-current") === "page");
    expect(current.map((a) => a.textContent)).toEqual([wishlistCopy.tab]);
  });

  it("is a place of its own, matched exactly", () => {
    expect(placeFromPathname("/collection/wishlist")).toBe("wishlist");
    expect(placeFromPathname("/collection/wishlist/x")).toBeNull();
  });
});

describe("CollectionPlaceHead \u00b7 Export (collection export)", () => {
  const head = (stats: { totalCards: number; uniqueCards: number; tokens?: number }) => {
    pathname = "/collection";
    return render(<CollectionPlaceHead stats={stats} lastUpdatedLabel="today" editEnabled />);
  };

  it("draws Export between Update and Add cards, and opens the dialog on a press", async () => {
    head({ ...OWNED, tokens: 3 });
    const exportButton = screen.getByTestId("collection-export");
    expect(exportButton).toHaveAccessibleName(collectionExportCopy.headExportAria);
    expect(exportButton.getAttribute("aria-haspopup")).toBe("dialog");
    expect(exportButton.getAttribute("disabled")).toBeNull();
    const update = screen.getByText(collectionExportCopy.headUpdate);
    const add = screen.getByTestId("collection-add");
    expect(update.compareDocumentPosition(exportButton) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(exportButton.compareDocumentPosition(add) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    fireEvent.click(exportButton);
    const dialog = await screen.findByTestId("collection-export-dialog");
    expect(dialog).toHaveTextContent(collectionExportCopy.line(OWNED.totalCards, 3));
  });

  it("a collection of tokens alone still has Export, and neither Update nor Add cards", () => {
    head({ totalCards: 0, uniqueCards: 0, tokens: 5 });
    expect(screen.getByTestId("collection-export")).toBeInTheDocument();
    expect(screen.queryByTestId("collection-add")).toBeNull();
    expect(screen.queryByText(collectionExportCopy.headUpdate)).toBeNull();
  });

  it("an empty collection has no Export door", () => {
    head({ totalCards: 0, uniqueCards: 0, tokens: 0 });
    expect(screen.queryByTestId("collection-export")).toBeNull();
  });
});
