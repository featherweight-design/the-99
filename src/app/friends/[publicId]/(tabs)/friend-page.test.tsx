// A friend's page (Social R2 P2, P3; G9, decision 10; menu and Home PR 7): not found unless the id is a current friend
// (each tab too); the head with the
// row's … menu; the wishlist as tiles
// reading `wants N`, never an owned count; the empty state; and a removal from here leaves for `/friends`.
import { renderToString } from "react-dom/server";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  requireUserId: vi.fn(),
  loadFriend: vi.fn(),
  loadFriendWishlist: vi.fn(),
  loadHaveIt: vi.fn(),
  loadFriendSpareList: vi.fn(),
  loadFriendDecks: vi.fn(),
  pathname: "/friends/00000000-0000-4000-8000-000000000002",
  unfriendAction: vi.fn(),
  replace: vi.fn(),
  openCard: vi.fn(),
  catalogCardName: vi.fn(),
  loadPrices: vi.fn(),
  readerStoreForPage: vi.fn(async (): Promise<string> => "manapool"),
  resolveTradeBack: vi.fn(async (): Promise<{ href: string; label: string } | null> => null),
  readPageTours: vi.fn(),
  tourProps: vi.fn(),
  captureServerError: vi.fn(),
  loadDecksNeeding: vi.fn(async (): Promise<unknown> => ({ byCard: {}, decks: [] })),
}));
vi.mock("next/navigation", () => ({
  usePathname: () => m.pathname,
  notFound: () => { throw new Error("NOT_FOUND"); },
  redirect: (url: string) => { throw new Error(`REDIRECT ${url}`); },
  useRouter: () => ({ replace: m.replace, push: vi.fn(), refresh: vi.fn() }),
}));
vi.mock("../../../../lib/decks/deck-need", async (orig) => ({ ...(await orig<typeof import("../../../../lib/decks/deck-need")>()), loadDecksNeeding: m.loadDecksNeeding }));
vi.mock("../../../../lib/auth", () => ({ requireUserId: m.requireUserId }));
vi.mock("../../../../lib/social/access", () => ({ loadFriend: m.loadFriend }));
vi.mock("../../../../lib/social/wishlist", () => ({ loadFriendWishlist: m.loadFriendWishlist }));
vi.mock("../../../../lib/social/spare-offers", () => ({ loadHaveIt: m.loadHaveIt }));
vi.mock("../../../../lib/social/spares", () => ({ loadFriendSpareList: m.loadFriendSpareList, loadFriendShareBox: vi.fn(async () => null) }));
// Friend trades have their own tests (`trade-reads.test.ts`, `trade-tab.test.tsx`): here the tab reads none.
vi.mock("../../../../lib/social/trade-reads", async (orig) => ({
  ...(await orig<typeof import("../../../../lib/social/trade-reads")>()),
  loadTradesWith: async () => ({ rows: [], held: false, waiting: false }),
  loadOwnSparesFor: async () => [],
  loadOfferedTo: async () => ({}),
  loadAskedOf: async () => ({}),
  loadTrade: async () => null,
  loadTradePrints: async () => ({ theirs: new Map(), yours: new Map(), ids: [] }),
  tradesWaitingWith: async () => new Set<string>(),
}));
vi.mock("../../../../lib/social/friend-page-data", async (orig) => ({
  ...(await orig<typeof import("../../../../lib/social/friend-page-data")>()), catalogCardName: m.catalogCardName,
}));
vi.mock("../../../../lib/social/trade-back", () => ({ resolveTradeBack: m.resolveTradeBack }));
vi.mock("../../../../lib/decks/price-query", () => ({ loadPrices: m.loadPrices }));
vi.mock("../../../../lib/flags/request", () => ({ requestFlags: vi.fn(async () => ({})) }));
vi.mock("../../../../lib/stores/preference", () => ({ readerStoreForPage: m.readerStoreForPage }));
vi.mock("../../../../lib/social/decks", () => ({ loadFriendDecks: m.loadFriendDecks }));
vi.mock("../../../../lib/discovery/page-tours", async (orig) => ({
  ...(await orig<typeof import("../../../../lib/discovery/page-tours")>()),
  readPageTours: m.readPageTours,
}));
vi.mock("../../../../lib/sentry/capture", () => ({ captureServerError: m.captureServerError }));
// The tour is tested on its own (`friend-page-tour.test.tsx`); here the layout only has to hand it the right props.
vi.mock("../../../../components/social/friend-page-tour", () => ({
  FriendPageTour: (props: unknown) => {
    m.tourProps(props);
    return null;
  },
}));
vi.mock("../../../../components/shell/pending-reporter", () => ({ PendingReporter: () => null }));
vi.mock("../../actions", () => ({ unfriendAction: m.unfriendAction }));
vi.mock("../../spare-actions", () => ({ offerSpareAction: vi.fn(), answerSpareAction: vi.fn(), answerOfferAction: vi.fn() }));
// Card details is its own surface, tested on its own: here a tile only has to be the press that opens it, for its card.
vi.mock("../../../../components/cards/card-detail-provider", () => ({
  CardDetailProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  cardDetailCopy: { triggerAria: (name: string) => `View details for ${name}` },
  CardDetailTrigger: ({ oracleId, name, ariaLabel, siblings, children }: { oracleId: string; name: string; ariaLabel?: string; siblings: unknown; children: React.ReactNode }) => (
    <button type="button" aria-label={ariaLabel ?? name} onClick={() => m.openCard(oracleId, siblings)}>
      {children}
    </button>
  ),
}));

