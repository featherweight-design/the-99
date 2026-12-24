// Make it a trade (friend trades A1, A2): the feed's press shows only on a Yes to an ask, never to an offer or a No, and
// only under a `TradeSheetHost`. A press reads the friend's sheet once, however quickly it is pressed again.
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { FeedView } from "../../lib/feed/home";
import { tradeCopy } from "../../lib/copy/trades";
import { named } from "../../lib/person-name/mint";
import { plain } from "../../lib/person-name/testing";
import { tradeHref } from "../../lib/social/trade-from";
import { noteReader } from "../../lib/session/session-reads";
import { FeedAskBack, TradeSheetHost, useTradeSheet } from "./trade-sheet-host";

const actions = vi.hoisted(() => ({ openTradeSheetAction: vi.fn() }));
vi.mock("../../app/friends/trade-actions", () => actions);
vi.mock("../../app/friends/spare-actions", () => ({}));
const nav = vi.hoisted(() => ({ push: vi.fn(), leave: vi.fn(), refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: nav.push, refresh: nav.refresh }) }));
vi.mock("../../lib/a11y/dialog", () => ({ leaveDialogsForNavigation: nav.leave }));
vi.mock("./trade-sheet", () => ({
  TradeSheet: ({ held, ready, sharing, onShared, onNeedPicker, onOpen, back }: { held: boolean; ready: boolean; sharing?: boolean; onShared: () => Promise<boolean>; onNeedPicker: (needs: boolean) => void; onOpen: (o: unknown) => void; back?: { onBack: () => void } }) => (
    <div data-testid="sheet" data-held={String(held)} data-ready={String(ready)} data-sharing={String(sharing)}>
      <button type="button" onClick={() => void onShared()}>shared</button>
      <button type="button" onClick={() => onNeedPicker(true)}>need</button>
      <button type="button" onClick={() => onNeedPicker(false)}>unneed</button>
      <button type="button" onClick={() => onOpen({ kind: "trade", id: "t-1" })}>sent</button>
      {back ? <button type="button" onClick={back.onBack}>back</button> : null}
    </div>
  ),
}));

const ITEM: FeedView = {
  key: "item:1", kind: "spare-request", at: "2026-10-22T10:00:00.000Z", unseen: true,
  card: { oracleId: "lathliss", name: "Lathliss, Dragon Queen", image: "l.jpg", art: "l-art.jpg", colorIdentity: ["R"] },
  friend: { publicId: "pub-peter", displayName: named("Peter") }, href: null, opens: null, outbound: null, name: null, setSize: null, owned: null, drop: null, combo: null, answer: null, askable: false,
  ask: { id: "req-1", spare: 2, copies: 1, deckName: named("Dragons of Tarkir"), daysLeft: 13 },
};
const PETER = { publicId: "pub-peter", displayName: named("Peter") };
const press = () => screen.queryByRole("button", { name: plain(tradeCopy.askBackAria(named("Peter"))) });

beforeEach(() => { actions.openTradeSheetAction.mockReset(); nav.push.mockReset(); nav.leave.mockReset(); nav.refresh.mockReset(); noteReader("me"); });
afterEach(() => { cleanup(); noteReader(null); });

