import * as React from "react";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { swapToolsCopy } from "../../lib/copy/swap-tools";
import type { DeckDetailCard } from "../../lib/decks/grouping";
import { noteReader } from "../../lib/session/session-reads";
import type { StandInsRead } from "../../lib/swaps/gather";

const asOf = new Date("2026-09-20T00:00:00Z");
const cardRow = (name: string) => ({ oracleId: `id-${name}`, name, typeLine: "Instant", oracleText: "", keywords: [], cmc: 2, imageUri: null });
const standIn = (name: string, free: boolean) => ({
  card: cardRow(name), free, soft: 0, owned: free ? 1 : 0, cents: free ? null : 300, foilOnly: false,
  inclusion: null, synergy: null, shared: ["removal"], sharedThemes: [], extra: [], missing: [], once: [], rung: null, drawbacks: [], givesUp: [], credit: 1, advisory: 0, lostMethods: [], staysTapped: false, likeness: 0.5, fit: 0.5,
});
const READ = {
  job: { kind: "spell", roles: ["removal"], mv: 2 }, originalCents: 1500, jobRoles: ["removal"],
  picks: [{ ...standIn("Swords to Plowshares", true), soft: 1 }, standIn("Chaos Warp", false)], more: [],
  original: cardRow("Anguished Unmaking"), commanders: ["Gishath"], newestAsOf: asOf,
} as unknown as StandInsRead;

const { loadStandInsAction, takeStandInAction, undoSwapAction } = vi.hoisted(() => ({
  loadStandInsAction: vi.fn(), takeStandInAction: vi.fn(), undoSwapAction: vi.fn(),
}));
// `landOnReceipt` is a hold that outlives the sheet that starts it, so nothing in the component stops it
// when a test ends: its eased reveal arms a timer that fires into a torn-down jsdom (an unhandled
// error after every test has passed). The test owns what it started, so it keeps each hold's stop
// and ends them all after unmounting.
const holds = vi.hoisted(() => ({ stops: [] as Array<() => void> }));
vi.mock("./swap-receipt", async (original) => {
  const real = await original<typeof import("./swap-receipt")>();
  return {
    ...real,
    landOnReceipt: (swapId: string) => {
      const stop = real.landOnReceipt(swapId);
      holds.stops.push(stop);
      return stop;
    },
  };
});
// The sheet always reads friends' spares beside the stand-ins: none here, so it draws the shipped title and body.
beforeEach(() => {
  vi.stubGlobal("fetch", (url: string) =>
    String(url).startsWith("/api/friend-spares") ? Promise.resolve({ ok: true, json: async () => ({ spares: [] }) }) : Promise.reject(new Error("offline")));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  for (const stop of holds.stops.splice(0)) stop();
});
const { captureToolEvent } = vi.hoisted(() => ({ captureToolEvent: vi.fn() }));
vi.mock("../../lib/analytics/posthog", async (actual) => ({ ...(await actual<typeof import("../../lib/analytics/posthog")>()), captureToolEvent }));
vi.mock("../../lib/swaps/actions", () => ({ loadStandInsAction, takeStandInAction, undoSwapAction }));

// The trigger reports the list its stacked card would page, so the sheet's Prev/Next set is
// readable here. Kept as full objects (JSON), not just oracle ids: the sibling list carries
// each row's name and art (H23 carousel PR 1b), and a mock that reduced it to ids would still
// pass if the sheet reverted to bare ids and dropped that plumbing entirely.
vi.mock("../cards/card-detail-context", async (load) => {
  const actual = await load<typeof import("../cards/card-detail-context")>();
  return {
    ...actual,
    CardDetailTrigger: (props: React.ComponentProps<typeof actual.CardDetailTrigger>) => (
      <span data-siblings={JSON.stringify(props.siblings?.map((s) => (typeof s === "string" ? { oracleId: s } : s)) ?? [])}>
        <actual.CardDetailTrigger {...props} />
      </span>
    ),
  };
});

const { CardDetailProvider } = await import("../cards/card-detail-provider");
const { SwapToolsProvider, useSwapTools } = await import("../../lib/swaps/context");
const { StandInsSheet } = await import("./stand-ins-sheet");