import FriendPageLayout from "./layout";
import FriendDecksPage from "./page";
import FriendWishlistPage from "./wishlist/page";
import FriendSparesPage from "./spares/page";
import FriendDecksMoved from "./decks/page";
import { FriendHead } from "../../../../components/social/friend-head";
import { FriendBackFrom, FriendBackProvider } from "../../../../components/social/friend-back";
import { tradeCopy } from "../../../../lib/copy/trades";
import { FriendWishlist } from "../../../../components/social/friend-wishlist";
import { socialCopy } from "../../../../lib/copy/social";
import { friendShareCopy } from "../../../../lib/copy/friend-share";
import { named } from "../../../../lib/person-name/mint";
import { plain } from "../../../../lib/person-name/testing";

const p = socialCopy.friendPage;
const COLIN = {
  publicId: "00000000-0000-4000-8000-000000000002", displayName: named("Colin"), since: new Date("2026-10-02T12:00:00Z"),
  commander: { oracleId: "00000000-0000-4000-8000-0000000000aa", name: "Sai, Master Thopterist", artCropUri: null },
};
const LINE = {
  oracleId: "00000000-0000-4000-8000-0000000000b1", quantity: 2, name: "Rhystic Study",
  imageUri: "https://cards.example/rhystic.jpg", layout: "normal", backImageUri: null,
};
const params = (publicId = COLIN.publicId) => Promise.resolve({ publicId });

beforeEach(() => {
  m.requireUserId.mockResolvedValue("user_viewer");
  m.pathname = `/friends/${COLIN.publicId}`;
  m.loadFriend.mockResolvedValue(COLIN);
  m.loadFriendWishlist.mockResolvedValue([LINE]);
  m.loadHaveIt.mockResolvedValue([]);
  m.unfriendAction.mockReset();
  m.replace.mockReset();
  m.readPageTours.mockResolvedValue(SEEN());
  m.tourProps.mockReset();
  m.captureServerError.mockReset();
});
afterEach(cleanup);

const SPENT = new Date("2026-11-20T12:00:00Z");
/** Every tour and catch-up unspent, with `spent` stamped. */
const SEEN = (spent: Partial<Record<"collection" | "deck" | "friends" | "pods" | "friendPage" | "friendDecks" | "friendSpares", Date>> = {}) => ({
  collection: null, deck: null, friends: null, pods: null, friendPage: null, friendDecks: null, friendSpares: null, ...spent,
});

const DECK = { id: "11111111-1111-4111-8111-111111111111", name: named("Thopter Factory"), commanderName: "Sai, Master Thopterist", partnerName: null, colorIdentity: ["U"], artCropUri: null, built: 99, bodySize: 99 };
const SPARE = { oracleId: "00000000-0000-4000-8000-0000000000c1", name: "Fixture Card", imageUri: null, typeLine: "Creature", colorIdentity: ["G"], spare: 2, onWishlist: true };