describe("FeedAskBack", () => {
  it("shows on a Yes to an ask, under a host", () => {
    render(<TradeSheetHost><FeedAskBack item={ITEM} answered="yes" size="row" /></TradeSheetHost>);
    expect(press()).toBeTruthy();
  });

  it("draws nothing on a No, on a Yes to an offer, or without a host", () => {
    render(<TradeSheetHost><FeedAskBack item={ITEM} answered="no" size="row" /></TradeSheetHost>);
    expect(press()).toBeNull();
    cleanup();
    const offer: FeedView = { ...ITEM, ask: { ...ITEM.ask!, offer: { want: 1 } } };
    render(<TradeSheetHost><FeedAskBack item={offer} answered="yes" size="row" /></TradeSheetHost>);
    expect(press()).toBeNull();
    cleanup();
    render(<FeedAskBack item={ITEM} answered="yes" size="row" />);
    expect(press()).toBeNull();
  });

  it("opens the sheet at the press, and fills it when the read lands", async () => {
    let land: (v: unknown) => void = () => {};
    actions.openTradeSheetAction.mockReturnValue(new Promise((r) => { land = r; }));
    render(<TradeSheetHost><FeedAskBack item={ITEM} answered="yes" size="row" /></TradeSheetHost>);
    const button = press()!;
    fireEvent.click(button);
    expect(screen.getAllByTestId("sheet")).toHaveLength(1);
    expect(screen.getByTestId("sheet").dataset.ready).toBe("false");
    expect(actions.openTradeSheetAction).toHaveBeenCalledTimes(1);
    expect(actions.openTradeSheetAction).toHaveBeenCalledWith("pub-peter");
    await act(async () => { land({ friend: {}, held: false, theirSpares: [], yours: [], offered: [], prices: {} }); });
    expect(screen.getByTestId("sheet").dataset.ready).toBe("true");
  });

  it("stays open when the read fails after the reader has left the picker", async () => {
    let fail: (e: Error) => void = () => {};
    actions.openTradeSheetAction.mockImplementation(() => new Promise((_, no) => { fail = no; }));
    render(<TradeSheetHost><FeedAskBack item={ITEM} answered="yes" size="row" /></TradeSheetHost>);
    fireEvent.click(press()!);
    fireEvent.click(screen.getByText("need"));
    fireEvent.click(screen.getByText("unneed"));
    // It reads once more after a failure, so both have to fail.
    await act(async () => { fail(new Error("down")); });
    await act(async () => { fail(new Error("down")); });
    expect(actions.openTradeSheetAction).toHaveBeenCalledTimes(2);
    expect(screen.getByTestId("sheet")).toBeInTheDocument();
  });

  it("of two presses in one frame, the first opens", () => {
    actions.openTradeSheetAction.mockReturnValue(new Promise(() => {}));
    const other: FeedView = { ...ITEM, key: "item:2", friend: { publicId: "pub-ana", displayName: named("Ana") } };
    render(<TradeSheetHost><FeedAskBack item={ITEM} answered="yes" size="row" /><FeedAskBack item={other} answered="yes" size="row" /></TradeSheetHost>);
    const second = screen.getByRole("button", { name: plain(tradeCopy.askBackAria(named("Ana"))) });
    act(() => { press()!.click(); second.click(); });
    expect(screen.getAllByTestId("sheet")).toHaveLength(1);
    expect(actions.openTradeSheetAction.mock.calls).toEqual([["pub-peter"]]);
  });

  it("reads the friend's sheet again when it moves on after a send, so the cap is current", async () => {
    const data = (held: boolean) => ({ friend: {}, held, theirSpares: [], yours: [], offered: [], prices: {} });
    actions.openTradeSheetAction.mockResolvedValueOnce(data(false)).mockResolvedValueOnce(data(true));
    render(<TradeSheetHost><FeedAskBack item={ITEM} answered="yes" size="row" /></TradeSheetHost>);
    await act(async () => { fireEvent.click(press()!); });
    expect(screen.getByTestId("sheet").dataset.held).toBe("false");
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "sent" })); });
    expect(actions.openTradeSheetAction).toHaveBeenCalledTimes(2);
    expect(actions.openTradeSheetAction).toHaveBeenLastCalledWith("pub-peter");
    expect(screen.getByTestId("sheet").dataset.held).toBe("true");
  });

  it("after a share, reads for itself: an answer asked for before the share does not land over it", async () => {
    const data = (sharing: boolean) => ({ friend: {}, held: false, sharing, theirSpares: [], yours: [], offered: [], prices: {} });
    let landOld: (v: unknown) => void = () => {};
    actions.openTradeSheetAction.mockReturnValueOnce(new Promise((r) => { landOld = r; })).mockResolvedValueOnce(data(true));
    render(<TradeSheetHost><FeedAskBack item={ITEM} answered="yes" size="row" /></TradeSheetHost>);
    fireEvent.click(press()!);
    await act(async () => { fireEvent.click(screen.getByText("shared")); });
    expect(actions.openTradeSheetAction).toHaveBeenCalledTimes(2);
    expect(nav.refresh).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("sheet").dataset.sharing).toBe("true");
    await act(async () => { landOld(data(false)); });
    expect(screen.getByTestId("sheet").dataset.sharing).toBe("true");
  });
});

// FromDeck D2 to D4: a sheet opened from a deck's spares sheet.
const DECK = "66666666-6666-4666-8666-666666666666";
function FromDeckPress({ back }: { back: () => void }) {
  const host = useTradeSheet()!;
  return (
    <button type="button" onClick={() => host.open(PETER, { kind: "new" }, { back, from: { kind: "deck", deckId: DECK } })}>
      trade
    </button>
  );
}
const sheetData = { friend: {}, held: false, theirSpares: [], yours: [], offered: [], prices: {} };