const original = {
  oracleId: "id-Anguished Unmaking", name: "Anguished Unmaking", role: "removal", owned: false, quantity: 1, cardTypeGroup: "Instants",
  price: { cents: 1500, foilCents: null, etchedCents: null, asOf },
} as unknown as DeckDetailCard;

/** The receipts the provider holds, which the Shopping list draws. */
function Receipts() {
  return <div data-testid="receipts">{useSwapTools()?.receipts.map((r) => `${r.cut}>${r.add}:${r.free}`).join(",")}</div>;
}

const T = swapToolsCopy.sheet;
const takeButton = (add: string) => screen.getByRole("button", { name: T.takeAria(add, "Anguished Unmaking") });

async function open(card = original) {
  await act(async () => {
    render(
      <CardDetailProvider fetchCard={vi.fn().mockResolvedValue(null)}>
        <SwapToolsProvider deckId="d1" deckName="HD Gishath" storedLimitCents={null}>
          <StandInsSheet card={card} newestAsOf={asOf} onClose={() => {}} />
          <Receipts />
        </SwapToolsProvider>
      </CardDetailProvider>,
    );
  });
}

describe("StandInsSheet", () => {
  it("draws the head at once and the loading state while the list is read", async () => {
    loadStandInsAction.mockReturnValue(new Promise(() => {}));
    await open();
    expect(screen.getByText(swapToolsCopy.sheet.replacing("HD Gishath"))).toBeInTheDocument();
    expect(screen.getByText(swapToolsCopy.row.over("$10"))).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent(swapToolsCopy.sheet.loadingSpells("removal"));
  });

  it("draws the list kept from earlier at once; a failed re-read keeps it, and an answer with no list replaces it", async () => {
    noteReader("me");
    try {
      loadStandInsAction.mockReset().mockResolvedValue(READ);
      await open();
      cleanup();
      loadStandInsAction.mockRejectedValue(new Error("offline"));
      await open();
      expect(screen.getByText("Swords to Plowshares")).toBeInTheDocument();
      cleanup();
      loadStandInsAction.mockResolvedValue(null);
      await open();
      expect(screen.queryByText("Swords to Plowshares")).toBeNull();
      expect(screen.getByRole("alert")).toBeInTheDocument();
    } finally {
      noteReader(null);
    }
  });

  it("says a Game Changer's closest match is a step down, over its picks only", async () => {
    const changer = { ...original, facts: ["gameChanger"] } as unknown as DeckDetailCard;
    loadStandInsAction.mockResolvedValue(READ);
    await open(changer);
    expect(screen.getByTestId("stand-ins-game-changer")).toHaveTextContent(T.leadGameChanger("Anguished Unmaking"));
    cleanup();
    await open();
    expect(screen.queryByTestId("stand-ins-game-changer")).toBeNull();
    cleanup();
    loadStandInsAction.mockResolvedValue({ ...READ, picks: [] });
    await open(changer);
    expect(screen.queryByTestId("stand-ins-game-changer")).toBeNull();
  });

  it("leads with the picks: rules text, price, what it saves, what it keeps and costs, and the first marked closest", async () => {
    loadStandInsAction.mockResolvedValue({ ...READ, picks: [
      { ...standIn("Swords to Plowshares", true), soft: 1 },
      { ...standIn("Chaos Warp", false), card: { ...cardRow("Chaos Warp"), oracleText: "Shuffle target permanent away.", cmc: 3 } },
    ] });
    await open();
    const sheet = screen.getByTestId("stand-ins-sheet");
    expect(within(sheet).getAllByRole("heading", { level: 4 }).map((h) => h.textContent)).toEqual([T.closestTo("Anguished Unmaking")]);
    const [swords, warp] = within(sheet).getAllByTestId("stand-in-pick");
    expect(swords).toHaveTextContent(T.closestMatch);
    expect(swords).toHaveTextContent(T.free);
    // The free copy a draft holds carries the shipped marker; the row to buy carries none.
    expect(swords.textContent).toMatch(/1 in a draft/);
    expect(warp).not.toHaveTextContent(T.closestMatch);
    expect(warp.textContent).not.toMatch(/in a draft/);
    expect(warp).toHaveTextContent("Shuffle target permanent away.");
    expect(warp).toHaveTextContent(T.saves("$12.00"));
    expect(warp.querySelector('[data-fact="keeps"]')).toHaveTextContent(T.keeps.jobs(T.job.removal));
    expect(warp.querySelector('[data-fact="costs"]')).toHaveTextContent(T.costs.moreMana(1));
    expect(within(sheet).getByText(/Cheapest printing of each, from Mana Pool/)).toBeInTheDocument();
    expect(screen.queryByRole("status")).toBeNull();
    // Nothing behind a press, so no press.
    expect(within(sheet).queryByRole("button", { name: /^See / })).toBeNull();
  });

  it("holds the replaced card's lines open while the list is read, then prints its text", async () => {
    let land!: (r: unknown) => void;
    loadStandInsAction.mockReturnValue(new Promise((r) => { land = r; }));
    await open();
    expect(screen.getByTestId("replacing-rules-loading")).toBeInTheDocument();
    await act(async () => land({ ...READ, original: { ...cardRow("Anguished Unmaking"), oracleText: "Exile target nonland permanent." } }));
    expect(screen.queryByTestId("replacing-rules-loading")).toBeNull();
    expect(screen.getByTestId("stand-ins-replacing")).toHaveTextContent("Exile target nonland permanent.");
  });

  const TEN = Array.from({ length: 10 }, (_, i) => standIn(`Removal ${i + 1}`, false));

  it("keeps the rest behind See more, opens them in place and folds them again", async () => {
    loadStandInsAction.mockReset().mockResolvedValue({ ...READ, more: TEN });
    await open();
    const sheet = screen.getByTestId("stand-ins-sheet");
    expect(within(sheet).queryAllByTestId("stand-in-row")).toHaveLength(0);
    const toggle = within(sheet).getByRole("button", { name: T.seeMore(10) });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(toggle);
    expect(within(sheet).getAllByTestId("stand-in-row")).toHaveLength(10);
    expect(within(sheet).getByRole("heading", { level: 4, name: T.alsoLook })).toBeInTheDocument();
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(toggle).toHaveTextContent(T.showFewer);
    fireEvent.click(toggle);
    expect(within(sheet).queryAllByTestId("stand-in-row")).toHaveLength(0);
    // One read: the press asks the server for nothing.
    expect(loadStandInsAction).toHaveBeenCalledTimes(1);
  });

  it("says nothing cheaper comes close when there is no pick, over the cards that do part of the job", async () => {
    loadStandInsAction.mockReset().mockResolvedValue({ ...READ, picks: [], more: TEN });
    await open();
    expect(screen.getByRole("heading", { name: T.noneClose.heading })).toBeInTheDocument();
    expect(screen.getByTestId("stand-ins-none-close")).toHaveTextContent(T.noneClose.body("Anguished Unmaking"));
    fireEvent.click(screen.getByRole("button", { name: T.seePart(10) }));
    expect(screen.getAllByTestId("stand-in-row")).toHaveLength(10);
  });

  // A taken row is drawn wherever it is: folding the rest keeps it, with its Undo swap.
  it("keeps a row taken from the rest when they are folded", async () => {
    loadStandInsAction.mockReset().mockResolvedValue({ ...READ, more: TEN });
    takeStandInAction.mockResolvedValue({ ok: true, swapId: "s7", addWasFree: false, cutLeft: 0 });
    await open();
    fireEvent.click(screen.getByRole("button", { name: T.seeMore(10) }));
    await act(async () => takeButton("Removal 7").click());
    fireEvent.click(screen.getByRole("button", { name: T.showFewer }));
    expect(screen.getByTestId("stand-in-taken")).toHaveTextContent("Removal 7");
    expect(screen.queryAllByTestId("stand-in-row")).toHaveLength(0);
  });

  // Close-out ruling 8: the stacked card pages only the rows the sheet is showing.
  it("pages the stacked card over the picks, and over the rest too once they are open", async () => {
    loadStandInsAction.mockReset().mockResolvedValue({ ...READ, more: TEN });
    await open();
    const sheet = screen.getByTestId("stand-ins-sheet");
    const paged = () => JSON.parse(within(sheet).getByText("Chaos Warp").closest("[data-siblings]")!.getAttribute("data-siblings")!);
    const sibling = (r: ReturnType<typeof standIn>) => ({ oracleId: r.card.oracleId, name: r.card.name, imageUri: r.card.imageUri });
    // Each carries its own name and art (H23 carousel PR 1b), not just its id.
    expect(paged()).toEqual(READ.picks.map((r) => ({ oracleId: r.card.oracleId, name: r.card.name, imageUri: r.card.imageUri })));
    fireEvent.click(screen.getByRole("button", { name: T.seeMore(10) }));
    expect(paged().slice(2)).toEqual(TEN.map(sibling));
  });

  it("counts an opening, See more and a take, never the card", async () => {
    captureToolEvent.mockClear();
    loadStandInsAction.mockReset().mockResolvedValue({ ...READ, more: TEN });
    takeStandInAction.mockResolvedValue({ ok: true, swapId: "s1", addWasFree: false, cutLeft: 0 });
    await open();
    fireEvent.click(screen.getByRole("button", { name: T.seeMore(10) }));
    await act(async () => takeButton("Chaos Warp").click());
    expect(captureToolEvent.mock.calls).toEqual([
      ["stand_ins_shown", { picks: "2" }], ["stand_ins_more", { picks: "2" }], ["stand_in_taken", { from: "later_pick" }],
    ]);
  });

  // Close-out ruling 7: a card with no art hatches, the head's and a pick's apart.
  it("hatches the head's picture and each pick's with their own tokens when there is no art", async () => {
    loadStandInsAction.mockReset().mockResolvedValue(READ);
    await open();
    const face = (el: Element) => el.querySelector(".aspect-\\[63\\/88\\]")!.getAttribute("style");
    expect(face(screen.getAllByTestId("stand-in-pick")[1])).toContain("repeating-linear-gradient(135deg, var(--elevated) 0 3px, var(--border) 3px 6px)");
    expect(face(screen.getByTestId("stand-ins-replacing"))).toContain("repeating-linear-gradient(135deg, var(--border) 0 3px, var(--surface-raised) 3px 6px)");
  });

  it("offers another try when the read fails, and reads again on it", async () => {
    loadStandInsAction.mockReset();
    loadStandInsAction.mockResolvedValueOnce(null).mockResolvedValueOnce(READ);
    await open();
    await act(async () => screen.getByRole("button", { name: swapToolsCopy.sheet.retry }).click());
    expect(loadStandInsAction).toHaveBeenCalledTimes(2);
    expect(screen.getByText("Chaos Warp")).toBeInTheDocument();
  });

  describe("Take", () => {
    // The take replaces the row the reader pressed in, so the focused control leaves the document.
    // Focus lands on the taken row rather than falling to <body> (orchestrator, 2026-10-05).
    it("moves focus to the taken row once the take replaces the row it was on", async () => {
      loadStandInsAction.mockReset().mockResolvedValue(READ);
      takeStandInAction.mockResolvedValue({ ok: true, swapId: "s1", addWasFree: false, cutLeft: 0 });
      await open();
      const button = takeButton("Chaos Warp");
      button.focus();
      await act(async () => button.click());
      expect(document.activeElement).toBe(screen.getByTestId("stand-in-taken"));
    });

    it("moves focus back to the row's Take once Undo gives the taken row back", async () => {
      loadStandInsAction.mockReset().mockResolvedValue(READ);
      takeStandInAction.mockResolvedValue({ ok: true, swapId: "s1", addWasFree: false, cutLeft: 0 });
      undoSwapAction.mockResolvedValue({ ok: true });
      await open();
      await act(async () => takeButton("Chaos Warp").click());
      const undo = screen.getByRole("button", { name: swapToolsCopy.row.undoSwapAria("Anguished Unmaking", "Chaos Warp") });
      undo.focus();
      await act(async () => undo.click());
      expect(document.activeElement).toBe(takeButton("Chaos Warp"));
    });

    it("leaves focus where it is when the take did not take it away", async () => {
      loadStandInsAction.mockReset().mockResolvedValue(READ);
      takeStandInAction.mockResolvedValue({ ok: true, swapId: "s1", addWasFree: false, cutLeft: 0 });
      await open();
      const heading = screen.getByRole("heading", { level: 2 });
      heading.focus();
      await act(async () => takeButton("Chaos Warp").click());
      expect(document.activeElement).toBe(heading);
    });

    it("lands the taken row, puts Take away on the others, leaves a receipt, and undoes", async () => {
      loadStandInsAction.mockReset().mockResolvedValue(READ);
      takeStandInAction.mockResolvedValue({ ok: true, swapId: "s1", addWasFree: false, cutLeft: 0 });
      undoSwapAction.mockResolvedValue({ ok: true });
      await open();
      await act(async () => takeButton("Chaos Warp").click());
      expect(takeStandInAction).toHaveBeenCalledWith("d1", "id-Anguished Unmaking", "id-Chaos Warp");
      expect(screen.getByTestId("stand-in-taken")).toHaveTextContent("Chaos Warp");
      expect(screen.queryByRole("button", { name: T.takeAria("Swords to Plowshares", "Anguished Unmaking") })).toBeNull();
      expect(screen.getByText(T.takenNote("Anguished Unmaking"))).toBeInTheDocument();
      expect(screen.getByTestId("receipts")).toHaveTextContent("Anguished Unmaking>Chaos Warp:false");
      await act(async () => screen.getByRole("button", { name: swapToolsCopy.row.undoSwapAria("Anguished Unmaking", "Chaos Warp") }).click());
      expect(undoSwapAction).toHaveBeenCalledWith("s1");
      expect(screen.queryByTestId("stand-in-taken")).toBeNull();
      expect(screen.getByTestId("receipts")).toHaveTextContent(/^$/);
      expect(takeButton("Swords to Plowshares")).toBeInTheDocument();
    });

    // Close-out ruling 2: closed after a take from a Shopping row, focus lands on the receipt, not the page.
    it.each([
      ["a Shopping row", false, true],
      ["the card's door, which closes back onto the card", true, false],
    ])("from %s, closing after a take lands on the receipt (%s)", async (_, fromCard, lands) => {
      loadStandInsAction.mockReset().mockResolvedValue(READ);
      takeStandInAction.mockResolvedValue({ ok: true, swapId: "s1", addWasFree: false, cutLeft: 0 });
      // jsdom lays nothing out; the helper takes the visible copy of the receipt.
      const rects = vi.spyOn(Element.prototype, "getClientRects").mockReturnValue([{}] as unknown as DOMRectList);
      const { SwapReceiptRow } = await import("./swap-receipt");
      function Host() {
        const tools = useSwapTools();
        const [shown, setShown] = React.useState(true);
        return (
          <>
            {shown ? <StandInsSheet card={original} newestAsOf={asOf} onClose={() => setShown(false)} fromCard={fromCard} /> : null}
            {tools?.receipts.map((r) => <SwapReceiptRow key={r.swapId} receipt={r} />)}
          </>
        );
      }
      try {
        await act(async () => {
          render(
            <CardDetailProvider fetchCard={vi.fn().mockResolvedValue(null)}>
              <SwapToolsProvider deckId="d1" deckName="HD Gishath" storedLimitCents={null}><Host /></SwapToolsProvider>
            </CardDetailProvider>,
          );
        });
        await act(async () => takeButton("Chaos Warp").click());
        await act(async () => screen.getAllByRole("button", { name: fromCard ? T.backToCardAria("Anguished Unmaking") : T.closeAria })[0].click());
        await act(async () => { await new Promise((r) => requestAnimationFrame(() => r(null))); });
        const undo = screen.getByRole("button", { name: swapToolsCopy.row.undoSwapAria("Anguished Unmaking", "Chaos Warp") });
        expect(document.activeElement === undo).toBe(lands);
      } finally {
        rects.mockRestore();
      }
    });

    it("lands on the receipt when the sheet was closed while the take was still in flight", async () => {
      loadStandInsAction.mockReset().mockResolvedValue(READ);
      let land!: (r: unknown) => void;
      takeStandInAction.mockReturnValueOnce(new Promise((r) => { land = r; }));
      const rects = vi.spyOn(Element.prototype, "getClientRects").mockReturnValue([{}] as unknown as DOMRectList);
      const { SwapReceiptRow } = await import("./swap-receipt");
      function Host() {
        const tools = useSwapTools();
        const [shown, setShown] = React.useState(true);
        return (
          <>
            {shown ? <StandInsSheet card={original} newestAsOf={asOf} onClose={() => setShown(false)} /> : null}
            {tools?.receipts.map((r) => <SwapReceiptRow key={r.swapId} receipt={r} />)}
          </>
        );
      }
      try {
        await act(async () => {
          render(
            <CardDetailProvider fetchCard={vi.fn().mockResolvedValue(null)}>
              <SwapToolsProvider deckId="d1" deckName="HD Gishath" storedLimitCents={null}><Host /></SwapToolsProvider>
            </CardDetailProvider>,
          );
        });
        await act(async () => takeButton("Chaos Warp").click());
        await act(async () => screen.getByRole("button", { name: T.closeAria }).click());
        await act(async () => land({ ok: true, swapId: "s2", addWasFree: false, cutLeft: 0 }));
        await act(async () => { await new Promise((r) => requestAnimationFrame(() => r(null))); });
        const undo = screen.getByRole("button", { name: swapToolsCopy.row.undoSwapAria("Anguished Unmaking", "Chaos Warp") });
        expect(document.activeElement).toBe(undo);
      } finally {
        rects.mockRestore();
      }
    });

    it("starts one swap for two presses before the first lands, and holds every Take while it runs", async () => {
      loadStandInsAction.mockReset().mockResolvedValue(READ);
      let land: (v: unknown) => void = () => {};
      takeStandInAction.mockReset().mockReturnValue(new Promise((r) => { land = r; }));
      await open();
      // Both presses in one frame, before a render can disable anything: only the ref can refuse the second.
      await act(async () => {
        takeButton("Chaos Warp").click();
        takeButton("Swords to Plowshares").click();
      });
      expect(takeStandInAction).toHaveBeenCalledTimes(1);
      expect(takeButton("Swords to Plowshares")).toBeDisabled();
      await act(async () => land({ ok: true, swapId: "s1", addWasFree: false, cutLeft: 0 }));
      expect(screen.getByTestId("receipts")).toHaveTextContent("Anguished Unmaking>Chaos Warp:false");
    });

    // Hugh, 2026-10-03: `Taking…` grew the button into the price beside it. The busy edge runs under the
    // label instead, which keeps its box, and the accessible name stays the button's own.
    it("draws the busy edge on Take while its swap runs, with aria-busy and its name unchanged", async () => {
      loadStandInsAction.mockReset().mockResolvedValue(READ);
      let land: (v: unknown) => void = () => {};
      takeStandInAction.mockReset().mockReturnValue(new Promise((r) => { land = r; }));
      await open();
      await act(async () => takeButton("Chaos Warp").click());
      const busy = takeButton("Chaos Warp");
      expect(busy).toHaveAttribute("aria-busy", "true");
      expect(busy.querySelector("[data-busy-edge]")).not.toBeNull();
      expect(busy.querySelector("[data-pending-mark]")).toBeNull();
      expect(busy).not.toHaveTextContent("Taking");
      expect(takeButton("Swords to Plowshares")).not.toHaveAttribute("aria-busy");
      await act(async () => land({ ok: true, swapId: "s1", addWasFree: false, cutLeft: 0 }));
    });

    it("names the cause of a refusal only when the swap body reported it (F11)", async () => {
      loadStandInsAction.mockReset().mockResolvedValue(READ);
      takeStandInAction.mockResolvedValueOnce({ ok: false, reason: "cutGone" }).mockResolvedValueOnce({ ok: false, reason: "addHeld" });
      await open();
      await act(async () => takeButton("Chaos Warp").click());
      expect(screen.getByRole("alert")).toHaveTextContent(T.refused.body("HD Gishath", "Anguished Unmaking", "Chaos Warp"));
      // The row stays live: Take is still there on the refused row.
      await act(async () => takeButton("Chaos Warp").click());
      expect(screen.getByRole("alert")).toHaveTextContent(T.refused.bodyPlain("Anguished Unmaking", "Chaos Warp"));
      expect(screen.getByRole("alert")).not.toHaveTextContent("another tab");
      await act(async () => screen.getByRole("button", { name: T.refused.close }).click());
      expect(screen.queryByRole("alert")).toBeNull();
    });

    it("says a thrown take failed, under its row, and changes nothing", async () => {
      loadStandInsAction.mockReset().mockResolvedValue(READ);
      takeStandInAction.mockRejectedValueOnce(new Error("boom"));
      await open();
      await act(async () => takeButton("Chaos Warp").click());
      expect(screen.getByRole("alert")).toHaveTextContent(T.takeFailed);
      expect(screen.queryByTestId("stand-in-taken")).toBeNull();
    });
  });
});

