// Spare requests on Shopping (plan `2026-10-22-spare-requests.md` PR 3b; handoff `design_handoff_the99_spare_requests`,
// `Shopping` and `Asker-States`): the modal's friend row in each state, its sub line, the ⓘ, the state line, Ask and
// Ask instead through the actions, the toast on a failed ask, the row press's mark and name, and the key's items.
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { useContext } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { DeckDetailCard } from "../../lib/decks/grouping";
import type { AskStateLine } from "../../lib/social/spare-requests";
import { spareCopy } from "../../lib/copy/social";
import { CardDetailProvider } from "../cards/card-detail-provider";
import { ShoppingKey } from "../decks/shopping-key";
import { fetchAsks, FriendSparesProvider, mergeRead, mergeTrades, OtherWaysPress } from "./spare-markers";
import { cardMark, rowAsk, SpareRequestsContext, stateLine, TradePressContext, type TradePress } from "./friend-spares";
import { markWhy, useSpareKeyEntries, type TradeMarkLine } from "./spare-key-item";
import { named } from "../../lib/person-name/mint";
import { plain } from "../../lib/person-name/testing";

const actions = vi.hoisted(() => ({ askSpareAction: vi.fn(), askInsteadAction: vi.fn() }));
vi.mock("../../app/friends/spare-actions", () => actions);
vi.mock("../shell/pending-reporter", () => ({ PendingReporter: () => null }));
// A got-it provider is mounted only with mark-bought on: the Accepted line names the row's buy press only then.
const gotIt = vi.hoisted(() => ({ on: true }));
vi.mock("../decks/got-it", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../decks/got-it")>()),
  useGotIt: () => (gotIt.on ? {} : null),
}));

const r = spareCopy.request;
const asOf = new Date("2026-10-20T00:00:00Z");
const card = (oracleId: string, name: string, quantity = 1) =>
  ({ oracleId, name, owned: false, quantity, price: { cents: 500, foilCents: null, etchedCents: null, asOf } }) as unknown as DeckDetailCard;
const JACE = card("11111111-1111-4111-8111-111111111111", "Jace", 2);
const friend = (name: string, pods = ["Thursday pod"]) => ({ publicId: `p-${name}`, displayName: name, commander: null, pods });
const spare = (name: string, n: number, pods?: string[]) => ({ oracleId: JACE.oracleId, friend: friend(name, pods), spare: n });
const ask = (name: string, state: AskStateLine["state"], extra: Partial<AskStateLine> = {}): AskStateLine => ({
  id: `req-${name}-${state}`, oracleId: JACE.oracleId, holder: { publicId: `p-${name}`, displayName: named(name) }, state,
  daysLeft: state === "open" ? 12 : null, createdAt: "2026-10-18T00:00:00Z", answeredAt: null, ...extra,
});

const fetchMock = vi.fn();
let served: { spares: unknown[]; asks: AskStateLine[]; trades?: TradeMarkLine[] } = { spares: [], asks: [] };
const liveTrade = (name: string, state: TradeMarkLine["state"], tradeId = `t-${name}`): TradeMarkLine =>
  ({ oracleId: JACE.oracleId, friendPublicId: `p-${name}`, tradeId, state });
beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
  fetchMock.mockImplementation(async (url: string) =>
    url.startsWith("/api/spare-requests")
      ? { ok: true, json: async () => (served.trades ? { asks: served.asks, trades: served.trades } : { asks: served.asks }) }
      : { ok: true, json: async () => ({ spares: served.spares }) });
  actions.askSpareAction.mockReset();
  actions.askInsteadAction.mockReset();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  gotIt.on = true;
});

function Press({ c = JACE }: { c?: DeckDetailCard }) {
  return <OtherWaysPress card={c} standIn={false} standInAria="" limitFigure="" />;
}

async function mount(ui: React.ReactNode, { requests = true, deckId = "deck-1", press = null }: { requests?: boolean; deckId?: string | null; press?: TradePress | null } = {}) {
  await act(async () => {
    render(
      <TradePressContext.Provider value={press}>
        <CardDetailProvider fetchCard={vi.fn().mockResolvedValue(null)}>
          <FriendSparesProvider oracleIds={[JACE.oracleId]} newestAsOf={asOf} requests={requests} deckId={deckId}>{ui}</FriendSparesProvider>
        </CardDetailProvider>
      </TradePressContext.Provider>,
    );
  });
}

