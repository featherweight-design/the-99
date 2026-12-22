// The trade picker draws a card a Yes already promised as promised, never hides it (addendum-promised C1–C6).
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { tradeCopy as t } from "../../lib/copy/trades";
import { socialCopy } from "../../lib/copy/social";
import { named } from "../../lib/person-name/mint";
import { plain } from "../../lib/person-name/testing";
import type { FriendSpareLine } from "../../lib/social/spares";
import type { PromisedTo } from "../../lib/social/trade-reads";
import { TradeSheet, type TradeOpen } from "./trade-sheet";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));
vi.mock("../shell/pending-reporter", () => ({ PendingReporter: () => null }));
vi.mock("./spare-answer", () => ({ useSpareToast: () => ({ fail: vi.fn(), show: vi.fn() }) }));
vi.mock("../../app/friends/trade-actions", () => ({
  answerTradeAction: vi.fn(), counterTradeAction: vi.fn(), markTradedAction: vi.fn(), openTradeAction: vi.fn(),
  proposeTradeAction: vi.fn(), rescindTradeAction: vi.fn(), reviseTradeAction: vi.fn(), withdrawTradeAction: vi.fn(),
}));

afterEach(cleanup);

const COLIN = { publicId: "6b6b8d7c-2f4e-4b1a-9a3e-1c2d3e4f5a6b", displayName: named("Colin"), commander: null };
const ASH = { publicId: "7b6b8d7c-2f4e-4b1a-9a3e-1c2d3e4f5a6b", displayName: named("Ash"), commander: null };
const ORGANIC = "0b6b8d7c-2f4e-4b1a-9a3e-1c2d3e4f5a6b";
const SOL = "1b6b8d7c-2f4e-4b1a-9a3e-1c2d3e4f5a6b";
const LATH = "3b6b8d7c-2f4e-4b1a-9a3e-1c2d3e4f5a6b";

const line = (oracleId: string, name: string, over: Partial<FriendSpareLine> & { deckNeed?: number } = {}): FriendSpareLine & { deckNeed?: number } => ({
  oracleId, name, imageUri: null, typeLine: "Sorcery", colorIdentity: [], spare: 1, committed: 0, committedToReader: 0, onWishlist: false, ...over,
});
const PROMISE: PromisedTo = { requestId: "9b6b8d7c-2f4e-4b1a-9a3e-1c2d3e4f5a6b", friend: ASH, at: "2026-11-26T18:00:00.000Z" };

function sheet({ theirs = [], yours = [], promised = {}, asked = {}, open = { kind: "new" } as TradeOpen, onClose = () => {} }: {
  theirs?: (FriendSpareLine & { deckNeed?: number; deckNames?: readonly string[] })[]; yours?: FriendSpareLine[]; promised?: Record<string, PromisedTo[]>; asked?: Record<string, number>;
  open?: TradeOpen; onClose?: () => void;
}) {
  return render(
    <TradeSheet friend={COLIN} open={open} held={false} theirSpares={theirs.map((l) => ({ deckNeed: 0, deckNames: [], decks: [], ...l }))} yourSpares={yours} offered={{}} promised={promised} asked={asked}
      prices={{ store: "manapool", cents: {}, dated: null } as never} onClose={onClose} onOpen={() => {}} />,
  );
}
const tile = (name: string) => screen.getAllByTestId("trade-pick-tile").find((el) => el.textContent?.includes(name))!;
const toYours = () => fireEvent.click(screen.getByTestId("trade-pick-you"));

