// A friend's Spares tab with spare requests on (signature card calls 8 and 9; handoff `design_handoff_the99_avatar`,
// board Spares): the line's suffix, a tile press opening the spares-only modal with the page's friend first and the
// wishlist kicker, the tile's count line carrying THIS friend's ask, the `?spare=` landing (open on a card still
// offered, the toast and no modal on one gone, the parameter stripped through `mirrorUrl`), and SparesSheet's two new
// props with their defaults unchanged. Off (`asks` absent), the tab is as shipped.
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { notLegalSpoken } from "../../lib/cards/not-legal";
import { deckNoticesCopy } from "../../lib/copy/notices";
import type { AskStateLine } from "../../lib/social/spare-requests";
import type { FriendSpareList } from "../../lib/social/spares";
import { socialCopy, spareCopy, sparesSearchCopy } from "../../lib/copy/social";
import { CardDetailProvider } from "../cards/card-detail-provider";
import type { DecksNeeding } from "../../lib/decks/deck-need";
import { FriendSparesTab, type FriendSparesAsks } from "./friend-spares-tab";
import { parseSpareParams } from "../../lib/social/spare-browse";
import { SparesSheet } from "./spare-markers";
import { named } from "../../lib/person-name/mint";
import { plain } from "../../lib/person-name/testing";
import { tradeCopy } from "../../lib/copy/trades";
import { friendShareCopy } from "../../lib/copy/friend-share";
import type { TabTrades } from "./trades-on-tab";
import type { TradeListRow } from "../../lib/social/trade-reads";

const m = vi.hoisted(() => ({ mirrorUrl: vi.fn(), refresh: vi.fn(), ask: vi.fn(), askShare: vi.fn(), presses: vi.fn(), openSheet: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: m.refresh, push: vi.fn(), replace: vi.fn() }) }));
vi.mock("../../lib/url/mirror", () => ({ mirrorUrl: m.mirrorUrl }));
vi.mock("../../app/friends/actions", () => ({ askFriendToShareSparesAction: m.askShare }));
vi.mock("../../app/friends/spare-actions", () => ({ askSpareAction: m.ask, askInsteadAction: vi.fn() }));
vi.mock("../../app/friends/trade-actions", () => ({
  proposeTradeAction: vi.fn(), counterTradeAction: vi.fn(), reviseTradeAction: vi.fn(), answerTradeAction: vi.fn(),
  withdrawTradeAction: vi.fn(), rescindTradeAction: vi.fn(), markTradedAction: vi.fn(), clearTradeAction: vi.fn(), openTradeAction: vi.fn(),
  tradePressesAction: m.presses, openTradeSheetAction: m.openSheet,
}));

const p = socialCopy.friendPage.spares;
const GHALTA = "00000000-0000-4000-8000-0000000000c1";
const SAI = "00000000-0000-4000-8000-0000000000c2";
const GONE = "00000000-0000-4000-8000-0000000000c9";
const COLIN = { publicId: "00000000-0000-4000-8000-000000000002", displayName: "Colin", commander: null };
const SPARES: FriendSpareList = {
  pods: [named("Thursday pod")],
  friend: { ...COLIN, displayName: named("Colin"), pods: [named("Thursday pod")] },
  direct: false,
  wishlist: true,
  lines: [
    { oracleId: GHALTA, name: "Fixture Card", imageUri: null, typeLine: "Creature", colorIdentity: ["G"], spare: 1, committed: 0, committedToReader: 0, onWishlist: true },
    { oracleId: SAI, name: "Sai, Master Thopterist", imageUri: null, typeLine: "Creature", colorIdentity: ["U"], spare: 2, committed: 0, committedToReader: 0, onWishlist: false },
  ],
};
const friend = (name: string, publicId: string) => ({ publicId, displayName: named(name), commander: null, pods: [named("Cube night")] });
// Ana holds more spares than Colin, so the shipped order would put her first.
const READ = [
  { oracleId: GHALTA, friend: friend("Ana", "p-ana"), spare: 3 },
  { oracleId: GHALTA, friend: { ...COLIN, displayName: named("Colin"), pods: [named("Thursday pod")] }, spare: 1 },
];
const ask = (oracleId: string, holder: string, state: AskStateLine["state"]): AskStateLine => ({
  id: `req-${oracleId}-${holder}`, oracleId, holder: { publicId: holder, displayName: named(holder) }, state,
  daysLeft: state === "open" ? 12 : null, createdAt: "2026-10-20T00:00:00Z", answeredAt: null,
});

const fetchMock = vi.fn();
let asks: AskStateLine[] = [];
let tradeMarks: { oracleId: string; friendPublicId: string; tradeId: string; state: "open" | "accepted" }[] = [];
let read: typeof READ = READ;
beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
  fetchMock.mockImplementation(async (url: string) =>
    url.startsWith("/api/spare-requests")
      ? { ok: true, json: async () => ({ asks, trades: tradeMarks }) }
      : { ok: true, json: async () => ({ spares: read }) });
  m.mirrorUrl.mockReset();
  m.ask.mockReset();
  m.presses.mockReset();
  m.presses.mockResolvedValue({});
  m.openSheet.mockReset();
  // A read that never lands: the press is asserted at the call, the sheet is not drawn here.
  m.openSheet.mockReturnValue(new Promise(() => {}));
  m.ask.mockResolvedValue({ ok: true, id: "req-new" });
  asks = [];
  tradeMarks = [];
  read = READ;
  window.history.replaceState(null, "", "/friends/x");
});
afterEach(async () => {
  cleanup();
  vi.unstubAllGlobals();
  // A sheet's close goes back through history (the dialog's own entry); let that POP land here, before the next test
  // sets its address, or it restores an earlier test's `?spare=` into the next one.
  await new Promise((r) => setTimeout(r, 0));
});