async function openModal() {
  await act(async () => { fireEvent.click(screen.getByTestId("other-ways")); });
  return within(screen.getByRole("dialog"));
}

const rowOf = (dialog: ReturnType<typeof within>, name: string) =>
  dialog.getAllByTestId("friend-spare").find((li: HTMLElement) => li.textContent?.includes(name))!;

describe("the friend row's right element", () => {
  it("offers Ask with no ask anywhere, under `N spares · pods`, and no state line", async () => {
    served = { spares: [spare("Chris", 1, ["Thursday pod", "Cube night"])], asks: [] };
    await mount(<Press />);
    const d = await openModal();
    const row = rowOf(d, "Chris");
    expect(within(row).getByTestId("friend-spare-ask").textContent).toBe(r.ask);
    expect(within(row).getByTestId("friend-spare-ask").getAttribute("aria-label")).toBe(plain(r.askAria("Chris", "Jace")));
    expect(within(row).getByTestId("friend-spare-sub").textContent).toBe("1 spare · Thursday pod, Cube night");
    expect(d.queryByTestId("friend-spares-line")).toBeNull();
  });

  it("reads Requested with the days left for the friend holding the open ask, and Ask instead for the rest", async () => {
    served = { spares: [spare("Colin", 2), spare("Max", 1, ["Cube night"])], asks: [ask("Colin", "open")] };
    await mount(<Press />);
    const d = await openModal();
    const colin = rowOf(d, "Colin");
    expect(within(colin).getByTestId("friend-spare-status").textContent).toBe(r.requested);
    expect(within(colin).getByTestId("friend-spare-sub").textContent).toBe("2 spares · 12 days left");
    expect(within(colin).queryByRole("button")).toBeNull();
    expect(within(rowOf(d, "Max")).getByTestId("friend-spare-ask").textContent).toBe(r.askInstead);
    expect(d.getByTestId("friend-spares-line").textContent).toBe(plain(r.oneAtATime("Colin")));
  });

  it("reads Accepted after a yes, with its state line", async () => {
    served = { spares: [spare("Peter", 2)], asks: [ask("Peter", "yes", { answeredAt: "2026-10-19T00:00:00Z" })] };
    await mount(<Press />);
    const d = await openModal();
    const row = rowOf(d, "Peter");
    expect(within(row).getByTestId("friend-spare-status").textContent).toContain(r.accepted);
    expect(within(row).queryByRole("button")).toBeNull();
    expect(d.getByTestId("friend-spares-line").textContent).toBe(r.whenYours);
  });

  it("points Accepted at the collection when the row has no buy press (mark-bought off)", async () => {
    gotIt.on = false;
    served = { spares: [spare("Peter", 2)], asks: [ask("Peter", "yes", { answeredAt: "2026-10-19T00:00:00Z" })] };
    await mount(<Press />);
    const d = await openModal();
    expect(d.getByTestId("friend-spares-line").textContent).toBe(r.whenYoursNoBuy);
  });

  it("reads Declined with no Ask inside the cooldown, and says nobody else has one when nobody does", async () => {
    served = { spares: [spare("Chris", 1)], asks: [ask("Chris", "no", { answeredAt: "2026-10-19T00:00:00Z" })] };
    await mount(<Press />);
    const d = await openModal();
    const row = rowOf(d, "Chris");
    expect(within(row).getByTestId("friend-spare-status").textContent).toContain(r.declined);
    expect(within(row).queryByRole("button")).toBeNull();
    expect(d.getByTestId("friend-spares-line").textContent).toBe(r.nobodyElse);
  });

  it("offers Ask again after an expiry, the sub line saying no answer came", async () => {
    served = { spares: [spare("Max", 1)], asks: [ask("Max", "expired")] };
    await mount(<Press />);
    const d = await openModal();
    const row = rowOf(d, "Max");
    expect(within(row).getByTestId("friend-spare-ask").textContent).toBe(r.askAgain);
    expect(within(row).getByTestId("friend-spare-sub").textContent).toBe("1 spare · no answer in 14 days");
  });
});