describe("the friend's side", () => {
  it("draws Promised in Add's place for a card another friend's Yes holds, says no one, and adds nothing on a press", () => {
    sheet({ theirs: [line(ORGANIC, "Organic Extinction", { committed: 1 }), line(SOL, "Sol Ring")] });
    const card = tile("Organic Extinction");
    expect(within(card).queryByTestId("trade-pick-press")).toBeNull();
    const label = within(card).getByTestId("trade-pick-promised");
    expect(label.textContent).toContain(t.promised);
    expect(label.textContent).toContain(t.promisedAria.theirs("Organic Extinction"));
    expect(label.textContent).not.toContain("Ash");
    expect(within(card).queryByTestId("trade-chip-offered")).toBeNull();
    fireEvent.click(label);
    expect(within(tile("Sol Ring")).getByTestId("trade-pick-press").getAttribute("aria-pressed")).toBe("false");
  });

  it("reads Accepted when the friend's Yes went to the reader", () => {
    sheet({ theirs: [line(ORGANIC, "Organic Extinction", { committed: 1, committedToReader: 1 })] });
    const label = within(tile("Organic Extinction")).getByTestId("trade-pick-promised");
    expect(label.textContent).toContain(socialCopy.friendPage.spares.chipYours);
    expect(plain(label.textContent ?? "")).toContain(plain(t.agreedAria("Organic Extinction", COLIN.displayName)));
  });

  it("draws Accepted left of a hugging wanted chip on a part-agreed card, and says it in Add's name", () => {
    sheet({ theirs: [line(ORGANIC, "Organic Extinction", { spare: 3, committed: 1, committedToReader: 1, deckNeed: 1 })] });
    const chips = within(tile("Organic Extinction")).getByTestId("trade-pick-chips");
    expect(chips.getAttribute("aria-hidden")).toBe("true");
    const [ask, wanted] = Array.from(chips.children) as HTMLElement[];
    expect([ask.dataset.testid, ask.dataset.ask, wanted.dataset.testid]).toEqual(["spare-ask", "accepted", "spare-deck-need"]);
    expect(ask.className).toMatch(/flex-1/);
    expect(wanted.className).toMatch(/flex-none/);
    const press = within(tile("Organic Extinction")).getByTestId("trade-pick-press");
    expect(press.getAttribute("aria-label")).toBe(`${t.addFreeAria("Organic Extinction", 2, 3, undefined, t.wantedWhy.deck)} ${plain(t.agreedPartAria(COLIN.displayName, 1))}`);
    expect(press.className).toMatch(/ph-no-capture/);
  });

  it("draws Asked for an open ask of the reader's, over Accepted, with the free count unchanged", () => {
    sheet({ theirs: [line(ORGANIC, "Organic Extinction", { spare: 3, committed: 1, committedToReader: 1 })], asked: { [ORGANIC]: 2 } });
    const chips = within(tile("Organic Extinction")).getByTestId("trade-pick-chips");
    expect(Array.from(chips.children).map((c) => (c as HTMLElement).dataset.ask)).toEqual(["requested"]);
    const press = within(tile("Organic Extinction")).getByTestId("trade-pick-press");
    expect(within(press).getByTestId("trade-pick-free").textContent).toBe(t.free(2));
    expect(press.getAttribute("aria-label")).toContain(plain(t.askedAria(COLIN.displayName, 2)));
  });

  it("ends Add's own sentence before the ask's when nothing wants the card", () => {
    sheet({ theirs: [line(ORGANIC, "Organic Extinction")], asked: { [ORGANIC]: 1 } });
    const press = within(tile("Organic Extinction")).getByTestId("trade-pick-press");
    expect(press.getAttribute("aria-label")).toBe(`${t.addAria("Organic Extinction")}. ${plain(t.askedAria(COLIN.displayName, 1))}`);
  });

  it("keys Asked and Accepted only while a tile shows them", () => {
    sheet({ theirs: [line(ORGANIC, "Organic Extinction", { spare: 3, committed: 1, committedToReader: 1 })] });
    const key = screen.getByTestId("trade-pick-key");
    expect(key.textContent).toContain(t.callout.keyAccepted);
    expect(key.textContent).not.toContain(t.callout.keyAsked);
    cleanup();
    sheet({ theirs: [line(ORGANIC, "Organic Extinction")] });
    expect(screen.queryByTestId("trade-pick-key")).toBeNull();
  });

  it("draws no ask chip on a card every copy of which is agreed", () => {
    sheet({ theirs: [line(ORGANIC, "Organic Extinction", { committed: 1, committedToReader: 1 })], asked: { [ORGANIC]: 1 } });
    expect(within(tile("Organic Extinction")).queryByTestId("spare-ask")).toBeNull();
  });

  it("keeps Add on a part-promised card with the copies still free", () => {
    sheet({ theirs: [line(ORGANIC, "Organic Extinction", { spare: 3, committed: 1 })] });
    const press = within(tile("Organic Extinction")).getByTestId("trade-pick-press");
    expect(within(press).getByTestId("trade-pick-free").textContent).toBe(t.free(2));
    expect(press.getAttribute("aria-label")).toBe(t.addFreeAria("Organic Extinction", 2, 3));
    fireEvent.click(press);
    expect(press.getAttribute("aria-pressed")).toBe("true");
    expect(within(press).queryByTestId("trade-pick-free")).toBeNull();
  });
});