const AS_OF = new Date("2026-10-26T00:00:00Z");
// Ghalta is priced (the page's `loadPrices`); Sai has no row, so its tag stays bare.
const PRICES = { [GHALTA]: { cents: 210, foilCents: null, etchedCents: null, asOf: AS_OF } } as unknown as FriendSparesAsks["prices"];
const SHARE = { friend: { ...COLIN, displayName: named("Colin") }, myAskAt: null, nowMs: Date.parse("2026-11-28T12:00:00Z") };
const ON = (extra: Partial<FriendSparesAsks> = {}): FriendSparesAsks => ({
  friend: COLIN, spare: null, goneName: null, prices: PRICES, newestAsOf: AS_OF, ...extra,
});
async function mount(a: FriendSparesAsks | undefined, query = "") {
  await act(async () => {
    render(<FriendSparesTab name="Colin" spares={SPARES} share={SHARE} asks={a} {...(query ? { initial: parseSpareParams(new URLSearchParams(query)) } : {})} />);
  });
}

describe("the tab, spare requests on", () => {
  it("adds the press sentence to the line", async () => {
    await mount(ON());
    expect(document.body.textContent).toContain(`${plain(friendShareCopy.empty.line(false, SPARES.pods)!)}${p.pressToAsk}`);
  });

  it("opens the card's modal on a tile press: the page's friend first, the wishlist kicker, the tile ringed", async () => {
    await mount(ON());
    const press = screen.getAllByTestId("spare-tile-press")[0];
    await act(async () => { fireEvent.click(press); });
    const dialog = within(screen.getByRole("dialog"));
    expect(dialog.getByText(p.onWishlist)).toBeTruthy();
    expect(dialog.queryByText(spareCopy.replacing)).toBeNull();
    // The buy tag carries the card's price, as on the board ("buy $2.10").
    expect(dialog.getByText("$2.10")).toBeTruthy();
    const rows = dialog.getAllByTestId("friend-spare");
    expect(rows.map((r) => r.getAttribute("data-friend"))).toEqual([COLIN.publicId, "p-ana"]);
    expect(press.getAttribute("aria-expanded")).toBe("true");
    expect(press.className).toMatch(/(^|\s)outline-2(\s|$)/);
    expect(press.className).toMatch(/outline-offset-\[3px\]/);
  });

  it("puts focus on the pressed tile before the sheet opens, so ✕ returns there (Safari does not focus a press)", async () => {
    await mount(ON());
    const press = screen.getAllByTestId("spare-tile-press")[0];
    (document.activeElement as HTMLElement | null)?.blur();
    await act(async () => { fireEvent.click(press); });
    await act(async () => { fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: /close/i })); });
    expect(document.activeElement).toBe(press);
  });

  it("sends an Ask from the tab as standalone, for no deck", async () => {
    await mount(ON());
    await act(async () => { fireEvent.click(screen.getAllByTestId("spare-tile-press")[0]); });
    const dialog = within(screen.getByRole("dialog"));
    await act(async () => { fireEvent.click(dialog.getAllByRole("button", { name: /^Ask/ })[0]); });
    expect(m.ask).toHaveBeenCalledWith(expect.objectContaining({ oracleId: GHALTA, deckId: null, standalone: true }));
  });

  it("reads a card's spares only when its sheet opens, and once a visit", async () => {
    const sparesReads = () => fetchMock.mock.calls.map(([u]) => String(u)).filter((u) => u.startsWith("/api/friend-spares"));
    await mount(ON());
    expect(sparesReads()).toEqual([]);
    const press = screen.getAllByTestId("spare-tile-press")[0];
    await act(async () => { fireEvent.click(press); });
    expect(sparesReads()).toHaveLength(1);
    expect(sparesReads()[0]).toContain(GHALTA);
    expect(sparesReads()[0]).not.toContain(SAI);
    await act(async () => { fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: /close/i })); });
    await act(async () => { fireEvent.click(press); });
    expect(sparesReads()).toHaveLength(1);
  });

  it("draws what the read returned, not the page's offer, once a read for the card lands empty", async () => {
    read = [];
    await mount(ON());
    await act(async () => { fireEvent.click(screen.getAllByTestId("spare-tile-press")[0]); });
    expect(within(screen.getByRole("dialog")).queryAllByTestId("friend-spare")).toHaveLength(0);
  });

  it("draws no kicker on a card not on the reader's wishlist", async () => {
    await mount(ON());
    await act(async () => { fireEvent.click(screen.getAllByTestId("spare-tile-press")[1]); });
    const dialog = within(screen.getByRole("dialog"));
    expect(dialog.queryByText(p.onWishlist)).toBeNull();
    expect(dialog.queryByText(spareCopy.replacing)).toBeNull();
    // No price row: the bare tag, no figure.
    expect(dialog.queryByText(/\$\d/)).toBeNull();
  });

  it("draws ✓ Accepted on a tile whose card sits in a live accepted trade with THIS friend, and not for another friend's trade or an open one", async () => {
    tradeMarks = [
      { oracleId: SAI, friendPublicId: COLIN.publicId, tradeId: "t1", state: "accepted" },
      { oracleId: GHALTA, friendPublicId: COLIN.publicId, tradeId: "t2", state: "open" },
    ];
    await mount(ON());
    const accepted = screen.getAllByTestId("spare-ask");
    expect(accepted.map((a) => [a.dataset.ask, a.textContent])).toEqual([["accepted", `✓${p.chipYours}`]]);
    cleanup();
    tradeMarks = [{ oracleId: SAI, friendPublicId: "p-ana", tradeId: "t3", state: "accepted" }];
    await mount(ON());
    expect(screen.queryByTestId("spare-ask")).toBeNull();
  });

  it("puts THIS friend's ask in the count chip's place: Asked, ✓ Accepted, and the count for another friend's ask", async () => {
    asks = [ask(GHALTA, COLIN.publicId, "open"), ask(SAI, COLIN.publicId, "yes")];
    await mount(ON());
    expect(screen.queryByTestId("spare-count")).toBeNull();
    const [ghalta, sai] = screen.getAllByTestId("spare-ask");
    expect([ghalta.dataset.ask, ghalta.textContent]).toEqual(["requested", p.chipAsked]);
    expect([sai.dataset.ask, sai.textContent]).toEqual(["accepted", `✓${p.chipYours}`]);
    expect(sai.className).toMatch(/whitespace-nowrap/);
    cleanup();
    asks = [ask(GHALTA, "p-ana", "open")];
    await mount(ON());
    expect(screen.getAllByTestId("spare-count")[0].textContent).toBe(p.count(1));
  });
});