describe("the section head", () => {
  it("drops the foot line, and carries the old foot copy behind the ⓘ", async () => {
    served = { spares: [spare("Chris", 1)], asks: [] };
    await mount(<Press />);
    const d = await openModal();
    const section = d.getByTestId("friend-spares");
    expect(section.textContent).not.toContain(spareCopy.foot);
    const tip = within(section).getByRole("button", { name: r.tipLabel });
    const box = document.getElementById(tip.getAttribute("aria-describedby")!)!;
    expect(box.textContent).toBe(r.tip);
    expect(box.hidden).toBe(true);
    await act(async () => { fireEvent.click(tip); });
    expect(box.hidden).toBe(false);
    // Open, the ⓘ takes the accent (`.ii.on`).
    expect(tip.getAttribute("aria-expanded")).toBe("true");
    expect(tip.className).toContain("aria-expanded:border-[color:var(--accent)]");
  });

  it("is as shipped with the switch off: the foot line, no Ask, and no asks read", async () => {
    served = { spares: [spare("Chris", 1)], asks: [] };
    await mount(<Press />, { requests: false });
    const d = await openModal();
    const section = d.getByTestId("friend-spares");
    expect(section.textContent).toContain(spareCopy.foot);
    expect(within(section).queryByRole("button")).toBeNull();
    expect(fetchMock.mock.calls.some(([u]) => String(u).startsWith("/api/spare-requests"))).toBe(false);
  });
});

