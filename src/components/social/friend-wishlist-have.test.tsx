// You have it, 3b: a friend's Wishlist tab over the cards the reader can spare. The call-out and its filter, a press on a
// spare tile only, the sheet's Offer (one press, the mark moves, a refusal is the toast and the row stays), and nothing
// drawn when there is no spare.
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  offer: vi.fn(), answerSpare: vi.fn(), answerOffer: vi.fn(), open: vi.fn(), prime: vi.fn(), pending: null as string | null,
}));
vi.mock("./trade-sheet-host", () => ({
  TradeSheetHost: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  useTradeSheet: () => ({ open: m.open, prime: m.prime, pending: m.pending }),
}));
vi.mock("../../app/friends/spare-actions", () => ({ offerSpareAction: m.offer, answerSpareAction: m.answerSpare, answerOfferAction: m.answerOffer }));
vi.mock("../shell/pending-reporter", () => ({ PendingReporter: () => null }));
vi.mock("../cards/card-detail-provider", () => ({
  CardDetailProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  cardDetailCopy: { triggerAria: (name: string) => `View details for ${name}` },
  CardDetailTrigger: ({ name, ariaLabel, children }: { name: string; ariaLabel?: string; children: React.ReactNode }) => (
    <button type="button" aria-label={ariaLabel ?? name}>{children}</button>
  ),
}));

import { FriendWishlist } from "./friend-wishlist";
import { haveItCopy as h, spareCopy } from "../../lib/copy/social";
import { named } from "../../lib/person-name/mint";
import { tradeCopy } from "../../lib/copy/trades";
import type { HaveItCard } from "../../lib/social/spare-offers";
import type { WishlistTradeFacts } from "../../lib/social/trade-reads";

const COLIN = named("Colin");
const line = (id: string, name: string) => ({ oracleId: id, quantity: 1, name, imageUri: null, layout: "normal", backImageUri: null });
const LINES = [line("a", "Rhystic Study"), line("b", "Sol Ring")];
const HAVE: HaveItCard = { oracleId: "a", spare: 2, mark: null, requestId: null, daysLeft: null, copies: null } as HaveItCard;
const FREE: WishlistTradeFacts = { held: false, open: 0, yoursLive: {} };
const draw = (haves: HaveItCard[] = [HAVE], trade: WishlistTradeFacts | null = null) =>
  render(<FriendWishlist name={COLIN} friendPublicId="pub-1" lines={LINES} haves={haves} trade={trade} />);

beforeEach(() => {
  m.offer.mockReset(); m.answerSpare.mockReset(); m.answerOffer.mockReset(); m.open.mockReset(); m.prime.mockReset(); m.pending = null;
});
afterEach(cleanup);