describe("the ?spare= landing", () => {
  it("opens a card still offered, its tile ringed and focused, and strips the parameter", async () => {
    window.history.replaceState(null, "", `/friends/x?spare=${SAI}`);
    await mount(ON({ spare: SAI }));
    const dialog = within(screen.getByRole("dialog"));
    expect(dialog.getByText("Sai, Master Thopterist")).toBeTruthy();
    const press = screen.getAllByTestId("spare-tile-press")[1];
    expect(press.getAttribute("aria-expanded")).toBe("true");
    expect(press.className).toMatch(/(^|\s)outline-2(\s|$)/);
    // Focused before the modal opened, so ✕ hands focus back to the tile.
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: spareCopy.close })); });
    expect(document.activeElement).toBe(press);
    expect(m.mirrorUrl).toHaveBeenCalledTimes(1);
    const stripped = new URL(String(m.mirrorUrl.mock.calls[0][0]));
    expect([stripped.pathname, stripped.search]).toEqual(["/friends/x", ""]);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("draws the toast and no modal for a spare gone since, and strips the parameter", async () => {
    window.history.replaceState(null, "", `/friends/x?spare=${GONE}`);
    await mount(ON({ spare: GONE, goneName: "Fixture Card" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByText(plain(p.gone("Colin", "Fixture Card")))).toBeTruthy();
    expect(m.mirrorUrl).toHaveBeenCalledTimes(1);
    expect(new URL(String(m.mirrorUrl.mock.calls[0][0])).searchParams.has("spare")).toBe(false);
  });
});

describe("a remount after the landing", () => {
  it("neither reopens the sheet nor replays the toast once ?spare= has left the address", async () => {
    await mount(ON({ spare: SAI }));
    expect(screen.queryByRole("dialog")).toBeNull();
    cleanup();
    await mount(ON({ spare: GONE, goneName: "Fixture Card" }));
    expect(screen.queryByText(plain(p.gone("Colin", "Fixture Card")))).toBeNull();
    expect(m.mirrorUrl).not.toHaveBeenCalled();
  });
});