describe("a friend's page group", () => {
  beforeEach(() => {
    m.loadFriendSpareList.mockResolvedValue({ pods: ["Thursday pod"], lines: [SPARE, { ...SPARE, oracleId: "00000000-0000-4000-8000-0000000000c2", name: "Sol Ring", spare: 1, onWishlist: false }], wishlist: true });
    m.loadFriendDecks.mockResolvedValue([DECK]);
    // The Spares tab always offers Ask now (SPARE_REQUESTS_ENABLED is retired), so it prices its cards.
    m.loadPrices.mockResolvedValue({ prices: new Map(), newestAsOf: null });
  });

  it("the Spares tab is not found on its own for a former friend, never the not-sharing state", async () => {
    m.loadFriend.mockResolvedValue(null);
    m.loadFriendSpareList.mockResolvedValue(null);
    await expect(FriendSparesPage({ params: params() })).rejects.toThrow("NOT_FOUND");
  });

  it("is not found for anyone who is not the reader's friend (decision 10)", async () => {
    m.loadFriend.mockResolvedValue(null);
    await expect(FriendPageLayout({ children: null, params: params() })).rejects.toThrow("NOT_FOUND");
    expect(m.loadFriend).toHaveBeenCalledWith("user_viewer", COLIN.publicId);
  });

  it("draws the head and the strip with each tab's figure, through the reader's own id", async () => {
    const html = renderToString(await FriendPageLayout({ children: <p>tab</p>, params: params() }));
    expect(html).toContain("Colin");
    expect(html).toContain(`href="/friends/${COLIN.publicId}"`);
    expect(html).toContain(`href="/friends/${COLIN.publicId}/wishlist"`);
    expect(html).toContain(`href="/friends/${COLIN.publicId}/spares"`);
    expect(html).toMatch(/data-testid="friend-tab-spares-count"[^>]*>2</);
    expect(html).toMatch(/data-testid="friend-tab-wishlist-count"[^>]*>1</);
    expect(html).toMatch(/data-testid="friend-tab-decks-count"[^>]*>1</);
    expect(html).toContain("<p>tab</p>");
    // On a phone the strip's tabs share its width (Hugh, 2026-11-24).
    expect(html.match(/<a[^>]*data-testid="friend-tab-decks"[^>]*>/)?.[0]).toContain("max-md:basis-0");
    // The layout and the tab make the same call, so they share one cached read.
    expect(m.loadFriendDecks).toHaveBeenCalledWith("user_viewer", COLIN.publicId);
  });

  it("draws the Wishlist tab through the friend's wishlist read", async () => {
    m.loadFriendWishlist.mockClear();
    const html = renderToString(await FriendPageLayout({ children: null, params: params() }));
    expect(html).toContain(`href="/friends/${COLIN.publicId}/wishlist"`);
    expect(m.loadFriendWishlist).toHaveBeenCalledWith("user_viewer", COLIN.publicId);
  });

  it("marks the tab the path names", async () => {
    m.pathname = `/friends/${COLIN.publicId}/spares`;
    try {
      const html = renderToString(await FriendPageLayout({ children: null, params: params() }));
      expect(html).toMatch(/aria-current="page"[^>]*data-testid="friend-tab-spares"/);
    } finally {
      m.pathname = `/friends/${COLIN.publicId}`;
    }
  });

  // Hugh, 2026-10-30: the page opens on Decks, and the strip read Decks, Wishlist, Spares; Spares moved before Wishlist 2026-12-05 (the Wishlist tab now trades).
  it("opens on Decks: the bare page marks Decks and the strip runs Decks, Spares, Wishlist", async () => {
    const html = renderToString(await FriendPageLayout({ children: null, params: params() }));
    expect(html).toMatch(/aria-current="page"[^>]*data-testid="friend-tab-decks"/);
    const order = ["decks", "spares", "wishlist"].map((t) => html.indexOf(`data-testid="friend-tab-${t}"`));
    expect(order.every((i) => i >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(html).toContain(`href="/friends/${COLIN.publicId}"`);
    expect(html).toContain(`href="/friends/${COLIN.publicId}/spares"`);
    expect(html).not.toContain(`href="/friends/${COLIN.publicId}/decks"`);
  });

  it("hands a `?spare=` landing on the bare page to the Spares tab, whole and before any read", async () => {
    m.requireUserId.mockClear();
    m.loadFriendDecks.mockClear();
    await expect(FriendDecksPage({ params: params(), searchParams: Promise.resolve({ spare: SPARE.oracleId }) }))
      .rejects.toThrow(`REDIRECT /friends/${COLIN.publicId}/spares?spare=${SPARE.oracleId}`);
    expect(m.requireUserId).not.toHaveBeenCalled();
    expect(m.loadFriendDecks).not.toHaveBeenCalled();
  });

  it("sends the old Decks address to the page, which opens on Decks", async () => {
    await expect(FriendDecksMoved({ params: params() })).rejects.toThrow(new RegExp(`^REDIRECT /friends/${COLIN.publicId}$`));
  });

  it("draws the wishlist tab through the friend's wishlist", async () => {
    const page = await FriendWishlistPage({ params: params() });
    expect(renderToString(page)).toContain("Rhystic Study");
    expect(m.loadFriendWishlist).toHaveBeenCalledWith("user_viewer", COLIN.publicId);
  });

  it("draws the spares tab: wishlist cards marked and first, each with its count", async () => {
    const html = renderToString(await FriendSparesPage({ params: params() }));
    expect(html).toContain(plain(friendShareCopy.empty.line(false, [named("Thursday pod")])!));
    expect(m.loadFriendSpareList).toHaveBeenCalledWith("user_viewer", COLIN.publicId, true, "lines");
    expect(html.indexOf("Fixture Card")).toBeLessThan(html.indexOf("Sol Ring"));
    expect(html).toContain("2 spares");
    expect(html).toContain(p.spares.count(1));
    expect(html.match(/data-testid="spare-on-wishlist"/g)).toHaveLength(1);
    // Neither fixture card has art, so each names itself in the card's place.
    expect(html.match(/data-testid="spare-name"[^>]*>Fixture Card</g)).toHaveLength(1);
  });

  // The reader's wishlist always rides the spares read now its switch is retired.
  it("reads the spares with the reader's wishlist", async () => {
    m.loadFriendSpareList.mockClear();
    await FriendSparesPage({ params: params() });
    renderToString(await FriendPageLayout({ children: null, params: params() }));
    expect(m.loadFriendSpareList).toHaveBeenCalledWith("user_viewer", COLIN.publicId, true, "lines");
    expect(m.loadFriendSpareList).not.toHaveBeenCalledWith("user_viewer", COLIN.publicId, false, "lines");
  });

  it("says a friend who shares nothing with the reader is not sharing, and an empty share is empty", async () => {
    m.loadFriendSpareList.mockResolvedValue(null);
    expect(renderToString(await FriendSparesPage({ params: params() }))).toContain(plain(friendShareCopy.empty.downTitle(named("Colin"))));
    m.loadFriendSpareList.mockResolvedValue({ pods: ["Thursday pod"], lines: [] });
    expect(renderToString(await FriendSparesPage({ params: params() }))).toContain(plain(p.spares.emptyTitle("Colin")));
  });

  describe("the open tiles (friend decks call 6)", () => {
    const ID = "11111111-1111-4111-8111-111111111111";

    it("draws the read-only /decks tile: the art band's identity, the count alone, no status, the whole tile a press", async () => {
      m.loadFriendDecks.mockResolvedValue([{ ...DECK, id: ID }]);
      render(await FriendDecksPage({ params: params() }));
      const tile = screen.getByTestId("friend-deck");
      const press = within(tile).getByRole("link");
      expect(press.getAttribute("href")).toBe(`/friends/${COLIN.publicId}/decks/${ID}`);
      expect(press.getAttribute("aria-label")).toBe("Thopter Factory, Sai, Master Thopterist, Blue, 99 cards");
      expect(press.className).toContain("ph-no-capture");
      expect(within(tile).getByRole("heading", { level: 3, hidden: true }).querySelector(".ph-no-capture")?.textContent).toBe("Thopter Factory");
      expect(tile.textContent).toContain("99 cards");
      expect(tile.textContent).not.toMatch(/To buy|99 \/ 99/);
      expect(screen.getByText(p.decks.line)).toBeTruthy();
    });

    it("keeps the colour alone when the deck is named for its commander", async () => {
      m.loadFriendDecks.mockResolvedValue([{ ...DECK, id: ID, name: named("Sai") }]);
      render(await FriendDecksPage({ params: params() }));
      const tile = screen.getByTestId("friend-deck");
      expect(tile.textContent).not.toContain("Sai, Master Thopterist");
      expect(within(tile).getByRole("link").getAttribute("aria-label")).toBe("Sai, Blue, 99 cards");
      expect(within(tile).getByRole("link").className).toContain("ph-no-capture");
    });

    it("defers the art of every tile after the first four", async () => {
      m.loadFriendDecks.mockResolvedValue(Array.from({ length: 6 }, (_, i) => ({ ...DECK, id: `${ID.slice(0, -1)}${i}`, name: named(`Deck ${i}`), artCropUri: `https://crop/${i}.jpg` })));
      const html = renderToString(await FriendDecksPage({ params: params() }));
      for (let i = 0; i < 4; i++) expect(html).toContain(`https://crop/${i}.jpg`);
      for (let i = 4; i < 6; i++) expect(html).not.toContain(`https://crop/${i}.jpg`);
    });

    it("rewords the empty tab's body: a deck shared shows with its whole list", async () => {
      m.loadFriendDecks.mockResolvedValue([]);
      expect(renderToString(await FriendDecksPage({ params: params() }))).toContain(plain(p.decks.emptyBody(named("Colin"))));
    });
  });

  it("is not found for a friend whose decks cannot be read for the reader", async () => {
    m.loadFriendDecks.mockResolvedValue(null);
    await expect(FriendDecksPage({ params: params() })).rejects.toThrow("NOT_FOUND");
  });
});

describe("a friend's page tour, as the layout mounts it (walkthroughs PR F)", () => {
  beforeEach(() => {
    m.loadFriendSpareList.mockResolvedValue({ pods: [], lines: [SPARE], wishlist: true });
    m.loadFriendDecks.mockResolvedValue([DECK]);
  });
  const mount = async () => {
    renderToString(await FriendPageLayout({ children: null, params: params() }));
    return m.tourProps.mock.calls.at(-1)?.[0] as { due: boolean; catchUp: string | null; has: Record<string, boolean> } | undefined;
  };

  it("owes the tour on the first friend's page, with no catch-up, and reads the reader's own marks", async () => {
    const props = await mount();
    expect(props).toMatchObject({ due: true, catchUp: null, has: { decks: true, spares: true, wishlistEmpty: false } });
    expect(m.readPageTours).toHaveBeenCalledWith("user_viewer");
  });

  it("plays the Decks catch-up first when both are owed, one per open (decision 24)", async () => {
    m.readPageTours.mockResolvedValue(SEEN({ friendPage: SPENT }));
    expect(await mount()).toMatchObject({ due: false, catchUp: "friendDecks" });
  });

  it("plays the Spares catch-up once Decks is spent", async () => {
    m.readPageTours.mockResolvedValue(SEEN({ friendPage: SPENT, friendDecks: SPENT }));
    expect(await mount()).toMatchObject({ catchUp: "friendSpares" });
  });

  it("never owes a catch-up for a tab at 0: no decks plays Spares, and nothing with neither", async () => {
    m.readPageTours.mockResolvedValue(SEEN({ friendPage: SPENT }));
    m.loadFriendDecks.mockResolvedValue([]);
    expect(await mount()).toMatchObject({ catchUp: "friendSpares", has: { decks: false } });
    m.loadFriendSpareList.mockResolvedValue({ pods: [], lines: [], wishlist: true });
    expect(await mount()).toMatchObject({ catchUp: null, has: { decks: false, spares: false } });
  });

  it("plays nothing once both catch-ups are spent", async () => {
    m.readPageTours.mockResolvedValue(SEEN({ friendPage: SPENT, friendDecks: SPENT, friendSpares: SPENT }));
    expect(await mount()).toMatchObject({ due: false, catchUp: null });
  });

  it("mounts no tour when the marks cannot be read, and reports it, rather than failing the page", async () => {
    const boom = new Error("read failed");
    m.readPageTours.mockRejectedValue(boom);
    const html = renderToString(await FriendPageLayout({ children: <p>tab</p>, params: params() }));
    expect(html).toContain("<p>tab</p>");
    expect(m.tourProps).not.toHaveBeenCalled();
    expect(m.captureServerError).toHaveBeenCalledWith("friend-page.page-tours-read", boom);
  });
});

describe("FriendHead's way back (FromDeck D4)", () => {
  const head = <FriendHead friend={COLIN} nowMs={Date.parse("2026-10-15T12:00:00Z")} />;

  it("names the place a trade came from while the Spares tab is mounted, and the plain Friends after it leaves", () => {
    const back = { href: "/decks/11111111-1111-4111-8111-111111111111", label: "Thopter Factory" };
    const { rerender } = render(<FriendBackProvider>{head}<FriendBackFrom back={back} /></FriendBackProvider>);
    const link = screen.getByTestId("friend-head-back");
    expect(link.textContent).toBe(`${tradeCopy.from.back}${tradeCopy.from.backAria} Thopter Factory`);
    expect(link.getAttribute("href")).toBe(back.href);
    rerender(<FriendBackProvider>{head}</FriendBackProvider>);
    expect(screen.getByTestId("friend-head-back").textContent).toBe(p.back);
    expect(screen.getByTestId("friend-head-back").getAttribute("href")).toBe("/friends");
  });

  it("draws the plain Friends when the tab has no origin, or with no provider at all", () => {
    const { unmount } = render(<FriendBackProvider>{head}<FriendBackFrom back={null} /></FriendBackProvider>);
    expect(screen.getByTestId("friend-head-back").getAttribute("href")).toBe("/friends");
    unmount();
    render(head);
    expect(screen.getByTestId("friend-head-back").textContent).toBe(p.back);
  });
});

describe("FriendHead and the wishlist tab", () => {
  const draw = (lines = [LINE]) => render(
    <>
      <FriendHead friend={COLIN} nowMs={Date.parse("2026-10-15T12:00:00Z")} />
      <FriendWishlist name={COLIN.displayName} friendPublicId={COLIN.publicId} lines={lines} haves={[]} trade={null} />
    </>,
  );

  it("draws the board's head: back link, name and since, with no commander in the line (the face carries it)", () => {
    draw();
    expect(screen.getByRole("link", { name: p.back }).getAttribute("href")).toBe("/friends");
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Colin");
    expect(screen.getByText("Friend since Oct 2")).toBeTruthy();
    expect(screen.queryByText(/Sai, Master Thopterist/)).toBeNull();
    expect(screen.getByRole("button", { name: plain(socialCopy.friends.menuAria(named("Colin"))) }).classList.contains("ph-no-capture")).toBe(true);
  });

  it("heads the wishlist with its count, and captions a tile `wants N`, never an owned count", () => {
    draw();
    const head = screen.getByRole("heading", { level: 2 });
    expect(head.textContent).toBe(`${plain(p.head(named("Colin")))}1`);
    expect(head.querySelector(".ph-no-capture")).not.toBeNull();
    const tile = screen.getByRole("listitem");
    expect(within(tile).getByText("Rhystic Study")).toBeTruthy();
    expect(within(tile).getByTestId("wishlist-tile-caption").textContent).toBe("wants 2");
    expect(tile.textContent).not.toMatch(/have|owned|collected/);
  });

  it("opens card details from a press on a tile, view only with no stepper", () => {
    draw();
    const tile = screen.getByRole("listitem");
    fireEvent.click(within(tile).getByRole("button", { name: "View details for Rhystic Study, wants 2" }));
    expect(m.openCard).toHaveBeenCalledWith(LINE.oracleId, [{ oracleId: LINE.oracleId, name: "Rhystic Study", imageUri: LINE.imageUri }]);
    // The Wishlist tab's own face, and nothing to change a count with.
    expect(within(tile).queryByRole("button", { name: /want one/i })).toBeNull();
    expect(within(tile).getAllByRole("button")).toHaveLength(1);
  });

  it("draws the empty state with no tiles", () => {
    draw([]);
    expect(screen.getByText(plain(p.emptyTitle(named("Colin")))).closest(".ph-no-capture")).not.toBeNull();
    expect(screen.getByText(plain(p.emptyBody(named("Colin")))).closest(".ph-no-capture")).not.toBeNull();
    expect(screen.queryByRole("listitem")).toBeNull();
    expect(screen.getByRole("heading", { level: 2 }).textContent).toContain("0");
  });

  it("leaves for /friends once the removal lands", async () => {
    m.unfriendAction.mockResolvedValue({ ok: true });
    draw();
    fireEvent.click(screen.getByRole("button", { name: plain(socialCopy.friends.menuAria(named("Colin"))) }));
    fireEvent.click(screen.getByRole("button", { name: socialCopy.friends.remove }));
    await act(async () => { fireEvent.click(screen.getAllByRole("button", { name: socialCopy.friends.removeConfirm }).at(-1)!); });
    expect(m.unfriendAction).toHaveBeenCalledWith(COLIN.publicId);
    expect(m.replace).toHaveBeenCalledWith("/friends");
  });

  it("treats a friend already gone (notFriend) as removed: it leaves for /friends with no failure toast", async () => {
    m.unfriendAction.mockResolvedValue({ ok: false, reason: "notFriend" });
    draw();
    fireEvent.click(screen.getByRole("button", { name: plain(socialCopy.friends.menuAria(named("Colin"))) }));
    fireEvent.click(screen.getByRole("button", { name: socialCopy.friends.remove }));
    await act(async () => { fireEvent.click(screen.getAllByRole("button", { name: socialCopy.friends.removeConfirm }).at(-1)!); });
    expect(m.unfriendAction).toHaveBeenCalledWith(COLIN.publicId);
    expect(m.replace).toHaveBeenCalledWith("/friends");
    expect(screen.queryByText(socialCopy.friends.removeFailed)).toBeNull();
  });

  it("stays, with the list's toast, when the removal fails", async () => {
    m.unfriendAction.mockRejectedValue(new Error("down"));
    draw();
    fireEvent.click(screen.getByRole("button", { name: plain(socialCopy.friends.menuAria(named("Colin"))) }));
    fireEvent.click(screen.getByRole("button", { name: socialCopy.friends.remove }));
    await act(async () => { fireEvent.click(screen.getAllByRole("button", { name: socialCopy.friends.removeConfirm }).at(-1)!); });
    expect(m.replace).not.toHaveBeenCalled();
    expect(screen.getByText(socialCopy.friends.removeFailed)).toBeTruthy();
  });

  it("opens an offered card from a ?spare= written in upper case, never calling it gone", async () => {
    m.loadPrices.mockResolvedValue({ prices: new Map(), newestAsOf: null });
    m.catalogCardName.mockReset();
    const page = await FriendSparesPage({ params: params(), searchParams: Promise.resolve({ spare: SPARE.oracleId.toUpperCase() }) });
    expect(m.catalogCardName).not.toHaveBeenCalled();
    expect((page as { props: { asks: { spare: string } } }).props.asks.spare).toBe(SPARE.oracleId);
  });

  it("hands the tab the way back a trade from a deck or All shopping came by, resolved for the reader", async () => {
    m.loadPrices.mockResolvedValue({ prices: new Map(), newestAsOf: null });
    m.resolveTradeBack.mockResolvedValueOnce({ href: "/decks/shopping", label: tradeCopy.from.shopping });
    const page = await FriendSparesPage({ params: params(), searchParams: Promise.resolve({ from: "shopping" }) });
    expect(m.resolveTradeBack).toHaveBeenLastCalledWith("user_viewer", "shopping", COLIN.publicId);
    expect((page as { props: { back: unknown } }).props.back).toEqual({ href: "/decks/shopping", label: tradeCopy.from.shopping });
    // A failed read draws the plain way back, never an error page.
    m.resolveTradeBack.mockRejectedValueOnce(new Error("db"));
    const plainBack = await FriendSparesPage({ params: params(), searchParams: Promise.resolve({ from: "shopping" }) });
    expect((plainBack as { props: { back: unknown } }).props.back).toBeNull();
  });

  it("hands the tab the reader's own decks and what each needs, for the deck line and the wanted boxes", async () => {
    m.loadPrices.mockResolvedValue({ prices: new Map(), newestAsOf: null });
    const deck = { id: "22222222-2222-4222-8222-222222222222", name: "Elves" };
    const need = { byCard: { [SPARE.oracleId]: [deck] }, decks: [deck] };
    m.loadDecksNeeding.mockResolvedValueOnce(need);
    const page = await FriendSparesPage({ params: params(), searchParams: Promise.resolve({}) });
    expect(m.loadDecksNeeding).toHaveBeenLastCalledWith("user_viewer");
    expect((page as { props: { decks: unknown } }).props.decks).toEqual(need);
  });

  it("prices the spare's buy tag at the reader's store", async () => {
    m.loadPrices.mockResolvedValue({ prices: new Map(), newestAsOf: null });
    m.readerStoreForPage.mockResolvedValueOnce("tcgplayer");
    await FriendSparesPage({ params: params(), searchParams: Promise.resolve({}) });
    expect(m.loadPrices.mock.calls.at(-1)?.[3]).toBe("tcgplayer");
  });
});