describe("You have it on a friend's wishlist", () => {
  it("draws nothing extra when the reader has no spare", () => {
    draw([]);
    expect(screen.queryByTestId("have-callout")).toBeNull();
    expect(screen.queryByTestId("have-press")).toBeNull();
  });

  it("draws the call-out and a press on the spare tile only", () => {
    draw();
    expect(screen.getByTestId("have-callout").textContent).toContain(h.callout.title(1));
    expect(screen.getAllByTestId("have-press")).toHaveLength(1);
    expect(screen.getByTestId("have-press").getAttribute("aria-label")).toBe(h.aria("Rhystic Study"));
  });

  it("the filter narrows the tiles to the spare cards and back", () => {
    draw();
    const tiles = () => screen.getAllByRole("button", { name: /View details for/ }).length;
    expect(tiles()).toBe(2);
    fireEvent.click(screen.getByRole("radio", { name: /You can spare/ }));
    expect(tiles()).toBe(1);
    fireEvent.click(screen.getByRole("radio", { name: /All/ }));
    expect(tiles()).toBe(2);
  });

  it("Offer is one press: the row reads Offered and the press carries the mark", async () => {
    m.offer.mockResolvedValue({ ok: true, id: "req-1" });
    draw();
    fireEvent.click(screen.getByTestId("have-press"));
    const sheet = screen.getByTestId("have-sheet");
    await act(async () => { fireEvent.click(within(sheet).getByTestId("have-offer")); });
    expect(m.offer).toHaveBeenCalledWith({ friendPublicId: "pub-1", oracleId: "a" });
    await waitFor(() => expect(screen.getByTestId("have-offered")).toBeTruthy());
    expect(screen.getByTestId("have-press").getAttribute("aria-label")).toBe(h.markAria(h.aria("Rhystic Study"), "offered"));
  });

  it("a refused Offer leaves the row as it was", async () => {
    m.offer.mockResolvedValue({ ok: false, reason: "asked" });
    draw();
    fireEvent.click(screen.getByTestId("have-press"));
    await act(async () => { fireEvent.click(screen.getByTestId("have-offer")); });
    expect(screen.queryByTestId("have-offered")).toBeNull();
    expect(screen.getByTestId("have-offer")).toBeTruthy();
    // The refusal is a line under the row, in the sheet (W1), never a toast over it.
    expect(within(screen.getByTestId("have-sheet")).getByRole("alert").textContent).toContain(spareCopy.request.failed);
    expect(screen.getAllByRole("alert")).toHaveLength(1);
  });

  it("an open ask from the friend carries Yes and No, and a yes reads Accepted", async () => {
    m.answerSpare.mockResolvedValue({ ok: true });
    draw([{ ...HAVE, mark: "asked", requestId: "req-2", daysLeft: 9, copies: 1 } as HaveItCard]);
    fireEvent.click(screen.getByTestId("have-press"));
    expect(screen.getByRole("dialog").textContent).toContain("Colin asked for 1");
    await act(async () => { fireEvent.click(screen.getByTestId("spare-yes")); });
    expect(m.answerSpare).toHaveBeenCalledWith("req-2", "yes");
    await waitFor(() => expect(screen.getByTestId("have-accepted")).toBeTruthy());
  });
  it("a Yes draws Accepted at the press, before the reply, and a refusal puts the ask back", async () => {
    let settle: (v: { ok: boolean }) => void = () => {};
    m.answerSpare.mockReturnValue(new Promise((r) => { settle = r; }));
    draw([{ ...HAVE, mark: "asked", requestId: "req-3", daysLeft: 9, copies: 1 } as HaveItCard]);
    fireEvent.click(screen.getByTestId("have-press"));
    await act(async () => { fireEvent.click(screen.getByTestId("spare-yes")); });
    expect(screen.getByTestId("have-accepted")).toBeTruthy();
    await act(async () => { settle({ ok: false }); });
    expect(screen.queryByTestId("have-accepted")).toBeNull();
  });

  describe("a spare under the reader's threshold (You have it R2)", () => {
    const UNDER: HaveItCard = { oracleId: "b", spare: 1, mark: null, requestId: null, daysLeft: null, copies: null, under: 3 };

    it("draws a muted press, keyed `under your threshold`, with its own aria", () => {
      draw([HAVE, UNDER]);
      const presses = screen.getAllByTestId("have-press");
      expect(presses).toHaveLength(2);
      expect(presses[1].getAttribute("aria-label")).toBe(h.under.aria("Sol Ring", 3));
      expect(screen.getAllByTestId("have-under-glyph").length).toBeGreaterThan(0);
      expect(screen.getByTestId("have-key").textContent).toContain(h.key.under);
      expect(screen.getByTestId("have-callout").textContent).toContain(h.under.more(1));
    });

    it("the filter counts and shows only the offerable spares", () => {
      draw([HAVE, UNDER]);
      expect(screen.getByRole("radio", { name: /You can spare/ }).textContent).toContain("1");
      fireEvent.click(screen.getByRole("radio", { name: /You can spare/ }));
      expect(screen.getAllByRole("button", { name: /View details for/ })).toHaveLength(1);
    });

    it("with only under-threshold spares the call-out says so and draws no filter", () => {
      draw([UNDER]);
      const c = screen.getByTestId("have-callout");
      expect(c.textContent).toContain(h.under.title(1));
      expect(c.textContent).toContain(h.under.body(3));
      expect(screen.queryByRole("radio")).toBeNull();
      expect(screen.getByTestId("have-key").textContent).not.toContain(h.key.spare);
    });

    it("the sheet explains the threshold, draws no Offer, and links to Settings › Spares", () => {
      draw([UNDER]);
      fireEvent.click(screen.getByTestId("have-press"));
      const sheet = screen.getByTestId("have-sheet");
      expect(within(sheet).queryByTestId("have-offer")).toBeNull();
      expect(sheet.textContent).toContain(h.under.sub(3));
      expect(within(sheet).getByTestId("have-foot").textContent).toContain(h.under.foot(3));
      const link = within(sheet).getByTestId("have-settings");
      expect(link.getAttribute("href")).toBe("/settings#settings-spares");
      expect(link.textContent).toContain(h.under.settings);
      expect(m.offer).not.toHaveBeenCalled();
    });
  });

  describe("Trade from the Wishlist tab (friend trades addendum, W1 and W2)", () => {
    it("W1: the call-out draws Trade, and a press opens the sheet on Your spares with no origin (in place)", () => {
      draw([HAVE], FREE);
      const callout = screen.getByTestId("have-callout");
      fireEvent.click(within(callout).getByRole("button", { name: tradeCopy.sheet.press }));
      expect(m.open).toHaveBeenCalledWith("pub-1", { kind: "new", side: "you" }, "new");
    });

    it("W1: a live trade turns the call-out's press into Propose another trade, held with its line while the reader's offer waits", () => {
      draw([HAVE], { ...FREE, held: true, open: 1 });
      const box = () => within(screen.getByTestId("have-callout"));
      expect(box().queryByRole("button", { name: tradeCopy.sheet.press })).toBeNull();
      expect((box().getByRole("button", { name: tradeCopy.proposeAnother }) as HTMLButtonElement).disabled).toBe(true);
      expect(box().getByText(tradeCopy.capLine)).toBeTruthy();
      cleanup();
      draw([HAVE], { ...FREE, open: 1 });
      expect(box().queryByRole("button", { name: tradeCopy.sheet.press })).toBeNull();
      expect(box().queryByText(tradeCopy.capLine)).toBeNull();
      fireEvent.click(box().getByRole("button", { name: tradeCopy.proposeAnother }));
      expect(m.open).toHaveBeenCalledWith("pub-1", { kind: "new", side: "you" }, "new");
    });

    it("Q1: spares all under the threshold get no Trade on the call-out, and a failed read draws the tab as shipped", () => {
      draw([{ ...HAVE, under: 3 } as HaveItCard], FREE);
      expect(within(screen.getByTestId("have-callout")).queryByRole("button", { name: tradeCopy.sheet.press })).toBeNull();
      cleanup();
      draw([HAVE], null);
      expect(within(screen.getByTestId("have-callout")).queryByRole("button", { name: tradeCopy.sheet.press })).toBeNull();
      expect(m.prime).not.toHaveBeenCalled();
    });

    it("the call-out body names no cards", () => {
      draw([HAVE], FREE);
      expect(screen.getByTestId("have-callout").textContent).toContain(h.callout.body);
      expect(screen.getByTestId("have-callout").textContent).not.toContain("Rhystic Study");
    });

    it("primes the sheet's read once on mount, only when a Trade press can draw", () => {
      const { rerender } = draw([HAVE], FREE);
      expect(m.prime).toHaveBeenCalledTimes(1);
      expect(m.prime).toHaveBeenCalledWith("pub-1");
      rerender(<FriendWishlist name={COLIN} friendPublicId="pub-1" lines={LINES} haves={[HAVE]} trade={FREE} />);
      expect(m.prime).toHaveBeenCalledTimes(1);
      cleanup();
      m.prime.mockClear();
      draw([HAVE], { ...FREE, held: true });
      draw([], FREE);
      expect(m.prime).not.toHaveBeenCalled();
    });

    it("W2: the sheet draws Trade beside Offer, and Trade closes it and opens the trade with the card on the reader's side", () => {
      draw([HAVE], FREE);
      fireEvent.click(screen.getByTestId("have-press"));
      const sheet = screen.getByTestId("have-sheet");
      const trade = within(sheet).getByTestId("have-trade");
      const offer = within(sheet).getByTestId("have-offer");
      expect(trade.compareDocumentPosition(offer) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      fireEvent.click(trade);
      expect(m.open).toHaveBeenCalledTimes(1);
      const [friend, open, key, opts] = m.open.mock.calls[0];
      expect([friend, open, key]).toEqual(["pub-1", { kind: "new", mine: "a" }, "have:a"]);
      expect(opts.from).toEqual({ kind: "wishlist", publicId: "pub-1" });
      expect(opts.label).toEqual({ text: tradeCopy.sheet.backHave, aria: tradeCopy.sheet.backHaveAria });
      expect(screen.queryByTestId("have-sheet")).toBeNull();
      act(() => opts.back());
      expect(screen.getByTestId("have-sheet")).toBeTruthy();
    });

    it("W2: while an offer waits the sheet reads Offer waiting and draws no Trade", () => {
      draw([{ ...HAVE, mark: "offered", requestId: "req-9", daysLeft: 9, copies: 1 } as HaveItCard], { ...FREE, held: true });
      fireEvent.click(screen.getByTestId("have-press"));
      const sheet = screen.getByTestId("have-sheet");
      expect(within(sheet).queryByTestId("have-trade")).toBeNull();
    });

    it("W2: a card in a live trade with this friend draws Open the trade, never Trade (Q9 only blocks THIS friend)", () => {
      draw([HAVE], { ...FREE, open: 1, yoursLive: { a: { oracleId: "a", friendPublicId: "pub-1", tradeId: "t1", state: "open" } } });
      fireEvent.click(screen.getByTestId("have-press"));
      const sheet = screen.getByTestId("have-sheet");
      expect(within(sheet).queryByTestId("have-trade")).toBeNull();
      expect(within(sheet).getByText(tradeCopy.sheet.openTrade)).toBeTruthy();
    });

    it("an unprimed press keeps the host's loading: Trade is busy and the others are disabled", () => {
      m.pending = "have:a";
      draw([HAVE], FREE);
      fireEvent.click(screen.getByTestId("have-press"));
      expect(screen.getByTestId("have-trade").getAttribute("aria-busy")).toBe("true");
    });
  });
});