describe("the tab, spare requests off", () => {
  it("is as shipped: the line alone, a tile opens card details, no ask on the count line, ?spare= ignored", async () => {
    window.history.replaceState(null, "", `/friends/x?spare=${SAI}`);
    await mount(undefined);
    expect(screen.getByText(plain(friendShareCopy.empty.line(false, SPARES.pods)!))).toBeTruthy();
    expect(screen.queryByTestId("spare-tile-press")).toBeNull();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.queryByTestId("spare-count")).toBeNull();
    expect(m.mirrorUrl).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("SparesSheet's kicker and first", () => {
  const CARD = { oracleId: GHALTA, name: "Fixture Card", printedName: null, layout: null, imageUri: null, price: null };
  async function sheet(props: { kicker?: string | null; first?: string }) {
    await act(async () => {
      render(
        <CardDetailProvider fetchCard={vi.fn().mockResolvedValue(null)}>
          <SparesSheet card={CARD} spares={READ} newestAsOf={null} onClose={() => {}} {...props} />
        </CardDetailProvider>,
      );
    });
    return within(screen.getByRole("dialog"));
  }
  it("keeps the shipped kicker and order by default", async () => {
    const d = await sheet({});
    expect(d.getByText(spareCopy.replacing)).toBeTruthy();
    expect(d.getAllByTestId("friend-spare").map((r) => r.textContent)).toEqual([expect.stringContaining("Ana"), expect.stringContaining("Colin")]);
  });
  it("draws the given kicker, none for null, and lists `first` first", async () => {
    let d = await sheet({ kicker: "Fixture kicker", first: COLIN.publicId });
    expect(d.getByText("Fixture kicker")).toBeTruthy();
    expect(d.getAllByTestId("friend-spare").map((r) => r.textContent)).toEqual([expect.stringContaining("Colin"), expect.stringContaining("Ana")]);
    cleanup();
    d = await sheet({ kicker: null });
    expect(d.queryByText(spareCopy.replacing)).toBeNull();
  });
});

// Friend trades, PR 6 (boards Spares S0/S4, Ask S1).
const LATH = "00000000-0000-4000-8000-0000000000d1";
const yours = (onWishlist: boolean) => ({ oracleId: LATH, name: "Lathliss", imageUri: null, typeLine: "Creature", colorIdentity: ["R"], spare: 1, committed: 0, committedToReader: 0, onWishlist });
const tradeRow = (status: TradeListRow["status"]) => ({
  id: `t-${status}`, friend: { ...COLIN, displayName: named("Colin") }, status, theirs: ["Fixture Card"], yours: ["Lathliss"],
  row: { state: status === "accepted" ? "accepted" : status === "open" ? "offered" : status, waitsOnYou: false, byYou: true },
  theirImage: null, yourImage: null, goneName: null, daysLeft: 10, createdAt: AS_OF, at: AS_OF,
}) as unknown as TradeListRow;
const TRADES = (extra: Partial<TabTrades> = {}): TabTrades => ({
  friend: { ...COLIN, displayName: named("Colin") }, rows: [], held: false, yours: [yours(true)], sharing: true, offered: {}, promised: {}, asked: {}, prices: {} as TabTrades["prices"],
  landing: null, now: AS_OF, ...extra,
});

describe("the Wanted call-out", () => {
  it("draws both directions, the switch and its key, and the Trade press on the they-want row", async () => {
    await mount(ON({ trades: TRADES() }));
    const callout = within(screen.getByTestId("wanted-callout"));
    expect(callout.getByText(plain(tradeCopy.callout.youWantTitle(named("Colin"), 1)))).toBeTruthy();
    expect(callout.getByText(plain(tradeCopy.callout.theyWantTitle(named("Colin"), 1)))).toBeTruthy();
    expect(callout.getByRole("button", { name: tradeCopy.sheet.press })).toBeTruthy();
    expect(callout.getByRole("radiogroup", { name: tradeCopy.callout.filterAria })).toBeTruthy();
    expect(screen.getByTestId("wanted-key").textContent).toContain(tradeCopy.callout.keyWish);
    expect(document.body.textContent).toContain(p.pressToAskOrTrade);
  });

  it("You want writes both wanted reasons to the address", async () => {
    await mount(ON({ trades: TRADES() }));
    await act(async () => { fireEvent.click(screen.getByRole("radio", { name: new RegExp(`^${tradeCopy.callout.filterWant}`) })); });
    const url = new URL(String(m.mirrorUrl.mock.calls.at(-1)?.[0]));
    expect(url.searchParams.get("wanted")).toBe("wishlist,deck");
  });

  it("chooses neither segment while the Filters panel's Wanted holds one reason alone", async () => {
    await mount(ON({ trades: TRADES() }), "wanted=wishlist");
    const radios = within(screen.getByTestId("wanted-callout")).getAllByRole("radio");
    expect(radios.map((r) => r.getAttribute("aria-checked"))).toEqual(["false", "false"]);
  });

  it("draws Asked in the trade picker on a card asked for on the tab since the page read (the ask revalidates nothing)", async () => {
    await mount(ON({ trades: TRADES() }));
    await act(async () => { fireEvent.click(screen.getAllByTestId("spare-tile-press")[0]); });
    const colins = screen.getAllByTestId("friend-spare-ask").find((b) => b.getAttribute("aria-label")?.includes("Colin"))!;
    await act(async () => { fireEvent.click(colins); });
    expect(m.ask).toHaveBeenCalledWith(expect.objectContaining({ friendPublicId: COLIN.publicId, oracleId: GHALTA }));
    await act(async () => { fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: /close/i })); });
    await act(async () => { fireEvent.click(within(screen.getByTestId("wanted-callout")).getByRole("button", { name: tradeCopy.sheet.press })); });
    const tile = screen.getAllByTestId("trade-pick-tile").find((el) => el.querySelector("[data-ask=requested]"));
    expect(tile?.textContent).toContain("Fixture Card");
  });

  it("drops the Trade press while a trade is live or an offer is held", async () => {
    await mount(ON({ trades: TRADES({ rows: [tradeRow("accepted")] }) }));
    expect(within(screen.getByTestId("wanted-callout")).queryByRole("button", { name: tradeCopy.sheet.press })).toBeNull();
    cleanup();
    await mount(ON({ trades: TRADES({ held: true }) }));
    expect(within(screen.getByTestId("wanted-callout")).queryByRole("button", { name: tradeCopy.sheet.press })).toBeNull();
  });

  it("leaves out a card every copy of which a Yes already committed, while its tile stays on the tab", async () => {
    const committed: FriendSpareList = { ...SPARES, lines: SPARES.lines.map((l) => (l.oracleId === GHALTA ? { ...l, committed: 1 } : l)) };
    await act(async () => { render(<FriendSparesTab name="Colin" spares={committed} share={SHARE} asks={ON({ trades: TRADES() })} />); });
    const callout = within(screen.getByTestId("wanted-callout"));
    expect(callout.queryByText(plain(tradeCopy.callout.youWantTitle(named("Colin"), 1)))).toBeNull();
    expect(callout.getByText(plain(tradeCopy.callout.theyWantTitle(named("Colin"), 1)))).toBeTruthy();
    expect(screen.getAllByTestId("spare-tile-press")).toHaveLength(2);
  });

  it("draws the none row when neither side wants a spare, with no switch", async () => {
    const none: FriendSpareList = { ...SPARES, lines: SPARES.lines.map((l) => ({ ...l, onWishlist: false })) };
    await act(async () => { render(<FriendSparesTab name="Colin" spares={none} share={SHARE} asks={ON({ trades: TRADES({ yours: [yours(false)] }) })} />); });
    const callout = within(screen.getByTestId("wanted-callout"));
    expect(callout.getByText(tradeCopy.callout.noneTitle)).toBeTruthy();
    expect(callout.queryByRole("radiogroup")).toBeNull();
    expect(screen.queryByTestId("wanted-key")).toBeNull();
  });

  it("puts the Trade press on the you-want row when that row is the last one drawn", async () => {
    await mount(ON({ trades: TRADES({ yours: [yours(false)] }) }));
    const callout = within(screen.getByTestId("wanted-callout"));
    expect(callout.queryByText(plain(tradeCopy.callout.theyWantTitle(named("Colin"), 1)))).toBeNull();
    expect(callout.getByRole("button", { name: tradeCopy.sheet.press })).toBeTruthy();
  });

  it("keys the reader's Asked and Accepted chips while a tile draws one, with no switch", async () => {
    const none: FriendSpareList = { ...SPARES, lines: SPARES.lines.map((l) => ({ ...l, onWishlist: false })) };
    asks = [ask(GHALTA, COLIN.publicId, "open"), ask(SAI, COLIN.publicId, "yes")];
    await act(async () => { render(<FriendSparesTab name="Colin" spares={none} share={SHARE} asks={ON({ trades: TRADES({ yours: [yours(false)] }) })} />); });
    const key = await screen.findByTestId("wanted-key");
    expect(key.textContent).toContain(tradeCopy.callout.keyAsked);
    expect(key.textContent).toContain(tradeCopy.callout.keyAccepted);
    expect(key.textContent).not.toContain(tradeCopy.callout.keyWish);
    expect(within(screen.getByTestId("wanted-callout")).queryByRole("radiogroup")).toBeNull();
  });
});