describe("wanted cards on the friend's side", () => {
  const WISH = { onWishlist: true, deckNeed: 0 };
  it("draws the Wishlist chip, the A deck chip and none, and says how many are listed", () => {
    sheet({ theirs: [line(SOL, "Sol Ring", WISH), line(LATH, "Lathril", { deckNeed: 2 }), line(ORGANIC, "Organic Extinction")] });
    expect(within(tile("Sol Ring")).getByTestId("spare-on-wishlist").textContent).toBe(t.chipWishlist);
    expect(within(tile("Lathril")).getByTestId("spare-deck-need").textContent).toBe(t.chipDeck);
    expect(within(tile("Organic Extinction")).queryByTestId("spare-on-wishlist")).toBeNull();
    expect(within(tile("Organic Extinction")).queryByTestId("spare-deck-need")).toBeNull();
    expect(plain(screen.getByText(plain(t.youWantListed(COLIN.displayName, 2))).textContent ?? "")).toBe(plain(t.youWantListed(COLIN.displayName, 2)));
    expect(screen.getByTestId("trade-pick-key").textContent).toContain(t.callout.keyDeck);
  });

  it("says why in the press's label, and keeps the chip on a promised card without counting it", () => {
    sheet({ theirs: [line(SOL, "Sol Ring", WISH), line(LATH, "Lathril", { deckNeed: 1 }), line(ORGANIC, "Organic Extinction", { ...WISH, committed: 1 })] });
    expect(within(tile("Sol Ring")).getByTestId("trade-pick-press").getAttribute("aria-label")).toBe(t.addAria("Sol Ring", undefined, t.wantedWhy.wishlist));
    expect(within(tile("Lathril")).getByTestId("trade-pick-press").getAttribute("aria-label")).toBe(t.addAria("Lathril", undefined, t.wantedWhy.deck));
    const locked = tile("Organic Extinction");
    expect(within(locked).getByTestId("spare-on-wishlist")).toBeTruthy();
    expect(within(locked).getByTestId("trade-pick-promised").textContent).toContain(t.promisedAria.theirs("Organic Extinction", t.wantedWhy.wishlist));
    expect(screen.getByText(plain(t.youWantListed(COLIN.displayName, 2)))).toBeTruthy();
  });

  it("draws no chip, no key and today's line when nothing is wanted, and no friend chips on your side", () => {
    sheet({ theirs: [line(SOL, "Sol Ring")], yours: [line(LATH, "Lathril", { onWishlist: true })] });
    expect(screen.queryByTestId("spare-on-wishlist")).toBeNull();
    expect(screen.queryByTestId("trade-pick-key")).toBeNull();
    expect(screen.getByText(plain(t.pickTheirs(COLIN.displayName)))).toBeTruthy();
    toYours();
    expect(screen.queryByTestId("spare-on-wishlist")).toBeNull();
  });
});