describe("pressing Ask", () => {
  it("asks for the copies the row is short and the deck, then reads Requested once the action answers ok", async () => {
    served = { spares: [spare("Colin", 2), spare("Max", 1)], asks: [] };
    actions.askSpareAction.mockResolvedValue({ ok: true, id: "new-1" });
    await mount(<Press />);
    const d = await openModal();
    await act(async () => { fireEvent.click(within(rowOf(d, "Colin")).getByTestId("friend-spare-ask")); });
    expect(actions.askSpareAction).toHaveBeenCalledWith({ friendPublicId: "p-Colin", oracleId: JACE.oracleId, copies: 2, deckId: "deck-1", standalone: false });
    expect(within(rowOf(d, "Colin")).getByTestId("friend-spare-status").textContent).toBe(r.requested);
    expect(within(rowOf(d, "Colin")).getByTestId("friend-spare-sub").textContent).toBe("2 spares · 14 days left");
    expect(within(rowOf(d, "Max")).getByTestId("friend-spare-ask").textContent).toBe(r.askInstead);
    // The row behind the modal took the mark.
    expect(screen.getByTestId("spare-glyph").getAttribute("data-mark")).toBe("requested");
  });

  it("lands focus on the row's Requested once the pressed Ask gives way to it", async () => {
    served = { spares: [spare("Colin", 2)], asks: [] };
    actions.askSpareAction.mockResolvedValue({ ok: true, id: "new-1" });
    await mount(<Press />);
    const d = await openModal();
    const button = within(rowOf(d, "Colin")).getByTestId("friend-spare-ask");
    button.focus();
    await act(async () => { fireEvent.click(button); });
    expect(document.activeElement).toBe(within(rowOf(d, "Colin")).getByTestId("friend-spare-status"));
  });

  it("keeps a read's answers that land after a press, and never its withdrawn open ask", async () => {
    let land: (v: unknown) => void = () => {};
    served = { spares: [spare("Colin", 2), spare("Max", 1), spare("Gus", 1)], asks: [] };
    fetchMock.mockImplementation((url: string) =>
      url.startsWith("/api/spare-requests")
        ? new Promise((res) => { land = res; })
        : Promise.resolve({ ok: true, json: async () => ({ spares: served.spares }) }));
    actions.askSpareAction.mockResolvedValue({ ok: true, id: "new-1" });
    await mount(<Press />);
    const d = await openModal();
    await act(async () => { fireEvent.click(within(rowOf(d, "Colin")).getByTestId("friend-spare-ask")); });
    // The read was sent before the press: Max's No still holds him back; Gus's open ask is one the server had.
    await act(async () => {
      land({ ok: true, json: async () => ({ asks: [ask("Max", "no", { answeredAt: "2026-10-19T00:00:00Z" }), ask("Gus", "open")] }) });
    });
    expect(within(rowOf(d, "Colin")).getByTestId("friend-spare-status").textContent).toBe(r.requested);
    expect(within(rowOf(d, "Max")).getByTestId("friend-spare-status").textContent).toBe(r.declined);
    expect(within(rowOf(d, "Gus")).getByTestId("friend-spare-ask").textContent).toBe(r.askInstead);
  });

  it("still serves a card's asks after the card leaves the list, even before its first read lands (a stand-in taken)", async () => {
    const B = "22222222-2222-4222-8222-222222222222";
    let land: (v: unknown) => void = () => {};
    fetchMock.mockImplementation((url: string) =>
      url.startsWith("/api/spare-requests")
        ? new Promise((res) => { land = res; })
        : Promise.resolve({ ok: true, json: async () => ({ spares: [] }) }));
    const seen = vi.fn<(asks: readonly AskStateLine[]) => void>();
    function Probe() {
      seen(useContext(SpareRequestsContext)?.asksFor(JACE.oracleId) ?? []);
      return null;
    }
    const last = () => (seen.mock.lastCall?.[0] ?? []).map((a) => a.state);
    const ui = (ids: string[]) => (
      <FriendSparesProvider oracleIds={ids} newestAsOf={asOf} requests deckId="deck-1"><Probe /></FriendSparesProvider>
    );
    let view!: ReturnType<typeof render>;
    await act(async () => { view = render(ui([JACE.oracleId, B])); });
    // Jace leaves the list while the first read is still out; that read then lands with Jace's open ask.
    await act(async () => { view.rerender(ui([B])); });
    await act(async () => { land({ ok: true, json: async () => ({ asks: [ask("Colin", "open")] }) }); });
    expect(last()).toEqual(["open"]);
    // A card is read once per visit: Jace leaving starts no second read.
    expect(fetchMock.mock.calls.filter((c) => String(c[0]).startsWith("/api/spare-requests"))).toHaveLength(1);
    await act(async () => { view.rerender(ui([])); });
    expect(last()).toEqual(["open"]);
  });

  it("sends no deck from the cart", async () => {
    served = { spares: [spare("Colin", 2)], asks: [] };
    actions.askSpareAction.mockResolvedValue({ ok: true, id: "new-1" });
    await mount(<Press />, { deckId: null });
    const d = await openModal();
    await act(async () => { fireEvent.click(within(rowOf(d, "Colin")).getByTestId("friend-spare-ask")); });
    expect(actions.askSpareAction).toHaveBeenCalledWith(expect.objectContaining({ deckId: null }));
  });

  it("moves the open ask with Ask instead, naming the ask it withdraws", async () => {
    served = { spares: [spare("Colin", 2), spare("Max", 1)], asks: [ask("Colin", "open")] };
    actions.askInsteadAction.mockResolvedValue({ ok: true, id: "new-2" });
    await mount(<Press />);
    const d = await openModal();
    await act(async () => { fireEvent.click(within(rowOf(d, "Max")).getByTestId("friend-spare-ask")); });
    expect(actions.askInsteadAction).toHaveBeenCalledWith(expect.objectContaining({ friendPublicId: "p-Max", fromRequestId: "req-Colin-open" }));
    expect(within(rowOf(d, "Max")).getByTestId("friend-spare-status").textContent).toBe(r.requested);
    expect(within(rowOf(d, "Colin")).getByTestId("friend-spare-ask").textContent).toBe(r.askInstead);
  });

  it("says a refusal in a line under the row, no toast, and leaves the row as it was", async () => {
    served = { spares: [spare("Chris", 1)], asks: [] };
    actions.askSpareAction.mockResolvedValue({ ok: false, reason: "not-spare" });
    await mount(<Press />);
    const d = await openModal();
    await act(async () => { fireEvent.click(within(rowOf(d, "Chris")).getByTestId("friend-spare-ask")); });
    expect(screen.getByRole("alert").textContent).toContain(r.failed);
    expect(within(rowOf(d, "Chris")).getByTestId("friend-spare-ask").textContent).toBe(r.ask);
    expect(screen.getByTestId("spare-glyph").getAttribute("data-mark")).toBe("spare");
  });

  it("says the line when the action throws", async () => {
    served = { spares: [spare("Chris", 1)], asks: [] };
    actions.askSpareAction.mockRejectedValue(new Error("network"));
    await mount(<Press />);
    const d = await openModal();
    await act(async () => { fireEvent.click(within(rowOf(d, "Chris")).getByTestId("friend-spare-ask")); });
    expect(screen.getByRole("alert").textContent).toContain(r.failed);
  });
});