describe("the spares sheet's trade line (S1)", () => {
  it("names the reader's spares on the page friend's wishlist and the live trades, on the page friend's row only", async () => {
    await mount(ON({ trades: TRADES({ rows: [tradeRow("open"), tradeRow("declined")] }) }));
    await act(async () => { fireEvent.click(screen.getAllByTestId("spare-tile-press")[0]); });
    const dialog = within(screen.getByRole("dialog"));
    const lines = dialog.getAllByTestId("friend-spare-trade-line");
    expect(lines).toHaveLength(1);
    expect(lines[0].closest("li")?.getAttribute("data-friend")).toBe(COLIN.publicId);
    expect(lines[0].textContent).toBe(`${tradeCopy.wantsShort("Lathliss")}· ${tradeCopy.openCount(1)}`);
  });

  it("draws no line with nothing wanted and no live trade", async () => {
    await mount(ON({ trades: TRADES({ yours: [yours(false)] }) }));
    await act(async () => { fireEvent.click(screen.getAllByTestId("spare-tile-press")[0]); });
    expect(within(screen.getByRole("dialog")).queryByTestId("friend-spare-trade-line")).toBeNull();
  });
});

describe("Share my spares with a friend", () => {
  const e = friendShareCopy.empty;
  const NOW = Date.parse("2026-11-28T12:00:00Z");
  const share = (myAskAt: Date | null = null) => ({ friend: { ...COLIN, displayName: named("Colin") }, myAskAt, nowMs: NOW });
  async function mountShare(spares: FriendSpareList | null, s = share()) {
    await act(async () => { render(<FriendSparesTab name={named("Colin")} spares={spares} share={s} />); });
  }
  beforeEach(() => { m.askShare.mockReset(); m.refresh.mockReset(); });

  it("draws face down with Ask Colin to share when not shared, and the held press once asked", async () => {
    m.askShare.mockResolvedValue({ ok: true });
    await mountShare(null);
    const box = screen.getByTestId("friend-share-empty");
    expect(box.getAttribute("data-state")).toBe("down");
    expect(within(box).getByText(plain(e.downTitle(named("Colin"))))).toBeTruthy();
    await act(async () => { fireEvent.click(screen.getByTestId("friend-share-ask")); });
    expect(m.askShare).toHaveBeenCalledWith(COLIN.publicId);
    expect(screen.getByTestId("friend-share-empty").getAttribute("data-state")).toBe("asked");
    expect((screen.getByTestId("friend-share-asked-press") as HTMLButtonElement).disabled).toBe(true);
  });

  it("holds the press for 14 days from the last ask, then offers it again", async () => {
    await mountShare(null, share(new Date("2026-11-20T12:00:00Z")));
    expect(screen.getByTestId("friend-share-empty").getAttribute("data-state")).toBe("asked");
    expect(screen.getByText(e.askAgain("Dec 4"))).toBeTruthy();
    cleanup();
    await mountShare(null, share(new Date("2026-11-13T12:00:00Z")));
    expect(screen.getByTestId("friend-share-empty").getAttribute("data-state")).toBe("down");
  });

  it("draws the server's date when it holds the ask, and redraws the page when the friend already shares", async () => {
    m.askShare.mockResolvedValueOnce({ ok: false, reason: "held", askedAt: "2026-11-26T09:00:00Z" });
    await mountShare(null);
    await act(async () => { fireEvent.click(screen.getByTestId("friend-share-ask")); });
    expect(screen.getByText(e.askAgain("Dec 10"))).toBeTruthy();
    cleanup();
    m.askShare.mockResolvedValueOnce({ ok: false, reason: "already" });
    await mountShare(null);
    await act(async () => { fireEvent.click(screen.getByTestId("friend-share-ask")); });
    expect(m.refresh).toHaveBeenCalled();
  });

  it("toasts a failed ask and keeps the press", async () => {
    m.askShare.mockRejectedValueOnce(new Error("down"));
    await mountShare(null);
    await act(async () => { fireEvent.click(screen.getByTestId("friend-share-ask")); });
    expect(screen.getByText(e.failed)).toBeTruthy();
    expect(screen.getByTestId("friend-share-empty").getAttribute("data-state")).toBe("down");
  });

  it("draws the dashed fan when shared with none spare, and the line naming a direct share", async () => {
    await mountShare({ ...SPARES, lines: [] });
    expect(screen.getByTestId("friend-share-empty").getAttribute("data-state")).toBe("open");
    cleanup();
    await mountShare({ ...SPARES, direct: true });
    expect(screen.getByText(plain(e.line(true, SPARES.pods)!))).toBeTruthy();
  });

  // PR C's must: "Shared with ." with no name never draws, whatever road the share takes.
  it.each([
    ["direct only", true, []],
    ["pods only", false, ["Thursday pod"]],
    ["both", true, ["Thursday pod"]],
    ["no road", false, []],
  ] as const)("names the road on the line, never a blank one: %s", async (_, direct, pods) => {
    await mountShare({ ...SPARES, direct, pods: pods.map((x) => named(x)) });
    const text = document.body.textContent ?? "";
    expect(text).not.toMatch(/Shared with \./);
    expect(text).not.toMatch(/^\s*Press one/m);
    const line = e.line(direct, pods.map((x) => named(x)));
    if (line) expect(text).toContain(plain(line));
  });
});