// Swap tools v2, item 5: a stand-in previews its card on hover, as a decklist row does, and a press puts the box
// away so it cannot sit over the card the press stacks. A pick, which prints its rules text, previews from its
// picture and name only.
describe("StandInsSheet row preview", () => {
  const ART = "https://cards.example/chaos-warp.jpg";
  const withArt = {
    ...READ,
    picks: [], more: [{ ...standIn("Chaos Warp", false), card: { ...cardRow("Chaos Warp"), imageUri: ART } }],
  } as unknown as StandInsRead;

  it("opens the card's preview once the pointer moves, after the hover delay, and a press closes it", async () => {
    Object.defineProperty(window, "matchMedia", {
      writable: true, configurable: true,
      value: (query: string) => ({
        matches: query === "(hover: hover)", media: query, onchange: null,
        addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {},
        dispatchEvent: () => false,
      }),
    });
    loadStandInsAction.mockResolvedValue(withArt);
    await open();
    fireEvent.click(screen.getByRole("button", { name: T.seePart(1) }));
    vi.useFakeTimers();
    try {
      const row = within(screen.getByTestId("stand-ins-sheet")).getByText("Chaos Warp").closest('[data-testid="stand-in-row"]')!;
      // Close-out ruling 3: a row drawn under a resting pointer previews nothing until it moves.
      fireEvent.mouseEnter(row, { clientX: 300, clientY: 300 });
      fireEvent.mouseMove(row, { clientX: 300, clientY: 300 });
      act(() => void vi.advanceTimersByTime(1000));
      expect(screen.queryByTestId("hover-preview")).toBeNull();
      fireEvent.mouseMove(row, { clientX: 306, clientY: 300 });
      act(() => void vi.advanceTimersByTime(240));
      const box = screen.getByTestId("hover-preview");
      expect(box.getAttribute("style")).toContain(ART);
      fireEvent.pointerDown(row);
      act(() => void vi.advanceTimersByTime(1000));
      expect(screen.queryByTestId("hover-preview")).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  // Hugh's staging walk (2026-10-03): every stand-in previewed and the card being replaced did not.
  it("previews the card being replaced, like every stand-in below it", async () => {
    const ORIGINAL_ART = "https://cards.example/anguished-unmaking.jpg";
    Object.defineProperty(window, "matchMedia", {
      writable: true, configurable: true,
      value: (query: string) => ({
        matches: query === "(hover: hover)", media: query, onchange: null,
        addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {},
        dispatchEvent: () => false,
      }),
    });
    const read = withArt as unknown as { original: Record<string, unknown> };
    loadStandInsAction.mockResolvedValue({ ...read, original: { ...read.original, imageUri: ORIGINAL_ART } } as unknown as StandInsRead);
    await open();
    vi.useFakeTimers();
    try {
      const line = within(screen.getByTestId("stand-ins-replacing")).getByText("Anguished Unmaking").closest("button")!;
      fireEvent.mouseEnter(line, { clientX: 200, clientY: 120 });
      fireEvent.mouseMove(line, { clientX: 206, clientY: 120 });
      act(() => void vi.advanceTimersByTime(240));
      expect(screen.getByTestId("hover-preview").getAttribute("style")).toContain(ORIGINAL_ART);
      fireEvent.pointerDown(line);
      act(() => void vi.advanceTimersByTime(1000));
      expect(screen.queryByTestId("hover-preview")).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });
});