describe("one lane per card (pending presses)", () => {
  it("sends a second friend's press only after the first answers, withdrawing the ask the first made", async () => {
    served = { spares: [spare("Colin", 2), spare("Max", 1)], asks: [] };
    let first: (v: unknown) => void = () => {};
    actions.askSpareAction.mockReturnValue(new Promise((res) => { first = res; }));
    actions.askInsteadAction.mockResolvedValue({ ok: true, id: "new-2" });
    await mount(<Press />);
    const d = await openModal();
    await act(async () => { fireEvent.click(within(rowOf(d, "Colin")).getByTestId("friend-spare-ask")); });
    const colin = within(rowOf(d, "Colin")).getByTestId("friend-spare-ask");
    expect(colin.getAttribute("aria-busy")).toBe("true");
    expect((colin as HTMLButtonElement).disabled).toBe(false);
    expect(colin.getAttribute("aria-disabled")).toBe("true");
    // Another row stays live: its press is taken, and waits behind the first on the card's lane.
    await act(async () => { fireEvent.click(within(rowOf(d, "Max")).getByTestId("friend-spare-ask")); });
    expect(actions.askInsteadAction).not.toHaveBeenCalled();
    await act(async () => first({ ok: true, id: "new-1" }));
    expect(actions.askInsteadAction).toHaveBeenCalledWith(expect.objectContaining({ friendPublicId: "p-Max", fromRequestId: "new-1" }));
  });
});

describe("the row press's mark", () => {
  it("is plain with no ask, named as shipped", async () => {
    served = { spares: [spare("Chris", 1)], asks: [] };
    await mount(<Press />);
    expect(screen.getByTestId("other-ways").getAttribute("aria-label")).toBe(spareCopy.markerAria("Jace"));
    expect(screen.getByTestId("spare-glyph").getAttribute("data-mark")).toBe("spare");
  });

  it("takes the accent dot while requested, and says so in its name", async () => {
    served = { spares: [spare("Colin", 2)], asks: [ask("Colin", "open")] };
    await mount(<Press />);
    expect(screen.getByTestId("other-ways").getAttribute("aria-label")).toBe(r.markAria(spareCopy.markerAria("Jace"), "requested"));
    const glyph = screen.getByTestId("spare-glyph");
    expect(glyph.getAttribute("data-mark")).toBe("requested");
    expect(glyph.className).toContain("text-[color:var(--fact)]");
    expect(glyph.querySelector(".bg-\\[color\\:var\\(--accent\\)\\]")).not.toBeNull();
  });

  it("turns green with the tick once accepted", async () => {
    served = { spares: [spare("Peter", 2)], asks: [ask("Peter", "yes", { answeredAt: "2026-10-19T00:00:00Z" })] };
    await mount(<Press />);
    expect(screen.getByTestId("other-ways").getAttribute("aria-label")).toBe(r.markAria(spareCopy.markerAria("Jace"), "accepted"));
    const glyph = screen.getByTestId("spare-glyph");
    expect(glyph.getAttribute("data-mark")).toBe("accepted");
    expect(glyph.className).toContain("text-[color:var(--success)]");
  });

  it("goes back to plain after a decline or an expiry", async () => {
    served = { spares: [spare("Chris", 1)], asks: [ask("Chris", "no", { answeredAt: "2026-10-19T00:00:00Z" }), ask("Chris", "expired")] };
    await mount(<Press />);
    expect(screen.getByTestId("spare-glyph").getAttribute("data-mark")).toBe("spare");
  });
});