describe("your side", () => {
  it("names who in a lock chip, keys the lock, and leaves the Wants count to what can still be added", () => {
    sheet({
      yours: [line(ORGANIC, "Organic Extinction", { committed: 1, onWishlist: true }), line(LATH, "Lathliss", { onWishlist: true })],
      promised: { [ORGANIC]: [PROMISE] },
    });
    toYours();
    const card = tile("Organic Extinction");
    const label = within(card).getByTestId("trade-pick-promised");
    expect(plain(label.textContent ?? "")).toContain(plain(t.promisedAria.yours("Organic Extinction", [ASH.displayName])));
    const chip = within(card).getByTestId("trade-chip-offered");
    expect(plain(chip.textContent ?? "")).toContain("Ash");
    expect(within(card).getByTestId("trade-chip-wants")).toBeTruthy();
    const key = screen.getByTestId("trade-pick-key");
    expect(key.textContent).toContain(t.key.promised);
    expect(key.textContent).toContain(t.key.wants);
    expect(plain(document.body.textContent ?? "")).toContain(plain(t.wantsListed(COLIN.displayName, 1)));
  });

  it("opens the promise popover: the Yes day, and Open › to the Of you tab, closing the sheet", () => {
    const onClose = vi.fn();
    sheet({ yours: [line(ORGANIC, "Organic Extinction", { committed: 1 })], promised: { [ORGANIC]: [PROMISE] }, onClose });
    toYours();
    fireEvent.click(within(tile("Organic Extinction")).getByTestId("trade-chip-offered"));
    const pop = screen.getByTestId("trade-offered-pop");
    expect(pop.getAttribute("aria-label")).toBe(t.promisedPop.title);
    const row = within(pop).getByTestId("trade-promised-row");
    expect(row.textContent).toContain(t.promisedPop.line("Nov 26"));
    const open = within(row).getByRole("link");
    expect(open.getAttribute("href")).toBe("/friends/requests?tab=ofYou");
    fireEvent.click(open);
    expect(onClose).toHaveBeenCalled();
  });

  it("keeps the ask-back's own Yes card in the trade and removable-proof, not Promised", () => {
    const open: TradeOpen = {
      kind: "askBack", fromRequestId: PROMISE.requestId, yes: { oracleId: ORGANIC, name: "Organic Extinction", imageUri: null },
    } as TradeOpen;
    sheet({ yours: [line(ORGANIC, "Organic Extinction", { committed: 1 })], promised: { [ORGANIC]: [PROMISE] }, open });
    toYours();
    const card = tile("Organic Extinction");
    expect(within(card).queryByTestId("trade-pick-promised")).toBeNull();
    expect(within(card).getByTestId("trade-pick-press").getAttribute("aria-pressed")).toBe("true");
  });
});

describe("the box's order while composing (addendum many-cards C3)", () => {
  it("draws the newest pick first", () => {
    sheet({ theirs: [line(ORGANIC, "Organic Extinction"), line(SOL, "Sol Ring"), line(LATH, "Lathril")] });
    fireEvent.click(within(tile("Sol Ring")).getByTestId("trade-pick-press"));
    fireEvent.click(within(tile("Lathril")).getByTestId("trade-pick-press"));
    const row = within(screen.getByTestId("trade-side-them")).getByTestId("trade-card-row");
    const names = within(row).getAllByTestId("trade-card").map((li) => within(li).getByRole("img").getAttribute("aria-label"));
    expect(names).toEqual(["Lathril", "Sol Ring"]);
  });
});

describe("the picker's side switch", () => {
  it("shows the other side from its first card when the list had gone under the pinned switch", () => {
    vi.stubGlobal("requestAnimationFrame", (f: FrameRequestCallback) => { f(0); return 1; });
    const into = vi.fn();
    const had = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = into;
    try {
      sheet({ theirs: [line(ORGANIC, "Organic Extinction")], yours: [line(SOL, "Sol Ring")] });
      const stack = screen.getByTestId("trade-pick-stack");
      stack.getBoundingClientRect = () => ({ top: 0, bottom: 100 }) as DOMRect;
      stack.nextElementSibling!.getBoundingClientRect = () => ({ top: -600, bottom: -600 }) as DOMRect;
      into.mockClear();
      toYours();
      expect(into.mock.instances).toEqual([stack.nextElementSibling]);
    } finally {
      Element.prototype.scrollIntoView = had;
      vi.unstubAllGlobals();
    }
  });
});
