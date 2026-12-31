// The trade picker draws a card a Yes already promised as promised, never hides it (addendum-promised C1–C6).
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { tradeCopy as t } from "../../lib/copy/trades";
import { wishlistCopy } from "../../lib/copy/wishlist";
import { friendShareCopy } from "../../lib/copy/friend-share";
import { socialCopy, sparesSearchCopy } from "../../lib/copy/social";
import { named } from "../../lib/person-name/mint";
import { plain } from "../../lib/person-name/testing";
import type { FriendSpareLine } from "../../lib/social/spares";
import type { DeckRef } from "../../lib/decks/deck-need";
import type { TradePrint } from "../../lib/social/trade-print";
import type { PromisedTo, TradeListRow, TradeView } from "../../lib/social/trade-reads";
import { tradeKey } from "../../lib/social/trade-session";
import { keepRead, noteReader } from "../../lib/session/session-reads";
import { markTradedAction, openTradeAction, previewConfirmAction, proposeTradeAction, withdrawTradeAction } from "../../app/friends/trade-actions";
import { TradeConfirmHost } from "./trade-confirm";
import { TradeSheet, type TradeOpen } from "./trade-sheet";
import { shareSparesWithFriendAction } from "../../app/friends/actions";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));
vi.mock("../shell/pending-reporter", () => ({ PendingReporter: () => null }));
vi.mock("./spare-answer", () => ({ useSpareToast: () => ({ fail: vi.fn(), show: vi.fn() }), AnswerPresses: ({ extra }: { extra?: React.ReactNode }) => <>{extra}</> }));
vi.mock("../../app/friends/actions", () => ({ shareSparesWithFriendAction: vi.fn() }));
vi.mock("../../app/friends/trade-actions", () => ({
  answerTradeAction: vi.fn(), counterTradeAction: vi.fn(), markTradedAction: vi.fn(), openTradeAction: vi.fn(), previewConfirmAction: vi.fn(),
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

function sheet({ theirs = [], decks = [], yours = [], promised = {}, asked = {}, open = { kind: "new" } as TradeOpen, onClose = () => {}, onLeave, sharing, onShared }: {
  theirs?: (FriendSpareLine & { deckNeed?: number; deckNames?: readonly string[]; decks?: readonly DeckRef[] })[]; decks?: readonly DeckRef[]; yours?: FriendSpareLine[]; promised?: Record<string, PromisedTo[]>; asked?: Record<string, number>;
  open?: TradeOpen; onClose?: () => void; onLeave?: () => void; sharing?: boolean; onShared?: () => void | Promise<boolean>;
}) {
  return render(
    <TradeSheet friend={COLIN} open={open} held={false} theirSpares={theirs.map((l) => ({ deckNeed: 0, deckNames: [], decks: [], ...l }))} decks={decks} yourSpares={yours} offered={{}} promised={promised} asked={asked}
      prices={{ store: "manapool", cents: {}, dated: null } as never} onClose={onClose} onLeave={onLeave} onOpen={() => {}} sharing={sharing} onShared={onShared} />,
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

describe("the Wanted filter", () => {
  const [ELVES, WIZARDS]: DeckRef[] = [{ id: "d1", name: "Elves" }, { id: "d2", name: "Wizards" }];
  const HAND = { onWishlist: true, wish: { source: "hand" as const, addedAt: "2026-12-01T00:00:00.000Z", deckIds: [] } };
  const forDeck = wishlistCopy.page.groups.deck;
  const added = sparesSearchCopy.wanted.added;
  const theirs = [
    line(SOL, "Sol Ring", HAND),
    { ...line(LATH, "Lathril", { deckNeed: 1 }), decks: [ELVES] },
    line(ORGANIC, "Organic Extinction"),
  ];
  const names = () => screen.queryAllByTestId("trade-pick-tile").map((el) => ["Sol Ring", "Lathril", "Organic Extinction"].find((n) => el.textContent?.includes(n)));
  // A trigger with `triggerCount` names itself by its words and then its panel: "Wanted 2, Wanted options, collapsed".
  const WANTED = new RegExp(t.pick.wanted.panelAriaLabel);
  const trigger = () => within(screen.getByTestId("trade-pick-search")).getByRole("button", { name: WANTED });
  const options = () => screen.getAllByRole("option").map((o) => o.getAttribute("aria-label"));
  const pick = (code: string) => {
    if (screen.queryAllByRole("option").length === 0) fireEvent.click(trigger());
    fireEvent.click(screen.getAllByRole("option").find((o) => o.dataset.code === code)!);
  };
  const done = () => fireEvent.click(screen.getByRole("button", { name: t.pick.wanted.done }));
  const search = (value: string) => fireEvent.change(within(screen.getByTestId("trade-pick-search")).getByRole("searchbox"), { target: { value } });
  const chips = () => screen.queryByTestId("trade-pick-wanted-on");

  it("lists the hand-added cards, then each deck in the order given, and no deck with nothing here", () => {
    sheet({ theirs: [...theirs, { ...line("4b6b8d7c-2f4e-4b1a-9a3e-1c2d3e4f5a6b", "Both", HAND), decks: [ELVES] }], decks: [WIZARDS, ELVES] });
    fireEvent.click(trigger());
    expect(options()).toEqual([t.pick.wanted.optionAria(added, 2, false), t.pick.wanted.optionAria(forDeck("Elves"), 2, false)]);
  });

  it("narrows to any group that is on, names each in a chip and counts the cards", () => {
    sheet({ theirs, decks: [ELVES] });
    expect(chips()).toBeNull();
    pick("d1");
    expect(names()).toEqual(["Lathril"]);
    pick("hand");
    expect(names()).toEqual(["Sol Ring", "Lathril"]);
    done();
    expect(chips()?.textContent).toContain(added);
    expect(chips()?.textContent).toContain(forDeck("Elves"));
    expect(trigger().textContent).toContain(t.pick.wanted.triggerCount(2));
    expect(screen.getByTestId("trade-pick-result").textContent).toBe(sparesSearchCopy.result(2, 3));
    // "2 of them are ones you want, listed first" would say the count twice.
    expect(screen.queryByText(plain(t.youWantListed(COLIN.displayName, 2)))).toBeNull();
  });

  it("takes a group off at its chip and leaves focus on the filter", () => {
    sheet({ theirs, decks: [ELVES] });
    pick("d1");
    done();
    fireEvent.click(within(chips()!).getByRole("button"));
    expect(chips()).toBeNull();
    expect(names()).toHaveLength(3);
    expect(document.activeElement).toBe(trigger());
  });

  it("keeps a picked card it hides in the trade, and says so", () => {
    sheet({ theirs, decks: [ELVES] });
    fireEvent.click(within(tile("Organic Extinction")).getByTestId("trade-pick-press"));
    pick("d1");
    expect(screen.getByTestId("trade-pick-hidden").textContent).toBe(t.pick.hidden(["Organic Extinction"]));
    expect(within(screen.getByTestId("trade-side-them")).getAllByTestId("trade-card")).toHaveLength(1);
  });

  it("searches inside the groups, and Keep only search clears them alone", () => {
    sheet({ theirs, decks: [ELVES] });
    pick("d1");
    done();
    search("sol");
    expect(names()).toEqual([]);
    fireEvent.click(screen.getByTestId("trade-pick-keep-search"));
    expect(names()).toEqual(["Sol Ring"]);
    expect(chips()).toBeNull();
    search("nothing like this");
    expect(screen.queryByTestId("trade-pick-keep-search")).toBeNull();
  });

  it("offers one group on your side, the friend's wishlist, and keeps each side's own", () => {
    sheet({ theirs, decks: [ELVES], yours: [line(LATH, "Lathril", { onWishlist: true }), line(ORGANIC, "Organic Extinction")] });
    pick("d1");
    done();
    toYours();
    expect(chips()).toBeNull();
    expect(names()).toHaveLength(2);
    fireEvent.click(trigger());
    expect(options()).toEqual([t.pick.wanted.optionAria(t.pick.onTheirList, 1, false)]);
    pick("theirs");
    done();
    expect(names()).toEqual(["Lathril"]);
    fireEvent.click(screen.getByTestId("trade-pick-them"));
    expect(chips()?.textContent).toContain(forDeck("Elves"));
  });

  it("draws no filter on a side with nothing wanted", () => {
    sheet({ theirs: [line(SOL, "Sol Ring")], decks: [ELVES], yours: [line(LATH, "Lathril")] });
    // The control is there while a side has something wanted, so a missing one is not just a name this test got wrong.
    const none = () => within(screen.getByTestId("trade-pick-search")).queryByRole("button", { name: WANTED });
    expect(none()).toBeNull();
    toYours();
    expect(none()).toBeNull();
    cleanup();
    sheet({ theirs, decks: [ELVES] });
    expect(none()).not.toBeNull();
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
    const onLeave = vi.fn();
    sheet({ yours: [line(ORGANIC, "Organic Extinction", { committed: 1 })], promised: { [ORGANIC]: [PROMISE] }, onClose, onLeave });
    toYours();
    fireEvent.click(within(tile("Organic Extinction")).getByTestId("trade-chip-offered"));
    const pop = screen.getByTestId("trade-offered-pop");
    expect(pop.getAttribute("aria-label")).toBe(t.promisedPop.title);
    const row = within(pop).getByTestId("trade-promised-row");
    expect(row.textContent).toContain(t.promisedPop.line("Nov 26"));
    const open = within(row).getByRole("link");
    expect(open.getAttribute("href")).toBe("/friends/requests?tab=ofYou");
    fireEvent.click(open);
    expect(onLeave).toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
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

describe("your side while the friend cannot see your spares", () => {
  it("says so in place of No spares, with no count and nothing to search, and shares at one press", async () => {
    let answer!: (r: { ok: true }) => void;
    vi.mocked(shareSparesWithFriendAction).mockReturnValueOnce(new Promise((r) => { answer = r as typeof answer; }) as never);
    const onShared = vi.fn(async () => true);
    sheet({ sharing: false, onShared });
    expect(screen.getByTestId("trade-pick-search")).toBeTruthy();
    toYours();
    expect(screen.getByText(plain(t.empty.unsharedTitle(COLIN.displayName)))).toBeTruthy();
    expect(screen.queryByTestId("trade-pick-search")).toBeNull();
    expect(screen.getByTestId("trade-pick-you").textContent).not.toMatch(/\d/);
    const press = screen.getByTestId("trade-share-first");
    fireEvent.click(press);
    expect(press.getAttribute("aria-busy")).toBe("true");
    expect(press).toHaveAccessibleName(t.empty.unsharedBusy);
    fireEvent.click(press);
    expect(shareSparesWithFriendAction).toHaveBeenCalledTimes(1);
    expect(shareSparesWithFriendAction).toHaveBeenCalledWith(COLIN.publicId, true);
    answer({ ok: true });
    await waitFor(() => expect(onShared).toHaveBeenCalledTimes(1));
  });

  it("says when the share did not save, and lets it be pressed again", async () => {
    vi.mocked(shareSparesWithFriendAction).mockRejectedValueOnce(new Error("down"));
    sheet({ sharing: false });
    toYours();
    fireEvent.click(screen.getByTestId("trade-share-first"));
    await waitFor(() => expect(screen.getByText(friendShareCopy.box.failed)).toBeTruthy());
    expect(screen.getByTestId("trade-share-first").getAttribute("aria-busy")).not.toBe("true");
  });

  it("does not stay busy when the page's refresh brings no spares", async () => {
    vi.mocked(shareSparesWithFriendAction).mockResolvedValueOnce({ ok: true } as never);
    sheet({ sharing: false, onShared: () => undefined });
    toYours();
    fireEvent.click(screen.getByTestId("trade-share-first"));
    await waitFor(() => expect(screen.getByText(friendShareCopy.box.failed)).toBeTruthy());
  });

  it("still says there are no spares to a reader who shares and has none", () => {
    sheet({});
    toYours();
    expect(screen.getByText(t.empty.yoursTitle)).toBeTruthy();
    expect(screen.queryByTestId("trade-share-first")).toBeNull();
    expect(screen.getByTestId("trade-pick-search")).toBeTruthy();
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

describe("which printing goes on the trade (P1, P2)", () => {
  const print = (setCode: string, over: Partial<TradePrint> = {}): TradePrint => ({ key: `${setCode}|1|nonfoil`, setCode, setName: setCode.toUpperCase(), number: "1", finish: "nonfoil", imageUri: null, cents: 100, ...over });
  const add = (name: string) => fireEvent.click(within(tile(name)).getByTestId("trade-pick-press"));

  it("asks only for a card with more than one, and sends every printing on the offer", async () => {
    vi.mocked(proposeTradeAction).mockResolvedValue({ ok: false, reason: "not-spare" });
    sheet({ theirs: [line(ORGANIC, "Organic Extinction", { prints: [print("bro"), print("moc", { cents: 700 })] })], yours: [line(SOL, "Sol Ring", { prints: [print("cmm")] })] });
    expect(tile("Organic Extinction").textContent).toContain(t.printing.printings(2));
    add("Organic Extinction");
    expect(within(tile("Organic Extinction")).getByTestId("trade-pick-press").getAttribute("aria-pressed")).toBe("false");
    const chooser = screen.getByTestId("trade-print-chooser");
    const choices = within(chooser).getAllByRole("radio");
    expect(choices.map((c) => c.getAttribute("aria-checked"))).toEqual(["true", "false"]);
    fireEvent.click(choices[1]);
    fireEvent.click(screen.getByTestId("trade-print-go"));
    expect(within(tile("Organic Extinction")).getByTestId("trade-pick-press").getAttribute("aria-pressed")).toBe("true");
    expect(within(screen.getByTestId("trade-side-them")).getByTestId("trade-total").textContent).toBe("$7.00");
    toYours();
    add("Sol Ring");
    expect(screen.queryByTestId("trade-print-chooser")).toBeNull();
    await act(async () => { fireEvent.click(screen.getByTestId("trade-send")); });
    expect(vi.mocked(proposeTradeAction).mock.calls[0][1]).toEqual({
      theirs: [ORGANIC], yours: [SOL], prints: { theirs: { [ORGANIC]: "moc|1|nonfoil" }, yours: { [SOL]: "cmm|1|nonfoil" } },
    });
  });

  it("adds nothing when the choice is canceled", () => {
    sheet({ theirs: [line(ORGANIC, "Organic Extinction", { prints: [print("bro"), print("moc")] })] });
    add("Organic Extinction");
    fireEvent.click(screen.getByRole("button", { name: t.printing.cancel }));
    expect(screen.queryByTestId("trade-print-chooser")).toBeNull();
    expect(within(tile("Organic Extinction")).getByTestId("trade-pick-press").getAttribute("aria-pressed")).toBe("false");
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

// A trade opens at the press (Hugh, 2026-12-24): shapes while it is read, and the trade itself when this session had it.
describe("a trade opened from its row", () => {
  const ID = "2b6b8d7c-2f4e-4b1a-9a3e-1c2d3e4f5a6b";
  const card = (name: string) => ({ oracleId: name, name, imageUri: null, typeLine: "" });
  const view = (over: Partial<TradeView> = {}): TradeView => ({
    id: ID, friend: COLIN, state: "theirs", status: "open", round: 1, offeredAt: "2026-12-20T00:00:00.000Z", previousAt: null, tradedAt: null, markedAt: null, confirmed: false,
    createdAt: new Date("2026-12-20T00:00:00.000Z"), daysLeft: 10, cards: { theirs: [card("Opt")], yours: [card("Ponder")], previous: null }, gone: [], fromRequestId: null,
    can: {} as TradeView["can"], prices: { store: "manapool", cents: {}, dated: null }, ...over,
  });
  const row = (state: "offer" | "countered") => ({
    id: ID, friend: COLIN, row: { state, waitsOnYou: true, byYou: false }, status: "open", theirs: ["Opt"], yours: ["Ponder"], theirImage: null, yourImage: null, goneName: null, daysLeft: 10,
    createdAt: new Date("2026-12-20T00:00:00.000Z"), confirmed: false, tradedAt: null, at: new Date("2026-12-20T00:00:00.000Z"),
  }) as TradeListRow;
  const read = vi.mocked(openTradeAction);
  const later = () => { let land: (v: TradeView | null) => void = () => {}; read.mockReturnValueOnce(new Promise((r) => { land = r; })); return (v: TradeView | null) => act(async () => land(v)); };
  beforeEach(() => { noteReader("me"); read.mockReset(); });
  afterEach(() => noteReader(null));

  it("a withdraw that fails says so in the sheet, and the next press clears it", async () => {
    const withdraw = vi.mocked(withdrawTradeAction);
    withdraw.mockRejectedValueOnce(new Error("offline"));
    const mine = view({ state: "yours", can: { withdraw: true } as TradeView["can"] });
    read.mockResolvedValue(mine);
    sheet({ open: { kind: "trade", id: ID, view: mine } });
    await act(async () => { fireEvent.click(screen.getByTestId("trade-withdraw")); });
    expect(within(screen.getByRole("dialog")).getByText(t.failed.withdraw)).toBeTruthy();
    withdraw.mockReturnValueOnce(new Promise(() => {}));
    await act(async () => { fireEvent.click(screen.getByTestId("trade-withdraw")); });
    expect(screen.queryByText(t.failed.withdraw)).toBeNull();
    expect(screen.getByTestId("trade-withdraw").textContent).toContain(t.withdrawing);
  });

  it("draws the box's shapes under the title, then the trade", async () => {
    const land = later();
    sheet({ open: { kind: "trade", id: ID, row: row("offer") } });
    expect(screen.getByTestId("trade-box-loading")).toBeTruthy();
    expect(screen.queryByTestId("trade-box")).toBeNull();
    await land(view());
    expect(screen.queryByTestId("trade-box-loading")).toBeNull();
    expect(screen.getByTestId("trade-box").dataset.tradeState).toBe("theirs");
  });

  it("draws the trade at once the second time, and puts the fresh read in its place", async () => {
    keepRead(tradeKey(ID), view());
    const land = later();
    sheet({ open: { kind: "trade", id: ID, row: row("offer") } });
    expect(screen.getByTestId("trade-box").dataset.tradeState).toBe("theirs");
    await land(view({ state: "accepted", status: "accepted" }));
    expect(screen.getByTestId("trade-box").dataset.tradeState).toBe("accepted");
  });

  it("never draws a kept offer its row says was countered", () => {
    keepRead(tradeKey(ID), view());
    later();
    sheet({ open: { kind: "trade", id: ID, row: row("countered") } });
    expect(screen.getByTestId("trade-box-loading")).toBeTruthy();
  });

  it("drops a counter being composed when the fresh read is another offer", async () => {
    keepRead(tradeKey(ID), view());
    const land = later();
    sheet({ open: { kind: "trade", id: ID, row: row("offer") } });
    fireEvent.click(screen.getByTestId("trade-counter"));
    expect(screen.getByTestId("trade-picker")).toBeTruthy();
    await land(view({ round: 3, state: "theirCounter", offeredAt: "2026-12-23T00:00:00.000Z" }));
    expect(screen.queryByTestId("trade-picker")).toBeNull();
    expect(screen.getByTestId("trade-box").dataset.tradeState).toBe("theirCounter");
  });

  it.each([["trade-mark", "accepted"], ["trade-update", "youMarked"]] as const)("%s leaves for the confirm, which is not the reader closing the trade", async (press, state) => {
    keepRead(tradeKey(ID), view({ state, status: "accepted" }));
    later();
    vi.mocked(markTradedAction).mockResolvedValue({ ok: true } as never);
    vi.mocked(previewConfirmAction).mockReturnValue(new Promise(() => {}));
    const onClose = vi.fn();
    const onLeave = vi.fn();
    render(
      <TradeConfirmHost>
        <TradeSheet friend={COLIN} open={{ kind: "trade", id: ID }} held={false} theirSpares={[]} decks={[]} yourSpares={[]} offered={{}} promised={{}} asked={{}}
          prices={{ store: "manapool", cents: {}, dated: null } as never} onClose={onClose} onLeave={onLeave} onOpen={() => {}} />
      </TradeConfirmHost>,
    );
    await act(async () => { fireEvent.click(screen.getByTestId(press)); });
    expect(onLeave).toHaveBeenCalledTimes(1);
    expect(onClose).not.toHaveBeenCalled();
  });
});