describe("the key's request items", () => {
  it("are absent while no row draws a mark", async () => {
    served = { spares: [spare("Chris", 1)], asks: [] };
    await mount(<ShoppingKey shoppingCount={3} />);
    expect(screen.getByTestId("spare-key")).toBeInTheDocument();
    expect(screen.queryByTestId("spare-key-requested")).toBeNull();
    expect(screen.queryByTestId("spare-key-accepted")).toBeNull();
  });

  it("add `requested` after the spare item while a row is requested", async () => {
    served = { spares: [spare("Colin", 2)], asks: [ask("Colin", "open")] };
    await mount(<ShoppingKey shoppingCount={3} />);
    const item = screen.getByTestId("spare-key-requested");
    expect(item.textContent).toBe(r.keyRequested);
    expect(screen.getByTestId("spare-key").compareDocumentPosition(item) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.queryByTestId("spare-key-accepted")).toBeNull();
  });

  it("add `accepted` while a row is accepted", async () => {
    served = { spares: [spare("Peter", 2)], asks: [ask("Peter", "yes", { answeredAt: "2026-10-19T00:00:00Z" })] };
    await mount(<ShoppingKey shoppingCount={3} />);
    expect(screen.getByTestId("spare-key-accepted").textContent).toBe(r.keyAccepted);
    expect(screen.queryByTestId("spare-key-requested")).toBeNull();
  });
});

describe("the rules the rows draw from", () => {
  it("mergeRead: an unpressed card takes the read whole; a pressed one keeps the press and adds only unheld answers", () => {
    const press = ask("Colin", "open", { id: "new-1" });
    const read = [ask("Max", "no"), ask("Gus", "open"), ask("Ed", "expired")];
    const q = new Set([JACE.oracleId]);
    expect(mergeRead([], read, new Set(), q)).toEqual(read);
    expect(mergeRead([press], read, q, q)).toEqual([press, read[0], read[2]]);
    // A card the read did not ask about keeps what is held.
    const other = ask("Colin", "open", { id: "other", oracleId: "22222222-2222-4222-8222-222222222222" });
    expect(mergeRead([other], read, new Set(), q)).toEqual([other, ...read]);
  });

  it("rowAsk: an open ask the holder no longer offers still blocks the card, so the others read Ask instead", () => {
    const asks = [ask("Colin", "unavailable", { daysLeft: 3 })];
    expect(rowAsk(asks, "p-Max")).toEqual({ kind: "askInstead", fromRequestId: "req-Colin-unavailable", from: named("Colin") });
    expect(cardMark(asks)).toBe("requested");
  });

  it("cardMark (Shopping marks C2): accepted beats a pending trade beats an open ask; no trades keeps the ask's flip", () => {
    const trade = (state: "open" | "accepted") => ({ oracleId: "o", friendPublicId: "p-Max", tradeId: `t-${state}`, state });
    const open = [ask("Colin", "open")];
    expect(cardMark([...open, ask("Max", "yes")])).toBe("accepted");
    expect(markWhy(open, [trade("open")])).toBe("offered");
    expect(cardMark(open, [trade("open")])).toBe("requested");
    expect(markWhy([], [trade("open")])).toBe("offered");
    expect(cardMark(open, [trade("open"), trade("accepted")])).toBe("accepted");
    expect(markWhy([], [])).toBeNull();
  });

  it("rowAsk: a decline holds that friend back even while another friend holds the open ask", () => {
    const asks = [ask("Colin", "open"), ask("Max", "no", { answeredAt: "2026-10-19T00:00:00Z" })];
    expect(rowAsk(asks, "p-Max")).toEqual({ kind: "declined" });
  });

  it("stateLine: says nothing while a decline leaves others to ask", () => {
    expect(stateLine([{ name: named("Chris"), ask: { kind: "declined" } }, { name: named("Max"), ask: { kind: "ask" } }], true)).toBeNull();
  });
});