describe("the spares sheet's deck line and Trade on every friend's row (spare sheet decks R1)", () => {
  // Each name is its deck's id too.
  const withDecks = async (names: Record<string, string[]>, a: FriendSparesAsks = ON({ trades: TRADES() })) => {
    const byCard = Object.fromEntries(Object.entries(names).map(([id, l]) => [id, l.map((name) => ({ id: name, name }))]));
    await act(async () => {
      render(<FriendSparesTab name="Colin" spares={SPARES} share={SHARE} asks={a} decks={{ byCard, decks: Object.values(byCard).flat() }} />);
    });
  };
  const open = async () => { await act(async () => { fireEvent.click(screen.getAllByTestId("spare-tile-press")[0]); }); };

  it("draws the decks still short of the card, in the house list, under the sheet's card", async () => {
    await withDecks({ [GHALTA]: ["Lathliss", "Sai Storm", "Atraxa"] });
    await open();
    expect(within(screen.getByRole("dialog")).getByTestId("spares-sheet-decks").textContent).toBe(spareCopy.forDecks(["Lathliss", "Sai Storm", "Atraxa"]));
  });

  it("draws no line for a card no deck needs", async () => {
    await withDecks({ [SAI]: ["Lathliss"] });
    await open();
    expect(within(screen.getByRole("dialog")).queryByTestId("spares-sheet-decks")).toBeNull();
  });

  it("presses Trade on another friend's row through the host, and the page friend's row through the tab", async () => {
    m.presses.mockResolvedValue({ "p-ana": { held: false, wants: [], open: 0 } });
    await withDecks({});
    await open();
    const dialog = within(screen.getByRole("dialog"));
    const rows = await dialog.findAllByTestId("friend-spare");
    const ana = rows.find((r) => r.getAttribute("data-friend") === "p-ana")!;
    await act(async () => { fireEvent.click(within(ana).getByTestId("friend-spare-trade")); });
    expect(m.openSheet).toHaveBeenCalledWith("p-ana");
    // The page friend's facts come from the page, so the tab never asks for them.
    expect(m.presses.mock.calls.flat(2)).not.toContain(COLIN.publicId);
  });

  it("keeps the page friend's Trade on the tab's own sheet, not the host's", async () => {
    m.presses.mockResolvedValue({ "p-ana": { held: false, wants: [], open: 0 } });
    await withDecks({});
    await open();
    const rows = await within(screen.getByRole("dialog")).findAllByTestId("friend-spare");
    const colin = rows.find((r) => r.getAttribute("data-friend") === COLIN.publicId)!;
    await act(async () => { fireEvent.click(within(colin).getByTestId("friend-spare-trade")); });
    expect(m.openSheet).not.toHaveBeenCalled();
  });

  it("gives another friend's row no Trade while the press facts have not landed, or when the friend is not the reader's", async () => {
    await withDecks({});
    await open();
    const rows = await within(screen.getByRole("dialog")).findAllByTestId("friend-spare");
    const ana = rows.find((r) => r.getAttribute("data-friend") === "p-ana")!;
    expect(within(ana).queryByTestId("friend-spare-trade")).toBeNull();
  });

  it("wraps nothing with spare requests off: no Trade anywhere, no host call", async () => {
    await act(async () => { render(<FriendSparesTab name="Colin" spares={SPARES} share={SHARE} asks={undefined} />); });
    expect(m.presses).not.toHaveBeenCalled();
    expect(screen.queryByTestId("friend-spare-trade")).toBeNull();
  });
});