describe("TradeSheetHost from a deck", () => {
  it("draws Back on a new sheet, which closes it and reopens the spares sheet", async () => {
    actions.openTradeSheetAction.mockResolvedValue(sheetData);
    const back = vi.fn();
    render(<TradeSheetHost><FromDeckPress back={back} /></TradeSheetHost>);
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "trade" })); });
    fireEvent.click(screen.getByRole("button", { name: "back" }));
    expect(back).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId("sheet")).toBeNull();
  });

  it("sends Open the trade to the friend's Spares tab, named for the deck, releasing the sheet's history first", async () => {
    actions.openTradeSheetAction.mockResolvedValue(sheetData);
    render(<TradeSheetHost><FromDeckPress back={vi.fn()} /></TradeSheetHost>);
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "trade" })); });
    fireEvent.click(screen.getByRole("button", { name: "sent" }));
    expect(nav.leave).toHaveBeenCalledTimes(1);
    expect(nav.push).toHaveBeenCalledWith(tradeHref("pub-peter", "t-1", { kind: "deck", deckId: DECK }));
    expect(nav.leave.mock.invocationCallOrder[0]).toBeLessThan(nav.push.mock.invocationCallOrder[0]);
    expect(screen.queryByTestId("sheet")).toBeNull();
    expect(actions.openTradeSheetAction).toHaveBeenCalledTimes(1);
  });

  it("reopens the spares sheet when the picker's read fails twice, so the reader is not left with nothing", async () => {
    const back = vi.fn();
    actions.openTradeSheetAction.mockRejectedValue(new Error("down"));
    render(<TradeSheetHost><FromDeckPress back={back} /></TradeSheetHost>);
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "trade" })); fireEvent.click(screen.getByText("trade")); });
    // Nothing waits on the picker yet (a trade is being read), so the sheet stays.
    expect(screen.getByTestId("sheet")).toBeTruthy();
    await act(async () => { fireEvent.click(screen.getByText("need")); });
    expect(back).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId("sheet")).toBeNull();
  });
});

describe("TradeSheetHost, a second open in the session", () => {
  it("draws what it read before at once, on another page's host too, and reads again behind it", async () => {
    actions.openTradeSheetAction.mockResolvedValueOnce(sheetData);
    render(<TradeSheetHost><FromDeckPress back={vi.fn()} /></TradeSheetHost>);
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "trade" })); });
    cleanup();
    let land: (v: unknown) => void = () => {};
    actions.openTradeSheetAction.mockReturnValueOnce(new Promise((r) => { land = r; }));
    render(<TradeSheetHost><FromDeckPress back={vi.fn()} /></TradeSheetHost>);
    act(() => { fireEvent.click(screen.getByRole("button", { name: "trade" })); });
    expect(screen.getByTestId("sheet").dataset).toMatchObject({ ready: "true", held: "false" });
    await act(async () => { land({ ...sheetData, held: true }); });
    expect(screen.getByTestId("sheet").dataset.held).toBe("true");
  });
});

// The Wishlist tab primes the sheet's read on mount so a Trade press draws the sheet at once (friend trades addendum).
describe("TradeSheetHost.prime", () => {
  const data = { friend: {}, held: false, theirSpares: [], yours: [], offered: [], prices: {} };
  function Probe() {
    const host = useTradeSheet()!;
    return (
      <>
        <button type="button" onClick={() => host.prime("pub-peter")}>prime</button>
        <button type="button" onClick={() => host.open(PETER, { kind: "new" })}>open</button>
      </>
    );
  }
  const draw = () => render(<TradeSheetHost><Probe /></TradeSheetHost>);

  it("reads once for two primes, and a press draws the primed answer at once", async () => {
    actions.openTradeSheetAction.mockResolvedValueOnce(data).mockReturnValue(new Promise(() => {}));
    draw();
    await act(async () => { fireEvent.click(screen.getByText("prime")); fireEvent.click(screen.getByText("prime")); });
    expect(actions.openTradeSheetAction).toHaveBeenCalledTimes(1);
    act(() => { fireEvent.click(screen.getByText("open")); });
    expect(screen.getByTestId("sheet").dataset.ready).toBe("true");
  });

  it("a press made while a prime is in flight reads again when that prime fails", async () => {
    let fail: (e: Error) => void = () => {};
    actions.openTradeSheetAction
      .mockReturnValueOnce(new Promise((_, reject) => { fail = reject; }))
      .mockResolvedValueOnce(data);
    draw();
    await act(async () => { fireEvent.click(screen.getByText("prime")); });
    await act(async () => { fireEvent.click(screen.getByText("open")); });
    await act(async () => { fail(new Error("down")); });
    expect(actions.openTradeSheetAction).toHaveBeenCalledTimes(2);
    expect(screen.getByTestId("sheet").dataset.ready).toBe("true");
  });
});