describe("a live trade on the card (Shopping marks addendum)", () => {
  afterEach(() => { served.trades = undefined; });
  const SHOPPING_PRESS: TradePress = { of: () => null, onTrade: vi.fn(), from: { kind: "shopping" } };

  it("marks the row press with the dot while open, named trade offered", async () => {
    served = { spares: [spare("Pia", 1)], asks: [], trades: [liveTrade("Pia", "open")] };
    await mount(<Press />);
    expect(screen.getByTestId("spare-glyph").getAttribute("data-mark")).toBe("requested");
    expect(screen.getByTestId("other-ways").getAttribute("aria-label")).toBe(r.markAria(spareCopy.markerAria("Jace"), "offered"));
  });

  it("ticks the row press once the trade is accepted, over an open ask (C2)", async () => {
    served = { spares: [spare("Pia", 1)], asks: [ask("Pia", "open")], trades: [liveTrade("Pia", "accepted")] };
    await mount(<Press />);
    expect(screen.getByTestId("spare-glyph").getAttribute("data-mark")).toBe("accepted");
  });

  it("swaps Ask for Open the trade on that friend's row under a list that names its origin, and keeps Ask for the rest", async () => {
    served = { spares: [spare("Pia", 1), spare("Quin", 1)], asks: [], trades: [liveTrade("Pia", "open", "trade-1")] };
    await mount(<Press />, { press: SHOPPING_PRESS });
    const d = await openModal();
    const pia = rowOf(d, "Pia");
    const link = within(pia).getByTestId("friend-spare-open-trade");
    expect(link.getAttribute("href")).toContain("/friends/p-Pia/spares?trade=trade-1");
    expect(within(pia).queryByTestId("friend-spare-ask")).toBeNull();
    expect(within(rowOf(d, "Quin")).getByTestId("friend-spare-ask")).toBeInTheDocument();
  });

  it("keeps Ask on the row where no list names an origin", async () => {
    served = { spares: [spare("Pia", 1)], asks: [], trades: [liveTrade("Pia", "open")] };
    await mount(<Press />);
    const d = await openModal();
    const pia = rowOf(d, "Pia");
    expect(within(pia).queryByTestId("friend-spare-open-trade")).toBeNull();
    expect(within(pia).getByTestId("friend-spare-ask")).toBeInTheDocument();
  });

  function KeyWords({ trades }: { trades: boolean }) {
    return <>{useSpareKeyEntries({ trades }).map((e) => <span key={e.id} data-testid={e.testId} />)}</>;
  }

  it("names the trade's dot in the key, unless the surface draws asks alone (the Wishlist)", async () => {
    served = { spares: [spare("Pia", 1)], asks: [], trades: [liveTrade("Pia", "open")] };
    await mount(<KeyWords trades />);
    expect(screen.getByTestId("spare-key-requested")).toBeInTheDocument();
    cleanup();
    await mount(<KeyWords trades={false} />);
    expect(screen.queryByTestId("spare-key-requested")).toBeNull();
  });
});

describe("reading the trades", () => {
  const A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
  const t = (oracleId: string, tradeId: string): TradeMarkLine => ({ oracleId, friendPublicId: "p-Pia", tradeId, state: "open" });

  it("a card whose batch answered takes the read's trades, none included", () => {
    expect(mergeTrades([t(A, "old"), t(B, "kept")], [], new Set([A]), new Set([A]))).toEqual([t(B, "kept")]);
    expect(mergeTrades([t(A, "old")], [t(A, "new")], new Set([A]), new Set([A]))).toEqual([t(A, "new")]);
  });

  it("a card whose batch failed, or that a newer read owns, keeps what it holds", () => {
    expect(mergeTrades([t(A, "old")], [], new Set([A]), new Set())).toEqual([t(A, "old")]);
    expect(mergeTrades([t(A, "old")], [t(A, "new")], new Set(), new Set([A]))).toEqual([t(A, "old")]);
  });

  it("counts a batch as landed only when its answer carries trades", async () => {
    fetchMock.mockResolvedValueOnce({ ok: true, json: async () => ({ asks: [], trades: [t(A, "x")] }) });
    expect([...(await fetchAsks([A])).landed]).toEqual([A]);
    fetchMock.mockResolvedValueOnce({ ok: true, json: async () => ({ asks: [] }) });
    expect((await fetchAsks([A])).landed.size).toBe(0);
    fetchMock.mockResolvedValueOnce({ ok: false, json: async () => null });
    expect((await fetchAsks([A])).landed.size).toBe(0);
  });
});