describe("the tab, a spare not legal in Commander (banned mark handoff, C4)", () => {
  it("leads the tile's chip row with the ! and says it after the card in the press", async () => {
    const lines = SPARES.lines.map((l, i) => (i === 0 ? { ...l, notLegal: true as const } : l));
    await act(async () => {
      render(<FriendSparesTab name="Colin" spares={{ ...SPARES, lines }} share={SHARE} asks={ON()} />);
    });
    const tiles = screen.getAllByTestId("spare-tile");
    const marked = tiles.find((t) => t.querySelector("[data-testid='not-legal-mark']"));
    expect(marked).toBeTruthy();
    expect(screen.getAllByTestId("not-legal-mark")).toHaveLength(1);
    const press = marked!.querySelector("[data-testid='spare-tile-press']")!;
    expect(press.getAttribute("aria-label")).toContain(`Fixture Card, ${deckNoticesCopy.card.spoken}`);
  });
});

describe("the tab, spare requests off, a spare not legal in Commander", () => {
  it("draws the ! on the plain tile too and says it after the card", async () => {
    const lines = SPARES.lines.map((l, i) => (i === 0 ? { ...l, notLegal: true as const } : l));
    await act(async () => {
      render(<FriendSparesTab name="Colin" spares={{ ...SPARES, lines }} share={SHARE} />);
    });
    expect(screen.getAllByTestId("not-legal-mark")).toHaveLength(1);
    expect(screen.getAllByRole("button").some((b) => (b.getAttribute("aria-label") ?? "").includes(`Fixture Card${notLegalSpoken(true)}`))).toBe(true);
  });
});

describe("the wanted boxes (spares by deck addendum)", () => {
  const ELVES = { id: "00000000-0000-4000-8000-0000000000d1", name: "Elves" };
  const WIZARDS = { id: "00000000-0000-4000-8000-0000000000d2", name: "Wizards" };
  const PLAIN = "00000000-0000-4000-8000-0000000000c3";
  const [ghalta, sai] = SPARES.lines;
  // Ghalta: added by hand, and Elves needs it. Sai: both decks need it, not on the wishlist. Plain: nothing wants it.
  const LINES = [
    { ...ghalta, wish: { source: "hand" as const, addedAt: "2026-12-01T00:00:00.000Z", deckIds: [] } },
    sai,
    { ...sai, oracleId: PLAIN, name: "Unwanted Card" },
  ];
  const DECKS: DecksNeeding = { byCard: { [GHALTA]: [ELVES], [SAI]: [ELVES, WIZARDS] }, decks: [ELVES, WIZARDS] };
  const draw = async (query: string, { decks = DECKS, lines = LINES, a = ON({ trades: TRADES() }) } = {}) => {
    await act(async () => {
      render(<FriendSparesTab name="Colin" spares={{ ...SPARES, lines }} share={SHARE} asks={a} decks={decks} initial={parseSpareParams(new URLSearchParams(query))} />);
    });
  };
  const boxes = () => screen.queryAllByTestId("spare-box").map((b) => ({ title: within(b).getByRole("heading").textContent, tiles: within(b).queryAllByTestId("spare-tile").length }));
  const titled = (t: string) => screen.getAllByTestId("spare-box").find((b) => within(b).getByRole("heading").textContent!.includes(t))!;
  beforeEach(() => window.localStorage.clear());

  it("draws the reader's own cards first, then each deck's, a card in every box that wants it", async () => {
    await draw("wanted=wishlist,deck");
    expect(boxes()).toEqual([
      { title: expect.stringContaining(sparesSearchCopy.wanted.added), tiles: 1 },
      { title: expect.stringContaining("For Elves"), tiles: 2 },
      { title: expect.stringContaining("For Wizards"), tiles: 1 },
    ]);
    expect(within(titled("Elves")).getByRole("link").getAttribute("href")).toBe(`/decks/${ELVES.id}`);
  });

  it("marks only the other decks inside a box, and leaves the wanted marks out of the key", async () => {
    await draw("wanted=wishlist,deck");
    expect(within(titled("Elves")).getAllByTestId("spare-other-decks").map((c) => c.textContent)).toEqual([tradeCopy.chipOtherDecks(1)]);
    expect(screen.queryByTestId("spare-on-wishlist")).toBeNull();
    expect(screen.queryByTestId("wanted-key")?.textContent ?? "").not.toContain(tradeCopy.callout.keyWish);
  });

  it("draws the plain grid with Wanted off, and when no deck wants any of the friend's spares", async () => {
    await draw("");
    expect(screen.queryAllByTestId("spare-box")).toEqual([]);
    expect(screen.getAllByTestId("spare-tile")).toHaveLength(3);
    cleanup();
    await draw("wanted=wishlist,deck", { decks: { byCard: {}, decks: [ELVES] } });
    expect(screen.queryAllByTestId("spare-box")).toEqual([]);
    expect(screen.getAllByTestId("spare-tile")).toHaveLength(1);
  });

  it("keeps the first box alone when a search leaves no deck's card", async () => {
    const own = { ...ghalta, oracleId: PLAIN, name: "Own Pick", wish: { source: "hand" as const, addedAt: "2026-12-02T00:00:00.000Z", deckIds: [] } };
    await draw("wanted=wishlist,deck&q=own", { lines: [...LINES.slice(0, 2), own] });
    expect(boxes().map((b) => b.title)).toEqual([expect.stringContaining(sparesSearchCopy.wanted.added)]);
  });

  it("draws the decks' boxes alone for A deck needs it", async () => {
    await draw("wanted=deck");
    expect(boxes().map((b) => b.title)).toEqual([expect.stringContaining("For Elves"), expect.stringContaining("For Wizards")]);
  });

  it("folds a box and remembers it on this browser", async () => {
    await draw("wanted=wishlist,deck");
    await act(async () => { fireEvent.click(within(titled("Elves")).getByTestId("wishlist-box-fold")); });
    expect(within(titled("Elves")).queryAllByTestId("spare-tile")).toEqual([]);
    cleanup();
    await draw("wanted=wishlist,deck");
    expect(within(titled("Elves")).queryAllByTestId("spare-tile")).toEqual([]);
    expect(within(titled("Wizards")).getAllByTestId("spare-tile")).toHaveLength(1);
  });

  it("rings only the pressed tile of a card in two boxes", async () => {
    await draw("wanted=wishlist,deck");
    const inWizards = within(titled("Wizards")).getByTestId("spare-tile-press");
    await act(async () => { fireEvent.click(inWizards); });
    expect(screen.getAllByTestId("spare-tile-press").filter((t) => t.hasAttribute("data-open"))).toEqual([inWizards]);
  });

  it("rings the card's first tile when the pressed one leaves with its box, and focuses it on close", async () => {
    const tab = (lines: FriendSpareList["lines"]) => (
      <FriendSparesTab name="Colin" spares={{ ...SPARES, lines }} share={SHARE} asks={a} decks={DECKS} initial={parseSpareParams(new URLSearchParams("wanted=wishlist,deck"))} />
    );
    const a = ON({ trades: TRADES() });
    let view!: ReturnType<typeof render>;
    await act(async () => { view = render(tab(LINES)); });
    await act(async () => { fireEvent.click(within(titled(sparesSearchCopy.wanted.added)).getByTestId("spare-tile-press")); });
    // The card comes off the wishlist from its details, and the page refreshes under the sheet.
    await act(async () => { view.rerender(tab(LINES.map((l) => (l.oracleId === GHALTA ? { ...l, onWishlist: false, wish: undefined } : l)))); });
    const open = screen.getAllByTestId("spare-tile-press").filter((t) => t.hasAttribute("data-open"));
    expect(open).toHaveLength(1);
    expect(titled("Elves").contains(open[0]!)).toBe(true);
    await act(async () => { fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: /close/i })); });
    expect(document.activeElement).toBe(open[0]);
  });

  it("reads Newest in the boxes, last added first, and Wanted first in the plain grid", async () => {
    const wish = (day: string) => ({ source: "hand" as const, addedAt: `2026-12-${day}T00:00:00.000Z`, deckIds: [] });
    const lines = [
      { ...ghalta, name: "Aged Card", wish: wish("01") },
      { ...ghalta, oracleId: PLAIN, name: "Newer Card", wish: wish("05") },
      sai,
    ];
    await draw("wanted=wishlist,deck", { lines });
    expect(within(titled(sparesSearchCopy.wanted.added)).getAllByTestId("spare-tile").map((t) => t.getAttribute("data-card"))).toEqual([PLAIN, GHALTA]);
    expect(document.body.textContent).toContain(sparesSearchCopy.sort.newest);
    cleanup();
    await draw("", { lines });
    expect(document.body.textContent).not.toContain(sparesSearchCopy.sort.newest);
  });

  it("says the other deck when it wants the card without being short of it", async () => {
    const commander = { ...ghalta, wish: { source: "deck" as const, addedAt: "2026-12-01T00:00:00.000Z", deckIds: [WIZARDS.id] } };
    await draw("wanted=wishlist,deck", { lines: [commander] });
    expect(within(titled("Elves")).getByTestId("spare-tile-press").getAttribute("aria-label")).toContain(tradeCopy.chipOtherDecks(1));
  });
});
