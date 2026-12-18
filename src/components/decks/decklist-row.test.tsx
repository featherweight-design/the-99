import { foilPartSentence } from "../../lib/copy/foil-mark";
import { deckNoticesCopy } from "../../lib/copy/notices";
import { act, cleanup, fireEvent, render, screen, within } from "../../test-utils/render-with-row-wiring";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { addPanelCopy, ownedStateCopy } from "../../lib/copy/decks-builder";
import type { Availability } from "../../lib/decks/availability";
import type { DeckDetailCard } from "../../lib/decks/grouping";
import { DECK_REMOVE_FALLBACK_MESSAGE } from "../../lib/decks/mutation-result";
import type { DeckDetail } from "../../lib/decks/read";
import type { DeckMutationResult } from "../../lib/decks/mutation-result";
import type { DraftState } from "../../lib/decks/draft-shape";
import { COMMITTED } from "./__fixtures__/draft-state";
import { CardDetailProvider, cardDetailCopy } from "../cards/card-detail-provider";
// The modal is loaded on demand; loaded here, after the mocks, a press draws it in the same tick.
await (await import("../cards/card-detail-provider")).warmCardModal();
import { spokenManaCost } from "../../lib/copy/card-surfaces";
import { availabilityCopy } from "../../lib/copy/availability";
import { deckImportCopy } from "../../lib/copy/deck-import";
import { deckVersioningCopy } from "../../lib/copy/deck-versioning";
import { PendingChangeProvider } from "./pending-change";
import { COST_TRACK } from "../ui/cost-pips";
import { proxyCopy } from "../../lib/copy/proxies";
import { markerAria } from "../ui/availability-marker";
import { cardMarkCopy } from "../../lib/copy/card-mark";
import { recommendedMix } from "../../lib/decks/mix";
import { swapToolsCopy } from "../../lib/copy/swap-tools";
import { gotItCopy } from "../../lib/copy/i-got-it";
import { SwapToolsProvider, useSwapTools } from "../../lib/swaps/context";
import { OVER_LIMIT_RING } from "./buy-tag";
import { FriendSparesProvider } from "../social/spare-markers";
import { spareCopy } from "../../lib/copy/social";

/** The asserted baseline, through the real function rather than restated — a hand-built
 *  literal drifts from the type the moment a field is added, which is how 120 of these broke. */
const TEST_MIX = recommendedMix(null, false);

const { addCardToDeck, removeCardFromDeck, keepAutoCard, discardDeckDraft } = vi.hoisted(() => ({
  addCardToDeck: vi.fn(),
  removeCardFromDeck: vi.fn(),
  keepAutoCard: vi.fn(),
  discardDeckDraft: vi.fn(),
}));
// The Tuning tab's hub reads on open (tool discovery B2); this test presses the tab and needs no reading.
vi.mock("../../app/decks/tuning-hub-actions", () => ({
  readTuningHub: vi.fn(async () => null),
  readTuningHistory: vi.fn(async () => null),
  readTuningPastRun: vi.fn(async () => null),
}));
vi.mock("../../app/decks/actions", () => ({
  createDeck: vi.fn(),
  getDeckSuggestions: vi.fn(async () => ({ suggestions: [], degraded: false })),
  addCardToDeck,
  removeCardFromDeck,
  keepAutoCard,
  discardDeckDraft,
  deleteDeck: vi.fn(),
  renameDeck: vi.fn(),
}));

// The ⇄ opens the stand-ins sheet, which reads its list through this action.
const { loadStandInsAction } = vi.hoisted(() => ({ loadStandInsAction: vi.fn(async () => null) }));
vi.mock("../../lib/swaps/actions", () => ({ loadStandInsAction, setShoppingLimitAction: vi.fn() }));

// The shell mounts Consider, whose degraded banner refreshes the route.
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }), usePathname: () => "/decks/d1" }));
vi.mock("../../app/moments-actions", () => ({ spendMomentAction: async () => {} }));

// I got it's confirm reads its choices and writes through these; the row tests only open it.
vi.mock("../../app/collection/edit-actions", () => ({ loadPrintingChoices: vi.fn(async () => []) }));
vi.mock("../../app/decks/mark-bought-actions", () => ({ markBought: vi.fn() }));
// The receipt's undo checks and writes through these.
vi.mock("../../app/collection/history-actions", () => ({ previewRevert: vi.fn(), revertCollectionEntry: vi.fn() }));

const { DecklistRow } = await import("./decklist-row");
const { HoverPreviewProvider } = await import("./hover-preview");
const { GotItProvider } = await import("./got-it");
const { BuilderShell } = await import("./builder-shell");

// Several tests hold a mutation mid-flight on purpose, since the optimistic
// override only exists while its action is unsettled. That override outlives
// the test unless the action is settled: React keeps it alive across the
// unmount, and the next tree inherits a card list it never asked for. Settling
// every outstanding one here is what keeps this file order-independent.
const outstanding: Array<() => void> = [];

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  outstanding.push(() => resolve(undefined as T));
  return { promise, resolve };
}

afterEach(async () => {
  const settle = outstanding.splice(0);
  await act(async () => {
    settle.forEach((resolve) => resolve());
  });
});

const card = {
  oracleId: "sol-ring",
  name: "Sol Ring",
  owned: true,
  quantity: 1,
} as DeckDetailCard;

function clickRemove(name = addPanelCopy.row.removeAria("Sol Ring")) {
  return act(async () => {
    screen.getByRole("button", { name }).click();
  });
}

beforeEach(() => {
  removeCardFromDeck.mockReset();
  addCardToDeck.mockReset();
  keepAutoCard.mockReset();
  discardDeckDraft.mockReset();
  localStorage.clear();
});

// These rows wrap their card name in CardDetailTrigger (#127), which needs the
// provider's context; the mutation behaviour under test is independent of it.
function renderRow(ui: React.ReactNode) {
  render(
    <CardDetailProvider fetchCard={vi.fn().mockResolvedValue(null)}>{ui}</CardDetailProvider>,
  );
}

describe("DecklistRow", () => {
  // Removal takes one copy, so a stack keeps its row; hiding it would blank a
  // line the deck still holds eight of.
  it("keeps the row when more than one copy remains", async () => {
    const pending = deferred<void>();
    removeCardFromDeck.mockReturnValue(pending.promise);

    renderRow(<DecklistRow deckId="d1" card={{ ...card, quantity: 9 }}  newestAsOf={null}/>);
    await clickRemove(addPanelCopy.row.removeCopyAria("Sol Ring", 9));

    expect(screen.getByText("Sol Ring")).toBeInTheDocument();
    // A stack is its own receipt, so no undo row is drawn for one.
    expect(screen.queryByText(addPanelCopy.undo.removed("Sol Ring"))).not.toBeInTheDocument();

    await act(async () => {
      pending.resolve();
    });
  });

  it("brings the card back and explains when the removal fails", async () => {
    removeCardFromDeck.mockRejectedValue(new Error("boom"));

    renderRow(<DecklistRow deckId="d1" card={card}  newestAsOf={null}/>);
    await clickRemove();

    expect(screen.getByText("Sol Ring")).toBeInTheDocument();
    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent(DECK_REMOVE_FALLBACK_MESSAGE);
    // role="alert" carries the implicit assertive live region; no aria-live needed.
    expect(alert).not.toHaveAttribute("aria-live");
  });
});

// #179 — a phone deck could be filled and never emptied: the ✕ was `hidden
// md:block`. The glyph is unchanged; the target is the padding around it.
describe("DecklistRow remove control (#179)", () => {
  it("renders the ✕ at every width as a 26px column", () => {
    renderRow(<DecklistRow deckId="d1" card={card}  newestAsOf={null}/>);

    const remove = screen.getByRole("button", { name: addPanelCopy.row.removeAria("Sol Ring") });
    expect(remove.className).not.toContain("hidden");
    expect(remove.className).toContain("w-[26px]");
    expect(remove.className).toContain("text-[13px]");
  });

  it("says which of the two outcomes a multi-copy remove has", () => {
    renderRow(<DecklistRow deckId="d1" card={{ ...card, quantity: 8 }}  newestAsOf={null}/>);

    expect(
      screen.getByRole("button", { name: "Remove one copy of Sol Ring, 8 in deck" }),
    ).toBeInTheDocument();
  });

  // Addendum C5: one row per card, the count inline after the name — not a
  // second "+N more" row, which the desktop two-column grid could flow into the
  // other column, away from the card it describes.
  it("carries the count on the card's own row", () => {
    renderRow(<DecklistRow deckId="d1" card={{ ...card, quantity: 37 }}  newestAsOf={null}/>);

    expect(screen.getByText("×37")).toBeInTheDocument();
    expect(screen.queryByText(/more$/)).not.toBeInTheDocument();
  });

  // The name block is what grows to fill the row, not the name itself: a
  // growing trigger would strand the count at the row's right edge, away from
  // the text it counts.
  // Both shells: the row with a meta line puts the growing box one level up,
  // and the count still has to ride the name rather than the row's edge.
  it.each([
    ["with a meta line", "Sorceries"],
    ["without one", "Lands"],
  ])("keeps the count beside the name text, %s", (_label, cardTypeGroup) => {
    renderRow(
      <DecklistRow
        deckId="d1"
        card={{ ...card, quantity: 37, manaCost: null, cardTypeGroup } as DeckDetailCard}
       newestAsOf={null}/>,
    );

    const count = screen.getByText("×37");
    const name = screen.getByRole("button", { name: cardDetailCopy.triggerAria("Sol Ring") });
    expect(count.parentElement).toBe(name.parentElement);
    expect(name.className).not.toContain("flex-auto");
    expect(name.closest(".flex-auto")).not.toBeNull();
  });

  // The ✕'s aria already says "37 in deck", so a reader that also voiced the
  // glyph would say the number twice.
  it("keeps the count out of the accessible name", () => {
    renderRow(<DecklistRow deckId="d1" card={{ ...card, quantity: 37 }}  newestAsOf={null}/>);

    expect(screen.getByText("×37")).toHaveAttribute("aria-hidden");
  });

  it("draws no count on a single copy", () => {
    renderRow(<DecklistRow deckId="d1" card={card}  newestAsOf={null}/>);

    expect(screen.queryByText(/^×/)).not.toBeInTheDocument();
  });
});

// #185 — the removed row is replaced in place rather than unmounting.
describe("DecklistRow undo row (#185)", () => {
  it("puts the card back through the same add the tile makes", async () => {
    const pending = deferred<DeckMutationResult>();
    addCardToDeck.mockReturnValue(pending.promise);

    renderRow(<DecklistRow deckId="d1" card={card} spent  newestAsOf={null}/>);
    await act(async () => {
      screen.getByRole("button", { name: addPanelCopy.undo.actionAria("Sol Ring") }).click();
    });

    expect(addCardToDeck).toHaveBeenCalledWith("d1", "sol-ring", { relock: true });
    expect(removeCardFromDeck).not.toHaveBeenCalled();

    await act(async () => {
      pending.resolve({ ok: true });
    });
  });

  // The receipt's look is now the shared `UndoShell` (hide a commander, README §2, reuses it): drawn exactly as it
  // shipped. The row's marker, its sunken dashed shell over the caller's own row shell, the dot-width spacer, the
  // mono name, and the accent Undo with its touch hit.
  it("draws the receipt as it shipped", () => {
    renderRow(<DecklistRow deckId="d1" card={card} spent newestAsOf={null} />);

    const label = screen.getByText(addPanelCopy.undo.removed("Sol Ring"));
    expect(label).toHaveClass("font-mono", "text-[12px]", "text-fg-locked", "flex-1", "text-ellipsis");
    const row = label.parentElement as HTMLElement;
    expect(row).toHaveAttribute("data-decklist-row");
    expect(row).toHaveClass("bg-surface-sunken", "border", "border-dashed", "border-border-strong");
    expect(row.firstElementChild).toHaveAttribute("aria-hidden", "true");
    expect(row.firstElementChild).toHaveClass("w-[8px]", "h-[8px]");
    const undo = within(row).getByRole("button", { name: addPanelCopy.undo.actionAria("Sol Ring") });
    expect(undo).toHaveTextContent(addPanelCopy.undo.action);
    expect(undo).toHaveClass("text-accent-text", "border-b-accent-shadow", "relative");
    // The frame takes no focus of its own: only the commander row's refusal moves focus to it.
    expect(row.parentElement).not.toHaveAttribute("tabindex");
  });
});

// #43 — the marker rides the row it annotates and never gates it.
describe("DecklistRow availability marker (#43)", () => {
  // A deck's own decklist is a self-excluded vantage, so `free` is already net
  // of this deck's own claim. It is never `owned - hard` here — the SQL says so
  // and the row is only ever handed the answer.
  const avail = (free: number, names: string[] = []): Availability => ({
    owned: 1,
    hard: names.length,
    soft: 0,
    free,
    claims: names.map((n, i) => ({ id: `d${i + 1}`, name: n, quantity: 1, mature: true, pending: false, commander: false, senior: true })),
  });

  it("carries no marker when the card is free", () => {
    renderRow(<DecklistRow deckId="d1" card={{ ...card, availability: avail(2) }}  newestAsOf={null}/>);

    expect(screen.queryByText(/free|in a draft|in a brew|short/)).toBeNull();
  });

  // Self-exclusion makes the hard state unreachable on a deck's own list
  // (design table row 4.9), so a genuine conflict arrives as over-committed.
  // Count-only in both views since #354: the other claimant is named by the
  // card modal's allocation receipt, not by this row.
  it("carries the marker when another committed deck wants the same copy", () => {
    renderRow(
      <DecklistRow deckId="d1" card={{ ...card, availability: avail(-1, ["Atraxa"]) }}  newestAsOf={null}/>,
    );

    expect(screen.getByText("short")).toBeInTheDocument();
    expect(document.querySelector("[data-deck-name]")).toBeNull();
  });

  // Hugh, 2026-09-28: the deck page is the ONE place a single missing copy reads a bare `short`.
  // Pinned across two hosts in one test, because the rule is the pair: the same shortfall drawn
  // by /collection's row reads `short 1`, the default every surface off the deck page takes.
  it("draws a bare `short` here, where /collection's row draws `short 1`", async () => {
    const shortOne = avail(-1, ["Atraxa"]);
    renderRow(<DecklistRow deckId="d1" card={{ ...card, availability: shortOne }} newestAsOf={null} />);
    expect(screen.getByText("short")).toBeInTheDocument();
    cleanup();
    const { RowsView } = await import("../collection/rows-view");
    render(
      <RowsView
        cards={[{
          oracleId: "o1", name: "Smothering Tithe", typeLine: "Enchantment", manaCost: "{3}{W}",
          rarity: "rare", colorIdentity: ["W"], imageUri: null, printedName: null,
          quantity: 1, setCounts: [], primarySetCode: "RVR",
          availability: { owned: 1, hard: 2, soft: 0, free: -1, claims: shortOne.claims },
        }]}
        totalCards={1}
        onShowMore={() => {}}
        onOpen={() => {}}
      />,
    );
    expect(screen.getByText(availabilityCopy.marker.over(1))).toBeInTheDocument();
  });

  // M7 (discovery R1): the marker is Card assignments' moment while it draws `short`, and never `none free`.
  describe("Card assignments' moment", () => {
    let notify: ((entries: { target: Element; isIntersecting: boolean }[]) => void) | null = null;
    class FakeObserver {
      constructor(cb: (entries: { target: Element; isIntersecting: boolean }[]) => void) {
        notify = cb;
      }
      observe() {}
      unobserve() {}
      disconnect() {}
    }
    beforeEach(() => {
      vi.useFakeTimers();
      vi.stubGlobal("IntersectionObserver", FakeObserver);
      window.localStorage.clear();
    });
    afterEach(() => {
      vi.useRealTimers();
      vi.unstubAllGlobals();
      notify = null;
    });
    async function mountWith(availability: Availability) {
      const { MomentsProvider, ARRIVE_MS } = await import("../moments/moments-provider");
      renderRow(
        <MomentsProvider live={["card-assignments"]} spent={[]}>
          <DecklistRow deckId="d1" card={{ ...card, availability }} newestAsOf={null} />
        </MomentsProvider>,
      );
      const anchor = screen.getByText("short").closest("span.inline-flex.flex-none")!;
      act(() => notify!([{ target: anchor, isIntersecting: true }]));
      await act(async () => {
        vi.advanceTimersByTime(ARRIVE_MS);
      });
      return anchor;
    }
    it("arrives on a `short` marker", async () => {
      const { momentsCopy } = await import("../../lib/copy/moments");
      const anchor = await mountWith(avail(-1, ["Atraxa"]));
      const bubble = screen.getByRole("note", { name: momentsCopy.noteName(momentsCopy.cardAssignments.tool) });
      expect(anchor.getAttribute("aria-describedby")).toBe(bubble.id);
    });
    it("joins the tab order while it shows, reaching Dismiss and coming back on Esc", async () => {
      const { momentsCopy } = await import("../../lib/copy/moments");
      const anchor = (await mountWith(avail(-1, ["Atraxa"]))) as HTMLElement;
      expect(anchor.getAttribute("tabindex")).toBe("0");
      act(() => anchor.focus());
      fireEvent.keyDown(anchor, { key: "Tab" });
      expect(document.activeElement).toBe(screen.getByRole("button", { name: momentsCopy.dismiss }));
      fireEvent.keyDown(document.activeElement!, { key: "Escape" });
      expect(document.activeElement).toBe(anchor);
      await act(async () => { vi.advanceTimersByTime(500); });
      expect(anchor.hasAttribute("tabindex")).toBe(false);
    });
    it("is no tab stop without its moment", () => {
      renderRow(<DecklistRow deckId="d1" card={{ ...card, availability: avail(-1, ["Atraxa"]) }} newestAsOf={null} />);
      expect(screen.getByText("short").closest("span.inline-flex.flex-none")!.hasAttribute("tabindex")).toBe(false);
    });
    it("closes when the marker's own tooltip opens over it", async () => {
      const { momentsCopy } = await import("../../lib/copy/moments");
      const mm = window.matchMedia;
      window.matchMedia = ((q: string) => ({
        matches: q === "(pointer: fine)", media: q, onchange: null,
        addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false,
      })) as typeof window.matchMedia;
      try {
        await mountWith(avail(-1, ["Atraxa"]));
        const name = momentsCopy.noteName(momentsCopy.cardAssignments.tool);
        expect(screen.getByRole("note", { name })).toBeInTheDocument();
        fireEvent.pointerEnter(screen.getByText("short").closest("span.inline-flex.flex-none")!.firstElementChild!);
        await act(async () => {
          vi.advanceTimersByTime(1000);
        });
        expect(screen.queryByRole("note", { name })).toBeNull();
      } finally {
        window.matchMedia = mm;
      }
    });
  });

  // The quiet-failure half of the degraded ruling.
  it("renders exactly like the free state when the availability read failed", () => {
    renderRow(<DecklistRow deckId="d1" card={{ ...card, availability: null }}  newestAsOf={null}/>);

    expect(screen.queryByText(/free|in a draft|in a brew|short/)).toBeNull();
  });

  // §17.5. This row has no aria-label of its own to hoist the prose into — the
  // name is its own button — so a marker that did not speak would be announced
  // as the drawn shorthand, which is written for the eye.
  it("speaks the sentence rather than the shorthand", () => {
    renderRow(
      <DecklistRow deckId="d1" card={{ ...card, availability: avail(-1, ["Atraxa"]) }}  newestAsOf={null}/>,
    );

    expect(
      screen.getByText("you own 1 too few for the decks that include it"),
    ).toBeInTheDocument();
  });

  it("hides the drawn label from assistive tech, so it is not read twice", () => {
    renderRow(
      <DecklistRow deckId="d1" card={{ ...card, availability: avail(-1, ["Atraxa"]) }}  newestAsOf={null}/>,
    );

    expect(screen.getByText("short")).toHaveAttribute("aria-hidden", "true");
  });

  // Nothing on this surface is ever gated on availability.
  it("still offers the remove control on an over-committed row", () => {
    renderRow(
      <DecklistRow deckId="d1" card={{ ...card, availability: avail(-1, ["Atraxa"]) }}  newestAsOf={null}/>,
    );

    const remove = screen.getByRole("button", {
      name: addPanelCopy.row.removeAria("Sol Ring"),
    });
    expect(remove).not.toBeDisabled();
  });
});

// The undo row's lifetime is a property of the decklist, not of the row that
// asked for it — the row unmounts with the card. Exercised through BuilderShell
// because that is the seam: state held on the row would pass every assertion
// above and still be lost on a tab switch.
const solRing: DeckDetailCard = {
  oracleId: "sol-ring",
  name: "Sol Ring",
  typeLine: "Artifact",
  cardTypeGroup: "Artifacts",
  role: "ramp",
  cmc: 2,
  owned: true,
  quantity: 1,
  auto: false,
  printedName: null,
  printedSetCode: null,
  printedCollectorNumber: null,
};
const arcaneSignet: DeckDetailCard = {
  ...solRing,
  oracleId: "arcane-signet",
  name: "Arcane Signet",
};

function makeDeck(cards: DeckDetailCard[] = [solRing, arcaneSignet]): DeckDetail {
  const built = cards.reduce((sum, c) => sum + c.quantity, 0);
  return {
    id: "deck-1",
    name: "Korvold",
    createdAt: new Date("2026-01-01"),
    commander: {
      oracleId: "korvold",
      name: "Korvold, Fae-Cursed King",
      colorIdentity: ["B", "R", "G"],
      manaCost: "{2}{B}{R}{G}",
      typeLine: "Legendary Creature — Dragon Noble",
      oracleText: null,
      imageUri: null,
      artCropUri: null,
    },
    partner: null,
    filled: false,
    cards,
    built,
    ownedCount: built,
    coveredCount: built,
    toBuyCount: 0,
    total: built,
    unresolvedRows: [],
    declaredBracket: null,
    intent: null,
    intentSeeded: false,
    noteCounts: { gameChanger: 0, extraTurns: 0, tutor: 0 },
  } as DeckDetail;
}

function shell(cards?: DeckDetailCard[], draft?: DraftState | null) {
  return (
    <BuilderShell mix={TEST_MIX}
      deck={makeDeck(cards)}
      suggestions={[]}
      degraded={false}
      firstRun={false}
      commanderIdentity={["B", "R", "G"]}
      arrivedFromImport={false}
      draft={draft ?? null}
     newestAsOf={null}/>
  );
}

function renderBuilder(draft?: DraftState | null) {
  const view = render(shell(undefined, draft));
  return {
    ...view,
    /**
     * The server action's revalidation, which jsdom has no route to run. It is
     * what ends an optimistic override, so a test that never calls it can only
     * ever see a mutation mid-flight — and the states this file is about are
     * the ones on the far side of that.
     */
    revalidate: (cards: DeckDetailCard[], nextDraft?: DraftState | null) =>
      act(async () => {
        view.rerender(shell(cards, nextDraft ?? draft));
      }),
  };
}

// The builder's own region, told apart from the card-detail modal's by
// aria-atomic — every announcement here is read as one sentence.
const BUILDER_REGION = '[aria-live="polite"][aria-atomic="true"]';

function liveRegion(container: HTMLElement) {
  return container.querySelector(BUILDER_REGION)!;
}

async function removeFromBuilder(name: string) {
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: addPanelCopy.row.removeAria(name) }));
  });
}

describe("undo row lifetime (#185)", () => {
  it("announces the removal and the undo on the builder's one live region", async () => {
    removeCardFromDeck.mockReturnValue(deferred<void>().promise);
    addCardToDeck.mockReturnValue(deferred<DeckMutationResult>().promise);

    const { container } = renderBuilder();
    expect(container.querySelectorAll(BUILDER_REGION)).toHaveLength(1);

    await removeFromBuilder("Sol Ring");
    expect(liveRegion(container)).toHaveTextContent(
      addPanelCopy.undo.announceRemoved("Sol Ring", 1, 99),
    );

    await act(async () => {
      fireEvent.click(
        screen.getByRole("button", { name: addPanelCopy.undo.actionAria("Sol Ring") }),
      );
    });
    expect(liveRegion(container)).toHaveTextContent(
      addPanelCopy.undo.announceUndone("Sol Ring", 2, 99),
    );
    expect(container.querySelectorAll(BUILDER_REGION)).toHaveLength(1);
  });

  it("puts the undo row where the removed card's row was", async () => {
    removeCardFromDeck.mockReturnValue(deferred<void>().promise);

    renderBuilder();
    await removeFromBuilder("Sol Ring");

    expect(
      screen.queryByRole("button", { name: addPanelCopy.row.removeAria("Sol Ring") }),
    ).not.toBeInTheDocument();
    expect(screen.getByText(addPanelCopy.undo.removed("Sol Ring"))).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: addPanelCopy.undo.actionAria("Sol Ring") }),
    ).toBeInTheDocument();
  });

  // The slot is a receipt, not a pending state: a deck that held its counts for
  // the life of the row would be lying about its own size.
  it("decrements the deck and the group the moment the row is spent", async () => {
    removeCardFromDeck.mockReturnValue(deferred<void>().promise);

    renderBuilder();
    expect(screen.getByRole("tab", { name: /All 2/ })).toBeInTheDocument();

    await removeFromBuilder("Sol Ring");

    expect(screen.getByRole("tab", { name: /All 1/ })).toBeInTheDocument();
    expect(screen.getByText(addPanelCopy.undo.removed("Sol Ring"))).toBeInTheDocument();
  });

  // H29: several receipts stand at once, independent of one another, rather
  // than the next removal settling the last one.
  it("leaves both receipts standing when a second card is removed", async () => {
    removeCardFromDeck.mockReturnValue(deferred<void>().promise);

    renderBuilder();
    await removeFromBuilder("Sol Ring");
    await removeFromBuilder("Arcane Signet");

    expect(screen.getByText(addPanelCopy.undo.removed("Arcane Signet"))).toBeInTheDocument();
    expect(screen.getByText(addPanelCopy.undo.removed("Sol Ring"))).toBeInTheDocument();
  });

  // Undoing one receipt is independent of the other — H29 ruling 1, any order.
  it("undoing the first keeps the second standing", async () => {
    removeCardFromDeck.mockResolvedValue(undefined);
    addCardToDeck.mockResolvedValue({ ok: true } as DeckMutationResult);

    const { revalidate } = renderBuilder();
    await removeFromBuilder("Sol Ring");
    await revalidate([arcaneSignet]);
    await removeFromBuilder("Arcane Signet");
    await revalidate([]);

    await act(async () => {
      fireEvent.click(
        screen.getByRole("button", { name: addPanelCopy.undo.actionAria("Sol Ring") }),
      );
    });
    // The undo's own payload: Sol Ring is back. Without this the settled
    // transition would discard the optimistic add and show the receipt again.
    await revalidate([solRing]);

    // Sol Ring's receipt has landed back as a live row, and Arcane Signet's
    // receipt is untouched by it.
    expect(screen.queryByText(addPanelCopy.undo.removed("Sol Ring"))).not.toBeInTheDocument();
    expect(screen.getByText(addPanelCopy.undo.removed("Arcane Signet"))).toBeInTheDocument();
  });

  // Emptying the deck would otherwise swap the whole decklist for the empty
  // state, taking every undo row with it — the removal hardest to recover from.
  it("keeps every undo row when the last cards leave the deck", async () => {
    removeCardFromDeck.mockReturnValue(deferred<void>().promise);

    renderBuilder();
    await removeFromBuilder("Sol Ring");
    await removeFromBuilder("Arcane Signet");

    expect(screen.getByText(addPanelCopy.undo.removed("Arcane Signet"))).toBeInTheDocument();
    expect(screen.getByText(addPanelCopy.undo.removed("Sol Ring"))).toBeInTheDocument();
    expect(screen.queryByText(/king with no army/i)).not.toBeInTheDocument();
  });

  // A refusal on one card's receipt must not spill onto another's — neither
  // the error message nor the withdrawn Undo control.
  it("keeps a refusal on one receipt from marking the other", async () => {
    removeCardFromDeck.mockResolvedValue(undefined);
    const reason = "That card is locked in another deck.";
    addCardToDeck.mockResolvedValue({ ok: false, message: reason });

    const { revalidate } = renderBuilder();
    await removeFromBuilder("Sol Ring");
    await revalidate([arcaneSignet]);
    await removeFromBuilder("Arcane Signet");
    await revalidate([]);

    await act(async () => {
      fireEvent.click(
        screen.getByRole("button", { name: addPanelCopy.undo.actionAria("Sol Ring") }),
      );
    });

    // Sol Ring's receipt carries the refusal and has lost its Undo control.
    expect(screen.getByRole("alert")).toHaveTextContent(reason);
    expect(
      screen.queryByRole("button", { name: addPanelCopy.undo.actionAria("Sol Ring") }),
    ).not.toBeInTheDocument();
    // Arcane Signet's receipt is untouched: no error, Undo still offered.
    expect(screen.getByText(addPanelCopy.undo.removed("Arcane Signet"))).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: addPanelCopy.undo.actionAria("Arcane Signet") }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole("alert")).toHaveLength(1);
  });

  // A refusal for card A must survive an unrelated card B being removed and
  // that removal landing — the two counters that drop a stale refusal are per
  // card, so B's own generation moving must never answer for A's.
  it("keeps card A's refusal standing through card B's removal and landing", async () => {
    removeCardFromDeck.mockResolvedValue(undefined);
    const reason = "That card is locked in another deck.";
    addCardToDeck.mockResolvedValue({ ok: false, message: reason });

    const { revalidate } = renderBuilder();
    await removeFromBuilder("Sol Ring");
    await revalidate([arcaneSignet]);

    await act(async () => {
      fireEvent.click(
        screen.getByRole("button", { name: addPanelCopy.undo.actionAria("Sol Ring") }),
      );
    });
    expect(screen.getByRole("alert")).toHaveTextContent(reason);

    // Card B removed, and its removal lands (a fresh server list arrives).
    await removeFromBuilder("Arcane Signet");
    await revalidate([]);

    // Card A's refusal is exactly as it was.
    expect(screen.getByRole("alert")).toHaveTextContent(reason);
    expect(screen.getByText(addPanelCopy.undo.removed("Sol Ring"))).toBeInTheDocument();
    expect(screen.getByText(addPanelCopy.undo.removed("Arcane Signet"))).toBeInTheDocument();
  });

  // A refused removal drops only its own receipt; the others stand exactly as
  // they were, and the message is cleared only by a fresh removal of the same
  // card — never by another card's successful write.
  it("drops only its own receipt on a refused removal, and leaves others' messages alone", async () => {
    removeCardFromDeck.mockRejectedValueOnce(new Error("boom"));
    removeCardFromDeck.mockResolvedValue(undefined);

    const { revalidate } = renderBuilder();
    await removeFromBuilder("Sol Ring");

    // The optimistic removal reverted: Sol Ring's row is back, with the
    // banner naming it, and no receipt was left behind for it.
    expect(
      screen.getByRole("button", { name: addPanelCopy.row.removeAria("Sol Ring") }),
    ).toBeInTheDocument();
    expect(screen.queryByText(addPanelCopy.undo.removed("Sol Ring"))).not.toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent(DECK_REMOVE_FALLBACK_MESSAGE);

    // A different card removed successfully leaves its own clean receipt and
    // does not touch Sol Ring's standing refusal banner. Revalidated to its own
    // landing: Sol Ring's removal was refused, so it stands; Arcane Signet's
    // succeeded, so it is gone.
    await removeFromBuilder("Arcane Signet");
    await revalidate([solRing]);

    expect(screen.getByText(addPanelCopy.undo.removed("Arcane Signet"))).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent(DECK_REMOVE_FALLBACK_MESSAGE);
    expect(screen.getAllByRole("alert")).toHaveLength(1);
  });

  // Leaving the builder route clears every standing receipt (the same rule
  // that governs a discard, below) — nothing a fresh mount should inherit.
  it("clears every receipt when the builder route unmounts", async () => {
    removeCardFromDeck.mockReturnValue(deferred<void>().promise);

    const view = render(shell());
    await removeFromBuilder("Sol Ring");
    expect(screen.getByText(addPanelCopy.undo.removed("Sol Ring"))).toBeInTheDocument();

    view.unmount();
    render(shell());

    expect(screen.queryByText(addPanelCopy.undo.removed("Sol Ring"))).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: addPanelCopy.row.removeAria("Sol Ring") }),
    ).toBeInTheDocument();
  });

  // A discard throws the whole draft away, so every receipt describing a
  // removal from it must go too — the same rule as unmounting, without the
  // unmount. Discard lives in Review now, so what reaches this page is the
  // refresh: the draft has no more changes, and the server's cards are back to
  // the version's.
  it("clears every receipt when the draft is discarded", async () => {
    removeCardFromDeck.mockReturnValue(deferred<void>().promise);

    const draftWithChanges: DraftState = {
      ...COMMITTED,
      removes: [{ oracleId: "placeholder", from: 1, to: 0 }],
    };
    const { revalidate } = renderBuilder(draftWithChanges);
    await removeFromBuilder("Sol Ring");
    expect(screen.getByText(addPanelCopy.undo.removed("Sol Ring"))).toBeInTheDocument();

    await revalidate([arcaneSignet], COMMITTED);

    expect(screen.queryByText(addPanelCopy.undo.removed("Sol Ring"))).not.toBeInTheDocument();
  });

  // Gate 5's repeat pass. The bug class it exists for is a receipt keyed to
  // something that outlives the thing it describes, which forward-only use
  // never reveals: the second removal looks identical to the first until you
  // have undone one in between.
  it("offers undo again when the same card is removed, undone, then removed once more", async () => {
    removeCardFromDeck.mockResolvedValue(undefined);
    addCardToDeck.mockResolvedValue({ ok: true } as DeckMutationResult);

    const { revalidate } = renderBuilder();
    await removeFromBuilder("Sol Ring");
    await revalidate([arcaneSignet]);
    expect(screen.getByText(addPanelCopy.undo.removed("Sol Ring"))).toBeInTheDocument();

    await act(async () => {
      fireEvent.click(
        screen.getByRole("button", { name: addPanelCopy.undo.actionAria("Sol Ring") }),
      );
    });
    await revalidate([solRing, arcaneSignet]);
    expect(screen.queryByText(addPanelCopy.undo.removed("Sol Ring"))).not.toBeInTheDocument();

    await removeFromBuilder("Sol Ring");
    await revalidate([arcaneSignet]);
    expect(screen.getByText(addPanelCopy.undo.removed("Sol Ring"))).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: addPanelCopy.undo.actionAria("Sol Ring") }),
    ).toBeInTheDocument();
  });

  // The undo row is the only thing between a mis-tap and a lost card, so a
  // refusal says so where the row is rather than in a banner. Through the
  // builder rather than a lone row, because the mounted-long-enough-to-say-it
  // part is decklist state: a row rendered without the providers cannot see an
  // optimistic re-add taking the slot away before the message arrives.
  it("states a refused undo in the row, and withdraws the control", async () => {
    removeCardFromDeck.mockResolvedValue(undefined);
    // The server's own reason, not the fallback: the receipt must show what the server said.
    const reason = "That card is locked in another deck.";
    addCardToDeck.mockResolvedValue({ ok: false, message: reason });

    const { revalidate } = renderBuilder();
    await removeFromBuilder("Sol Ring");
    await revalidate([arcaneSignet]);

    await act(async () => {
      fireEvent.click(
        screen.getByRole("button", { name: addPanelCopy.undo.actionAria("Sol Ring") }),
      );
    });

    expect(screen.getByRole("alert")).toHaveTextContent(reason);
    expect(
      screen.queryByRole("button", { name: addPanelCopy.undo.actionAria("Sol Ring") }),
    ).not.toBeInTheDocument();
    // The receipt stays: the card is still out of the deck, and this is the
    // only place that says which one.
    expect(screen.getByText(addPanelCopy.undo.removed("Sol Ring"))).toBeInTheDocument();
  });

  // Optimistic (Hugh, 2026-09-28): the card is back the moment Undo is pressed, with no wait on
  // the server and no dimmed control standing in for one.
  it("puts the card back before the server answers", async () => {
    removeCardFromDeck.mockResolvedValue(undefined);
    addCardToDeck.mockReturnValue(deferred<DeckMutationResult>().promise);

    const { revalidate } = renderBuilder();
    await removeFromBuilder("Sol Ring");
    await revalidate([arcaneSignet]);

    await act(async () => {
      fireEvent.click(
        screen.getByRole("button", { name: addPanelCopy.undo.actionAria("Sol Ring") }),
      );
    });

    expect(
      screen.getByRole("button", { name: addPanelCopy.row.removeAria("Sol Ring") }),
    ).toBeInTheDocument();
    expect(screen.queryByText(addPanelCopy.undo.removed("Sol Ring"))).not.toBeInTheDocument();
  });

  // An undo still in flight when the restored card is removed again answers for a receipt that no
  // longer exists. Its refusal must not land on the newer receipt and take its Undo away.
  it("drops a refusal that a newer removal of the same card has overtaken", async () => {
    removeCardFromDeck.mockResolvedValue(undefined);
    const add = deferred<DeckMutationResult>();
    addCardToDeck.mockReturnValue(add.promise);

    const { revalidate } = renderBuilder();
    await removeFromBuilder("Sol Ring");
    await revalidate([arcaneSignet]);
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: addPanelCopy.undo.actionAria("Sol Ring") }));
    });
    // The restored row is live at once; remove it again before the undo answers.
    await removeFromBuilder("Sol Ring");
    await act(async () => {
      add.resolve({ ok: false, message: "That card is locked in another deck." });
    });

    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: addPanelCopy.undo.actionAria("Sol Ring") }),
    ).toBeInTheDocument();
  });

  // The success half of the same race: the stale undo's own payload holds the card, and it must not
  // settle the newer receipt, whose removal has not landed yet.
  it("keeps a newer removal's receipt when an overtaken undo succeeds", async () => {
    removeCardFromDeck.mockResolvedValue(undefined);
    const add = deferred<DeckMutationResult>();
    addCardToDeck.mockReturnValue(add.promise);

    const { revalidate } = renderBuilder();
    await removeFromBuilder("Sol Ring");
    await revalidate([arcaneSignet]);
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: addPanelCopy.undo.actionAria("Sol Ring") }));
    });
    await removeFromBuilder("Sol Ring");
    await act(async () => {
      add.resolve({ ok: true });
    });
    // The undo's payload: the card is back. The removal pressed after it has not landed.
    await revalidate([solRing, arcaneSignet]);
    // Then it does.
    await revalidate([arcaneSignet]);

    expect(
      screen.getByRole("button", { name: addPanelCopy.undo.actionAria("Sol Ring") }),
    ).toBeInTheDocument();
  });

  // A fresh add is never auto, so the card the undo puts back draws no auto tag while it waits.
  it("puts an auto card back as the server will write it, not auto", async () => {
    removeCardFromDeck.mockResolvedValue(undefined);
    addCardToDeck.mockReturnValue(deferred<DeckMutationResult>().promise);
    const autoRing = { ...solRing, auto: true };

    const view = render(shell([autoRing, arcaneSignet]));
    await removeFromBuilder("Sol Ring");
    await act(async () => { view.rerender(shell([arcaneSignet])); });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: addPanelCopy.undo.actionAria("Sol Ring") }));
    });

    expect(screen.getByRole("button", { name: addPanelCopy.row.removeAria("Sol Ring") })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Keep Sol Ring in this deck/ })).not.toBeInTheDocument();
  });

  // The removal pruned the proxy row, so the card the undo puts back is not a proxy while it waits.
  it("puts a proxied card back as the server will write it, not proxied", async () => {
    removeCardFromDeck.mockResolvedValue(undefined);
    addCardToDeck.mockReturnValue(deferred<DeckMutationResult>().promise);
    const proxiedRing = { ...solRing, proxied: true };

    const view = render(shell([proxiedRing, arcaneSignet]));
    // The fixture draws the mark before the removal, or its absence below proves nothing.
    expect(screen.getAllByText(proxyCopy.tag.aria).length).toBeGreaterThan(0);
    await removeFromBuilder("Sol Ring");
    await act(async () => { view.rerender(shell([arcaneSignet])); });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: addPanelCopy.undo.actionAria("Sol Ring") }));
    });

    expect(screen.getByRole("button", { name: addPanelCopy.row.removeAria("Sol Ring") })).toBeInTheDocument();
    expect(screen.queryByText(proxyCopy.tag.aria)).not.toBeInTheDocument();
  });

  it("survives a tab switch to Tuning and back", async () => {
    removeCardFromDeck.mockReturnValue(deferred<void>().promise);

    renderBuilder();
    await removeFromBuilder("Sol Ring");

    await act(async () => {
      fireEvent.click(screen.getByRole("tab", { name: /^Tuning/ }));
    });
    await act(async () => {
      fireEvent.click(screen.getByRole("tab", { name: /your deck/i }));
    });

    expect(screen.getByText(addPanelCopy.undo.removed("Sol Ring"))).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: addPanelCopy.undo.actionAria("Sol Ring") }),
    ).toBeInTheDocument();
  });
});

// #130 — the auto tag is the keep control.
describe("DecklistRow auto tag (#130)", () => {
  it("a row with auto=true renders the auto tag between the buy tag and the remove button", () => {
    renderRow(<DecklistRow deckId="d1" card={{ ...card, auto: true }}  newestAsOf={null}/>);
    // The tag renders as a button whose accessible name is the keep aria label
    expect(
      screen.getByRole("button", { name: /Keep Sol Ring in this deck/ }),
    ).toBeInTheDocument();
  });

  it("a row with auto=false renders no auto tag", () => {
    renderRow(<DecklistRow deckId="d1" card={{ ...card, auto: false }}  newestAsOf={null}/>);
    expect(
      screen.queryByRole("button", { name: /Keep Sol Ring in this deck/ }),
    ).not.toBeInTheDocument();
  });

  it("a multi-copy stack renders one auto tag, not one per copy", () => {
    renderRow(<DecklistRow deckId="d1" card={{ ...card, auto: true, quantity: 4 }}  newestAsOf={null}/>);
    expect(
      screen.getAllByRole("button", { name: /Keep Sol Ring in this deck/ }),
    ).toHaveLength(1);
  });
});



// #350 — the All tab collapses the tag; Shopping keeps it whole.
describe("DecklistRow buy tag density (#350)", () => {
  // One slot, one mark. The row draws the buy tag off `deckRowTag` now, so a
  // printed card cannot also be told to buy itself — the state nobody drew.
  it("draws the proxy mark instead of the buy tag on a printed card", () => {
    renderRow(<DecklistRow deckId="d1" card={{ ...card, owned: false, proxied: true }}  newestAsOf={null}/>);

    expect(screen.getByText(proxyCopy.tag.aria)).toBeInTheDocument();
    expect(screen.queryByText(addPanelCopy.unowned.tag)).not.toBeInTheDocument();
  });

  it("draws no availability marker on a printed row", () => {
    // The tile suppresses its chip for this state; the row must agree, or one
    // card reads two ways a toggle apart. Printing IS the slot's answer, so a
    // chip about the copies competing for it contradicts the mark beside it.
    // `free < 0` — the over state, which is the one that still speaks from this
    // row's own vantage. At `free === 0` self-excluded the marker is silent by
    // design, so a fixture built there asserts nothing about suppression.
    const availability = { owned: 1, hard: 1, soft: 0, free: -1, claims: [] };
    const marker = markerAria(availability, { selfExcluded: true });
    // The marker's own prose, not a testid it does not carry: the first version
    // of this asserted `queryByTestId("availability-marker")`, which is absent
    // whatever the row draws, so it passed with the suppression removed.
    expect(marker).toBeTruthy();

    renderRow(
      <DecklistRow deckId="d1" card={{ ...card, owned: true, proxied: true, availability }}  newestAsOf={null}/>,
    );

    expect(screen.getByText(proxyCopy.tag.aria)).toBeInTheDocument();
    expect(document.body.textContent).not.toContain(marker as string);
  });

  it("keeps the buy tag on an unowned card that is not printed", () => {
    renderRow(<DecklistRow deckId="d1" card={{ ...card, owned: false }}  newestAsOf={null}/>);

    expect(screen.queryByText(proxyCopy.tag.aria)).not.toBeInTheDocument();
    expect(screen.getByText(addPanelCopy.unowned.tag)).toBeInTheDocument();
  });

  it("collapses to $ on the All tab", () => {
    renderRow(<DecklistRow deckId="d1" card={{ ...card, owned: false }}  newestAsOf={null}/>);
    expect(screen.getByText("$")).toBeInTheDocument();
  });

  it("keeps the word on the Shopping list, which is being paid from", () => {
    renderRow(
      <DecklistRow deckId="d1" card={{ ...card, owned: false }} shoppingFigure={24} inShopping  newestAsOf={null}/>,
    );
    expect(screen.queryByText("$")).toBeNull();
  });
});

// The printed name (#467 follow-on). Both render sites are asserted: the row
// picks its branch off `cardTypeGroup`, and a Lands row takes the other one.
describe("DecklistRow printed name", () => {
  const renamed = {
    ...card,
    name: "World at War",
    printedName: "Battle of Olympus",
  } as DeckDetailCard;

  it("names the card by the printing the player owns", () => {
    renderRow(<DecklistRow deckId="d1" card={renamed}  newestAsOf={null}/>);
    expect(screen.getByText("Battle of Olympus")).toBeInTheDocument();
    expect(screen.queryByText("World at War")).not.toBeInTheDocument();
  });

  it("names it on the Lands branch too, which is the other render site", () => {
    renderRow(
      <DecklistRow deckId="d1" card={{ ...renamed, cardTypeGroup: "Lands" } as DeckDetailCard}  newestAsOf={null}/>,
    );
    expect(screen.getByText("Battle of Olympus")).toBeInTheDocument();
  });

  it("carries the full printed name in the accessible name, and never a title", () => {
    const { container } = render(
      <CardDetailProvider fetchCard={vi.fn().mockResolvedValue(null)}>
        <DecklistRow
          deckId="d1"
          card={{ ...renamed, printedName: "Battle of Olympus // Aftermath",
                  layout: "transform" } as DeckDetailCard}
         newestAsOf={null}/>
      </CardDetailProvider>,
    );
    // Visible: the front face alone, single line. Spoken: the whole string.
    expect(screen.getByText("Battle of Olympus")).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: cardDetailCopy.triggerAria("Battle of Olympus // Aftermath"),
      }),
    ).toBeInTheDocument();
    expect(container.querySelector("[title]")).toBeNull();
  });

  it("leaves an ordinary card on its oracle name, byte for byte", () => {
    renderRow(
      <DecklistRow deckId="d1" card={{ ...card, name: "Fire // Ice" } as DeckDetailCard}  newestAsOf={null}/>,
    );
    expect(screen.getByText("Fire // Ice")).toBeInTheDocument();
  });
});

// §Errata: the dot is decorative and the row itself carries the availability
// word, because "the bucket heading is the accessible statement" described
// buckets that were withdrawn.
describe("DecklistRow ownership (§Errata)", () => {
  const dot = (container: HTMLElement) => container.querySelector("[aria-hidden]");

  it("leaves the dot decorative and says the word through the name", () => {
    const { container } = render(
      <CardDetailProvider fetchCard={vi.fn().mockResolvedValue(null)}>
        <DecklistRow deckId="d1" card={card}  newestAsOf={null}/>
      </CardDetailProvider>,
    );
    // No labelled dot anywhere: the shape is decoration now.
    expect(screen.queryByLabelText("Owned")).toBeNull();
    expect(dot(container)).not.toBeNull();
    expect(
      screen.getByRole("button", { name: cardDetailCopy.triggerAria("Sol Ring") }),
    ).toHaveAccessibleDescription(/Owned/);
  });

  it("says the other word on a card the player does not own", () => {
    renderRow(<DecklistRow deckId="d1" card={{ ...card, owned: false } as DeckDetailCard}  newestAsOf={null}/>);
    expect(
      screen.getByRole("button", { name: cardDetailCopy.triggerAria("Sol Ring") }),
    ).toHaveAccessibleDescription(/Not owned/);
  });
});

// #389, surface 1: the brass rule says the draft touched this row, and only the
// printed pair says what it did to a count the version already held.
describe("DecklistRow pending change (#389)", () => {
  const withMoves = (moves: Array<[string, { from: number; to: number }]>, ui: React.ReactNode) =>
    render(
      <CardDetailProvider fetchCard={vi.fn().mockResolvedValue(null)}>
        <PendingChangeProvider value={{ moves: new Map(moves) }}>{ui}</PendingChangeProvider>
      </CardDetailProvider>,
    );

  it("prints the pair on a row whose count moved", () => {
    withMoves(
      [["sol-ring", { from: 1, to: 2 }]],
      <DecklistRow deckId="d1" card={{ ...card, quantity: 2 } as DeckDetailCard}  newestAsOf={null}/>,
    );
    expect(
      screen.getByText(deckImportCopy.update.diff.recountedItem("Sol Ring", "1", "2")),
    ).toBeInTheDocument();
    // The ×2 glyph stands down: `1 → 2` already ends in the count it would say.
    expect(screen.queryByText(addPanelCopy.row.quantity(2))).toBeNull();
  });

  it("leaves a card the version never held on its bare name", () => {
    withMoves(
      [["sol-ring", { from: 0, to: 1 }]],
      <DecklistRow deckId="d1" card={card}  newestAsOf={null}/>,
    );
    expect(screen.getByText("Sol Ring")).toBeInTheDocument();
    expect(screen.queryByText(/→/)).toBeNull();
  });

  it("keeps the accessible name on the card, not on the pair", () => {
    withMoves(
      [["sol-ring", { from: 1, to: 3 }]],
      <DecklistRow deckId="d1" card={{ ...card, quantity: 3 } as DeckDetailCard}  newestAsOf={null}/>,
    );
    expect(
      screen.getByRole("button", { name: cardDetailCopy.triggerAria("Sol Ring") }),
    ).toBeInTheDocument();
  });

  // The visible pair rides the name's child text, which an explicit `aria-label`
  // on the trigger excludes — so without this the move is seen and never heard.
  it("speaks the pair through the name's description", () => {
    withMoves(
      [["sol-ring", { from: 1, to: 3 }]],
      <DecklistRow deckId="d1" card={{ ...card, quantity: 3 } as DeckDetailCard}  newestAsOf={null}/>,
    );
    expect(
      screen.getByRole("button", { name: cardDetailCopy.triggerAria("Sol Ring") }),
    ).toHaveAccessibleDescription(
      new RegExp(deckVersioningCopy.pending.addMarkRecountedA11y(1, 3)),
    );
  });

  // State 11 is `+1 / −1`: a cut that leaves copies behind is as much a ruled row
  // as an add, and it cannot borrow the add's word — the card is in the version,
  // at a count the version does not have.
  it("prints the pair and says `cut` on a row whose count came down", () => {
    withMoves([["sol-ring", { from: 3, to: 1 }]], <DecklistRow deckId="d1" card={card}  newestAsOf={null}/>);
    expect(
      screen.getByText(deckImportCopy.update.diff.recountedItem("Sol Ring", "3", "1")),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: cardDetailCopy.triggerAria("Sol Ring") }),
    ).toHaveAccessibleDescription(
      new RegExp(deckVersioningCopy.pending.cutMarkRecountedA11y(3, 1)),
    );
  });

  it("says only the word on a card the version never held", () => {
    withMoves([["sol-ring", { from: 0, to: 1 }]], <DecklistRow deckId="d1" card={card}  newestAsOf={null}/>);
    expect(
      screen.getByRole("button", { name: cardDetailCopy.triggerAria("Sol Ring") }),
    ).toHaveAccessibleDescription(new RegExp(deckVersioningCopy.pending.addMarkA11y));
  });

  it("says nothing about a draft on a row the draft did not touch", () => {
    withMoves([["other-card", { from: 1, to: 2 }]], <DecklistRow deckId="d1" card={card}  newestAsOf={null}/>);
    expect(screen.getByText("Sol Ring")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: cardDetailCopy.triggerAria("Sol Ring") }),
    ).not.toHaveAccessibleDescription(
      new RegExp(deckVersioningCopy.pending.addMarkA11y),
    );
  });
});

// The whole row opens the card, which is how `/collection`'s rows have always behaved. The
// name keeps the real trigger — a button, focusable, named — and the container adds the
// pointer target the rest of the row already looked like.
describe("DecklistRow — the row is the click target", () => {
  it("opens the card when the press lands beside the name, not on it", () => {
    const { container } = render(
      <CardDetailProvider fetchCard={vi.fn().mockResolvedValue(null)}>
        <DecklistRow deckId="d1" card={card}  newestAsOf={null}/>
      </CardDetailProvider>,
    );
    // The ownership dot: inside the row, part of no control, and exactly the kind of place a
    // thumb lands when it means "this card".
    const dot = container.querySelector("span[aria-hidden]");
    fireEvent.click(dot ?? container.firstElementChild!);
    expect(screen.getByRole("button", { name: cardDetailCopy.triggerAria("Sol Ring") }))
      .toHaveAttribute("aria-busy", "true");
  });

  // A selection somewhere else on the page is not this row's business: the guard used to read
  // the document's selection, so a name highlighted in one row left every other row inert.
  it("still opens when the selection belongs to another row", () => {
    const { container } = render(
      <CardDetailProvider fetchCard={vi.fn().mockResolvedValue(null)}>
        <DecklistRow deckId="d1" card={card}  newestAsOf={null}/>
        <DecklistRow deckId="d1" card={{ ...card, oracleId: "mox", name: "Mox Diamond" }}  newestAsOf={null}/>
      </CardDetailProvider>,
    );
    const [first, second] = [...container.querySelectorAll("div.group")];
    const selection = window.getSelection();
    const range = document.createRange();
    range.selectNodeContents(first.querySelector("button")!);
    selection?.removeAllRanges();
    selection?.addRange(range);
    fireEvent.click(second.querySelector("span[aria-hidden]") ?? second);
    expect(screen.getByRole("button", { name: cardDetailCopy.triggerAria("Mox Diamond") }))
      .toHaveAttribute("aria-busy", "true");
    selection?.removeAllRanges();
  });

  it("leaves the row's own controls to do their own job", () => {
    render(
      <CardDetailProvider fetchCard={vi.fn().mockResolvedValue(null)}>
        <DecklistRow deckId="d1" card={card}  newestAsOf={null}/>
      </CardDetailProvider>,
    );
    const trigger = screen.getByRole("button", { name: cardDetailCopy.triggerAria("Sol Ring") });
    fireEvent.click(screen.getByRole("button", { name: addPanelCopy.row.removeAria("Sol Ring") }));
    // The remove button removes. It does not also open the card underneath it.
    expect(trigger).not.toHaveAttribute("aria-busy", "true");
  });
});

// The receipt stands in for a row and sits in the row's place in the order, so
// it has to call the card what that row calls it. A renamed printing named by
// its oracle name would sit in the list by one name and announce itself by
// another — and the list's own order is computed from the printed one.
describe("the undo receipt names the player's own copy", () => {
  it("uses the printed name, not the oracle name", () => {
    renderRow(
      <DecklistRow
        deckId="d1"
        spent
        card={{
          ...card,
          name: "Wolfbitten Captive",
          printedName: "Alpha Strike",
        } as DeckDetailCard}
       newestAsOf={null}/>,
    );

    expect(screen.getByText(addPanelCopy.undo.removed("Alpha Strike"))).toBeInTheDocument();
    expect(
      screen.queryByText(addPanelCopy.undo.removed("Wolfbitten Captive")),
    ).not.toBeInTheDocument();
  });
});

// The receipt, its action and the announcement are one act described three
// times, so they have to name the same card. A renamed printing used to show
// the printed name and announce the oracle one.
describe("the receipt's action and announcement name the same card", () => {
  it("labels Put back with the printed name", () => {
    renderRow(
      <DecklistRow
        deckId="d1"
        spent
        card={{ ...card, name: "Wolfbitten Captive", printedName: "Alpha Strike" } as DeckDetailCard}
       newestAsOf={null}/>,
    );
    expect(
      screen.getByRole("button", { name: addPanelCopy.undo.actionAria("Alpha Strike") }),
    ).toBeInTheDocument();
  });

  it("labels the remove control with the printed name too", () => {
    renderRow(
      <DecklistRow
        deckId="d1"
        card={{ ...card, name: "Wolfbitten Captive", printedName: "Alpha Strike" } as DeckDetailCard}
       newestAsOf={null}/>,
    );
    expect(
      screen.getByRole("button", { name: addPanelCopy.row.removeAria("Alpha Strike") }),
    ).toBeInTheDocument();
  });
});

// The multi-copy branch, which the first sweep missed: a stack's remove control
// is a different string from a single copy's and named the oracle card while
// the row beside it showed the printed one.
describe("a stack's remove control names the printed card too", () => {
  it("names the printed card in removeCopyAria", () => {
    renderRow(
      <DecklistRow
        deckId="d1"
        card={{
          ...card,
          quantity: 4,
          name: "Wolfbitten Captive",
          printedName: "Alpha Strike",
        } as DeckDetailCard}
       newestAsOf={null}/>,
    );
    expect(
      screen.getByRole("button", { name: addPanelCopy.row.removeCopyAria("Alpha Strike", 4) }),
    ).toBeInTheDocument();
  });
});

describe("DecklistRow — an owned card this deck prints", () => {
  // The tile was fixed for this in #654; the row kept the defect, and the row's
  // half is worse because it is SPOKEN. `grouping.ts` rules that `owned` and
  // `proxied` are meant to disagree out loud — *not in your collection · this
  // deck's slot is filled* — and a filled dot beside a `P` says the opposite.
  const printed = { ...card, owned: true, proxied: true };

  it("draws a hollow dot beside the mark", () => {
    const { container } = render(
      <CardDetailProvider fetchCard={vi.fn().mockResolvedValue(null)}>
        <DecklistRow deckId="d1" card={printed}  newestAsOf={null}/>
      </CardDetailProvider>,
    );

    // The dot is unlabelled and aria-hidden by design — the word is the row's,
    // said in its description — so this reads its SKIN.
    //
    // Matched on the arbitrary-property class the component actually emits.
    // A `[class*="border-dashed"]` selector passes on the broken build: that
    // literal appears nowhere on the dot (`[border:1px_dashed_…]` is what it
    // writes) and does appear elsewhere on the row, so the check found a
    // different element and reported a hollow dot either way.
    const dot = container.querySelector('[class*="1px_dashed_var(--fg-locked)"]');
    expect(dot).not.toBeNull();
    expect(container.querySelector('[class*="1px_solid_var(--success)"]')).toBeNull();
  });

  it("does not tell a reader the deck owns it", () => {
    renderRow(<DecklistRow deckId="d1" card={printed}  newestAsOf={null}/>);

    // The failure this closes: a reader who cannot see the dot was told `Owned`
    // about a card the deck is printing.
    expect(screen.queryByText("Owned")).toBeNull();
    expect(screen.getByText(ownedStateCopy.notOwned)).toBeInTheDocument();
  });

  it("still says Owned for a card the deck is not printing", () => {
    renderRow(<DecklistRow deckId="d1" card={{ ...card, owned: true }}  newestAsOf={null}/>);

    expect(screen.getByText("Owned")).toBeInTheDocument();
  });
});

// Swap tools, ruling 4: a Shopping row over the deck's limit gains a ring on its buy tag and an
// `over $X` stacked on it (beside it from lg). Nothing changes with the tools off, or on the All tab.
describe("DecklistRow over the Shopping limit (swap tools)", () => {
  const asOf = new Date("2026-09-20T00:00:00Z");
  const priced = (cents: number) => ({ ...(card as DeckDetailCard), owned: false, price: { cents, foilCents: null, etchedCents: null, asOf } });
  const inTools = (ui: React.ReactNode, stored: number | null = null) =>
    renderRow(<SwapToolsProvider deckId="d1" deckName="Test deck" storedLimitCents={stored}>{ui}</SwapToolsProvider>);
  const ring = () => Array.from(document.querySelectorAll<HTMLElement>("span")).filter((s) => s.style.boxShadow === OVER_LIMIT_RING);

  it("rings the tag and says over $10 for a card above the default", () => {
    inTools(<DecklistRow deckId="d1" card={priced(1500)} shoppingFigure={24} inShopping newestAsOf={asOf} />);
    expect(ring()).toHaveLength(1);
    // One copy, stacked on the tag below lg. From lg the limit is the tag's outline and the key's `over $N` (the two-line
    // row), so no inline copy is drawn beside the pips.
    expect(screen.getAllByText(swapToolsCopy.row.over("$10"))).toHaveLength(1);
  });

  it("says over $10 once on a land row too: the two-line row folds the limit into the tag from lg", () => {
    const land = { ...priced(1500), cardTypeGroup: "Lands" as const, typeLine: "Land", manaCost: null };
    inTools(<DecklistRow deckId="d1" card={land} shoppingFigure={undefined} inShopping newestAsOf={asOf} />);
    expect(screen.getAllByText(swapToolsCopy.row.over("$10"))).toHaveLength(1);
    expect(ring()).toHaveLength(1);
  });

  it("does not mark a card at the limit exactly, or one under a raised limit", () => {
    inTools(<DecklistRow deckId="d1" card={priced(1000)} shoppingFigure={24} inShopping newestAsOf={asOf} />);
    expect(ring()).toHaveLength(0);
    cleanup();
    inTools(<DecklistRow deckId="d1" card={priced(1500)} shoppingFigure={24} inShopping newestAsOf={asOf} />, 2000);
    expect(ring()).toHaveLength(0);
    expect(screen.queryByText(swapToolsCopy.row.over("$20"))).toBeNull();
  });

  it("marks nothing with the tools off, or on the All tab", () => {
    renderRow(<DecklistRow deckId="d1" card={priced(1500)} shoppingFigure={24} inShopping newestAsOf={asOf} />);
    expect(ring()).toHaveLength(0);
    cleanup();
    inTools(<DecklistRow deckId="d1" card={priced(1500)} newestAsOf={asOf} />);
    expect(ring()).toHaveLength(0);
    expect(screen.queryByText(swapToolsCopy.row.over("$10"))).toBeNull();
  });

  it("draws the ⇄ on an over row only, and opens that card's stand-ins", async () => {
    const swap = () => screen.queryByRole("button", { name: swapToolsCopy.row.swapOverAria("Sol Ring", "$10") });
    // The sheet itself is the Decklist's (a take removes the row that opened it); the row says which card.
    function Open() {
      return <div data-testid="open-stand-ins">{useSwapTools()?.standIns?.oracleId ?? ""}</div>;
    }
    inTools(<DecklistRow deckId="d1" card={priced(900)} shoppingFigure={24} inShopping newestAsOf={asOf} />);
    expect(swap()).toBeNull();
    cleanup();
    inTools(<DecklistRow deckId="d1" card={priced(1500)} newestAsOf={asOf} />);
    expect(swap()).toBeNull();
    cleanup();
    inTools(<><DecklistRow deckId="d1" card={priced(1500)} shoppingFigure={24} inShopping newestAsOf={asOf} /><Open /></>);
    expect(screen.getByTestId("open-stand-ins")).toHaveTextContent("");
    await act(async () => swap()!.click());
    expect(screen.getByTestId("open-stand-ins")).toHaveTextContent("sol-ring");
  });
});

// Every way a decklist row opens the card asks for its art on the press: the name on a row with a
// meta line, the name on a Lands-group row without one, and the row body. The row's `imageUri` is
// the modal's URL (`probe:image-timing --modal`), so the bytes are ready when the modal draws.
describe("DecklistRow art preload", () => {
  const ART = "https://cards.scryfall.io/normal/front/a/b/art.jpg";
  let asked: string[] = [];
  const Real = window.Image;
  beforeEach(() => {
    asked = [];
    window.Image = class { set src(v: string) { asked.push(v); } } as unknown as typeof Image;
  });
  afterEach(() => { window.Image = Real; });

  it.each([
    ["a row with a meta line", { ...card, imageUri: ART }],
    ["a Lands-group row without one", { ...card, name: "Forest", oracleId: "forest", cardTypeGroup: "Lands", imageUri: ART }],
  ])("asks for the art when the name on %s is pressed", async (_label, row) => {
    renderRow(<DecklistRow deckId="d1" card={row as DeckDetailCard} newestAsOf={null} />);
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: cardDetailCopy.triggerAria(row.name) }));
    });
    expect(asked).toEqual([ART]);
  });

  it("asks for the art when the row body is pressed", async () => {
    renderRow(<DecklistRow deckId="d1" card={{ ...card, imageUri: ART }} newestAsOf={null} />);
    await act(async () => {
      fireEvent.click(document.querySelector("[data-decklist-row]")!);
    });
    expect(asked).toEqual([ART]);
  });
});

// I got it (plan PR 2): with the feature on, a Shopping row's tag is the button that opens the
// confirm, and below lg the stack is `buy` over `over $X`. With it off the row is main's (E1).
describe("DecklistRow with I got it", () => {
  const asOf = new Date("2026-09-20T00:00:00Z");
  const priced = (cents: number) => ({ ...(card as DeckDetailCard), owned: false, price: { cents, foilCents: null, etchedCents: null, asOf } });
  const tagName = gotItCopy.row.tagAria("Sol Ring");
  const tools = (ui: React.ReactNode) => <SwapToolsProvider deckId="d1" deckName="Test deck" storedLimitCents={null}>{ui}</SwapToolsProvider>;
  const row = () => document.querySelector<HTMLElement>("[data-decklist-row]")!;

  it("draws main's row with the feature off: no button, and over $X above the tag", () => {
    renderRow(tools(<DecklistRow deckId="d1" card={priced(1500)} shoppingFigure={24} inShopping newestAsOf={asOf} />));
    expect(screen.queryByRole("button", { name: tagName })).toBeNull();
    const word = screen.getByText(addPanelCopy.unowned.tag);
    const stacked = screen.getAllByText(swapToolsCopy.row.over("$10")).find((el) => el.className.split(/\s+/).includes("sr-only"))!;
    // `over $X` precedes the tag in the stack (screen-reader text: the plate's outline and the key's item carry it for the eye).
    expect(stacked.compareDocumentPosition(word) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("makes the Shopping tag the button with the feature on, buy over over $X", () => {
    renderRow(tools(<GotItProvider deckId="d1"><DecklistRow deckId="d1" card={priced(1500)} shoppingFigure={24} inShopping newestAsOf={asOf} /></GotItProvider>));
    const button = screen.getByRole("button", { name: tagName });
    const stacked = screen.getAllByText(swapToolsCopy.row.over("$10")).find((el) => button.contains(el))!;
    const word = within(button).getByText(addPanelCopy.unowned.tag);
    expect(word.compareDocumentPosition(stacked) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // Exactly one stacked copy: the old stack is not drawn beside the button.
    expect(screen.getAllByText(swapToolsCopy.row.over("$10")).filter((el) => el.className.split(/\s+/).includes("sr-only"))).toHaveLength(1);
  });

  it("opens the confirm, not the card's details, and holds the row's hover ground while it is up", async () => {
    const fetchCard = vi.fn().mockResolvedValue(null);
    render(
      <CardDetailProvider fetchCard={fetchCard}>
        <GotItProvider deckId="d1"><DecklistRow deckId="d1" card={priced(300)} shoppingFigure={24} inShopping newestAsOf={asOf} /></GotItProvider>
      </CardDetailProvider>,
    );
    expect(row().className).not.toContain("bg-[color:var(--elevated-hover)] [--row-bg");
    await act(async () => fireEvent.click(screen.getByRole("button", { name: tagName })));
    expect(screen.getByRole("dialog", { name: gotItCopy.confirm.title })).toBeInTheDocument();
    // The press is the tag's own: the row's details never open under the confirm.
    expect(fetchCard).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: tagName })).toHaveAttribute("aria-expanded", "true");
    expect(row().className).toContain("bg-[color:var(--elevated-hover)] [--row-bg:var(--elevated-hover)]");
  });

  const GROUND = "bg-[color:var(--elevated-hover)] [--row-bg:var(--elevated-hover)]";
  const only = { scryfallId: "a0000000-0000-4000-8000-000000000000", setCode: "mom", setName: "March of the Machine", collectorNumber: "137", releasedAt: null, imageUri: null, flavorName: null, finishes: ["nonfoil" as const], owned: {} };

  it("never dims the row while its write is in flight: it keeps its hover ground until the answer", async () => {
    const { markBought } = await import("../../app/decks/mark-bought-actions");
    const { loadPrintingChoices } = await import("../../app/collection/edit-actions");
    vi.mocked(loadPrintingChoices).mockResolvedValueOnce([only]);
    let resolve!: (v: unknown) => void;
    vi.mocked(markBought).mockReturnValueOnce(new Promise((r) => { resolve = r; }) as never);
    renderRow(<GotItProvider deckId="d1"><DecklistRow deckId="d1" card={priced(300)} shoppingFigure={24} inShopping newestAsOf={asOf} /></GotItProvider>);
    await act(async () => fireEvent.click(screen.getByRole("button", { name: tagName })));
    const add = await screen.findByRole("button", { name: gotItCopy.confirm.add(1) });
    await act(async () => fireEvent.click(add));
    // Esc closes the confirm; the write is still out.
    await act(async () => fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" }));
    expect(screen.queryByRole("dialog", { name: gotItCopy.confirm.title })).toBeNull();
    expect(add).not.toBeInTheDocument();
    expect(row().style.opacity).toBe("");
    expect(row().className).toContain(GROUND);
    const tag = screen.getByRole("button", { name: tagName });
    expect(tag).toHaveAttribute("aria-busy", "true");
    expect(tag.style.opacity).toBe("");
    expect((tag.firstElementChild as HTMLElement).style.opacity).toBe("");
    expect(within(tag).queryByText("adding…")).toBeNull();
    await act(async () => resolve({ refused: "notInDeck" }));
    expect(row().style.opacity).toBe("");
    expect(row().className).not.toContain(GROUND);
  });

  it("answers a stale refusal after the confirm closed with a line under the row, not a toast, and clears it on the next press", async () => {
    const { markBought } = await import("../../app/decks/mark-bought-actions");
    const { loadPrintingChoices } = await import("../../app/collection/edit-actions");
    vi.mocked(loadPrintingChoices).mockResolvedValue([only]);
    let resolve!: (v: unknown) => void;
    vi.mocked(markBought).mockReturnValueOnce(new Promise((r) => { resolve = r; }) as never);
    renderRow(<GotItProvider deckId="d1"><DecklistRow deckId="d1" card={priced(300)} shoppingFigure={24} inShopping newestAsOf={asOf} /></GotItProvider>);
    await act(async () => fireEvent.click(screen.getByRole("button", { name: tagName })));
    await act(async () => fireEvent.click(await screen.findByRole("button", { name: gotItCopy.confirm.add(1) })));
    await act(async () => fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" }));
    expect(screen.queryByText(gotItCopy.row.refused("stale"))).toBeNull();
    await act(async () => resolve({ stale: [{ scryfallId: only.scryfallId, finish: "nonfoil", quantity: 1 }] }));
    expect(screen.getByText(gotItCopy.row.refused("stale"))).toBeInTheDocument();
    // The row is back at rest and the tag takes a press again.
    expect(row().className).not.toContain(GROUND);
    const tag = screen.getByRole("button", { name: tagName });
    expect(tag).not.toHaveAttribute("aria-busy");
    await act(async () => fireEvent.click(tag));
    expect(screen.queryByText(gotItCopy.row.refused("stale"))).toBeNull();
  });

  it("keeps a refusal in the confirm's banner while the confirm is still up: no line under the row", async () => {
    const { markBought } = await import("../../app/decks/mark-bought-actions");
    const { loadPrintingChoices } = await import("../../app/collection/edit-actions");
    vi.mocked(loadPrintingChoices).mockResolvedValue([only]);
    vi.mocked(markBought).mockRejectedValueOnce(new Error("down"));
    renderRow(<GotItProvider deckId="d1"><DecklistRow deckId="d1" card={priced(300)} shoppingFigure={24} inShopping newestAsOf={asOf} /></GotItProvider>);
    await act(async () => fireEvent.click(screen.getByRole("button", { name: tagName })));
    await act(async () => fireEvent.click(await screen.findByRole("button", { name: gotItCopy.confirm.add(1) })));
    expect(screen.getByText(gotItCopy.confirm.failedTitle)).toBeInTheDocument();
    expect(screen.queryByText(gotItCopy.row.refused("failed"))).toBeNull();
  });

  it("disables the tag while an undo for its card is in flight, and only then", async () => {
    const { markBought } = await import("../../app/decks/mark-bought-actions");
    const { loadPrintingChoices } = await import("../../app/collection/edit-actions");
    const { previewRevert } = await import("../../app/collection/history-actions");
    const only = { scryfallId: "a0000000-0000-4000-8000-000000000000", setCode: "mom", setName: "March of the Machine", collectorNumber: "137", releasedAt: null, imageUri: null, flavorName: null, finishes: ["nonfoil" as const], owned: {} };
    vi.mocked(loadPrintingChoices).mockResolvedValueOnce([only]);
    // The copy went to an older deck, so the row stays and its tag is still drawn.
    vi.mocked(markBought).mockResolvedValueOnce({ applied: { id: "e0000000-0000-4000-8000-000000000001", receipt: { tookCopy: [], stillNeeds: 1 } } });
    let settle!: (v: unknown) => void;
    vi.mocked(previewRevert).mockReturnValueOnce(new Promise((r) => { settle = r; }) as never);
    renderRow(<GotItProvider deckId="d1"><DecklistRow deckId="d1" card={priced(300)} shoppingFigure={24} inShopping newestAsOf={asOf} /></GotItProvider>);
    const tag = screen.getByRole("button", { name: tagName });
    await act(async () => fireEvent.click(tag));
    await act(async () => fireEvent.click(await screen.findByRole("button", { name: gotItCopy.confirm.add(1) })));
    expect(tag).not.toHaveAttribute("aria-disabled");
    await act(async () => fireEvent.click(screen.getByRole("button", { name: gotItCopy.receipt.undoAria("Sol Ring") })));
    expect(tag).toHaveAttribute("aria-disabled", "true");
    // Pending pattern K1: waiting, never dimmed. The plate keeps full opacity and draws the busy edge.
    expect(tag).toHaveAttribute("aria-busy", "true");
    expect((tag.firstElementChild as HTMLElement).style.opacity).toBe("");
    expect(tag).toHaveTextContent(gotItCopy.receipt.undoing);
    // A press while the undo is in flight opens nothing.
    await act(async () => fireEvent.click(tag));
    expect(screen.queryByRole("dialog", { name: gotItCopy.confirm.title })).toBeNull();
    await act(async () => settle({ notFound: true }));
    expect(tag).not.toHaveAttribute("aria-disabled");
  });

  it("draws the held slot in the row's own shell, with no control in it, and fades back in on return", () => {
    renderRow(<GotItProvider deckId="d1"><DecklistRow deckId="d1" card={priced(300)} held shoppingFigure={24} inShopping newestAsOf={asOf} /></GotItProvider>);
    const held = document.querySelector<HTMLElement>("[data-held-slot]")!;
    expect(held.textContent).toBe(gotItCopy.slot.held("Sol Ring"));
    expect(held.parentElement!.className).toContain("anim-slot-in");
    expect(held.querySelector("button, a, [tabindex]")).toBeNull();
    expect(screen.queryByRole("button", { name: tagName })).toBeNull();
  });

  it("leaves the All tab's collapsed tag inert with the feature on", () => {
    renderRow(<GotItProvider deckId="d1"><DecklistRow deckId="d1" card={priced(300)} newestAsOf={asOf} /></GotItProvider>);
    expect(screen.queryByRole("button", { name: tagName })).toBeNull();
  });
});

// A precon's list (its handoff's O2): a row the reader cannot edit. The same unowned auto card
// draws a buy tag, an auto tag and a remove control in a deck, and none of them read-only.
describe("DecklistRow readOnly", () => {
  const precon = {
    ...card, owned: false, auto: true, printedSetCode: "cmm", printedCollectorNumber: "712",
  } as DeckDetailCard;

  it("draws the printing in place of the buy tag, and no keep or remove control", () => {
    renderRow(<DecklistRow deckId="" card={precon} readOnly newestAsOf={null} />);
    expect(screen.getByText("CMM 712")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Keep Sol Ring in this deck/ })).toBeNull();
    expect(screen.queryByRole("button", { name: addPanelCopy.row.removeAria("Sol Ring") })).toBeNull();
    expect(document.body.textContent).not.toMatch(/buy/i);
  });

  it("draws the glint in place of the printed `· foil`, right after the dot, when the box's copies are foil", () => {
    renderRow(<DecklistRow deckId="" card={{ ...precon, printedFoil: true }} readOnly newestAsOf={null} />);
    expect(screen.getByText("CMM 712")).toBeInTheDocument();
    expect(screen.queryByText(/· foil/)).toBeNull();
    const glint = screen.getByTestId("foil-mark");
    // Spoken: the printed `· foil` was text, so the glint that replaces it keeps the finish in the accessibility tree.
    expect(glint.getAttribute("role")).toBe("img");
    expect(glint.getAttribute("aria-label")).toBe("foil");
    const row = document.querySelector("[data-decklist-row]")!;
    expect(row.firstElementChild!.nextElementSibling!.contains(glint)).toBe(true);
    cleanup();
    renderRow(<DecklistRow deckId="" card={precon} readOnly newestAsOf={null} />);
    expect(screen.queryByTestId("foil-mark")).toBeNull();
  });

  it("is what removes them: the same card in a deck has all three", () => {
    renderRow(<DecklistRow deckId="d1" card={precon} newestAsOf={null} />);
    expect(screen.queryByText("CMM 712")).toBeNull();
    expect(screen.getByRole("button", { name: /Keep Sol Ring in this deck/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: addPanelCopy.row.removeAria("Sol Ring") })).toBeInTheDocument();
    expect(document.body.textContent).toMatch(/buy/i);
  });
});

describe("DecklistRow readOnly count", () => {
  it("speaks a multi-copy count, since no remove control does", () => {
    renderRow(<DecklistRow deckId="" card={{ ...card, quantity: 3 }} readOnly newestAsOf={null} />);
    // Through the focusable name's description, not only as text beside it.
    const name = screen.getAllByRole("button", { name: /Sol Ring/ })[0];
    expect(name).toHaveAccessibleDescription(expect.stringContaining(addPanelCopy.row.quantitySpoken(3)));
  });

  it("leaves it to the remove control in a deck", () => {
    renderRow(<DecklistRow deckId="d1" card={{ ...card, quantity: 3 }} newestAsOf={null} />);
    expect(screen.queryByText(addPanelCopy.row.quantitySpoken(3))).toBeNull();
  });
});



// The marks fold by the row's own width (L3). Class-level: jsdom computes no layout, so these pin the spelling of each tier.
describe("DecklistRow, folding the marks", () => {
  const four = { ...(card as DeckDetailCard), facts: ["gameChanger", "massLandDenial", "extraTurns", "tutor"] } as DeckDetailCard;
  const tokens = (el: Element) => el.className.split(/\s+/);
  const wrapperOf = (label: string) => screen.getByLabelText(label).closest("span.inline-flex.flex-none")!;
  // The tier's own item: the outer span that carries the visibility classes, with the aria-hidden figure inside it.
  const plusSpans = () => Array.from(document.querySelectorAll<HTMLElement>("[data-decklist-row] span.flex-none")).filter((el) => /^\+\d$/.test(el.textContent ?? ""));

  it("folds an All row's marks to sr-only, never display:none, so a screen reader keeps them", () => {
    renderRow(<DecklistRow deckId="d1" card={four} newestAsOf={null} />);
    const names = [cardMarkCopy.gameChanger, cardMarkCopy.massLandDenial, cardMarkCopy.extraTurns, cardMarkCopy.tutor];
    for (const n of names) {
      const t = tokens(wrapperOf(n));
      expect(t.some((c) => c.includes("hidden"))).toBe(false);
    }
    // One more mark kept at every tier than before the All row's price became a bare `$` (Hugh, 2026-10-16): all four at
    // the wide tier, the first two at the middle one (a 900px grid column), the first alone in the tight one (a phone). The
    // first never folds.
    expect(tokens(wrapperOf(cardMarkCopy.tutor))).toContain("@max-[480px]:sr-only");
    expect(tokens(wrapperOf(cardMarkCopy.tutor))).not.toContain("sr-only");
    expect(tokens(wrapperOf(cardMarkCopy.extraTurns))).toContain("@max-[480px]:sr-only");
    expect(tokens(wrapperOf(cardMarkCopy.massLandDenial))).toContain("@max-[360px]:sr-only");
    expect(tokens(wrapperOf(cardMarkCopy.massLandDenial))).not.toContain("@max-[480px]:sr-only");
    expect(tokens(wrapperOf(cardMarkCopy.gameChanger)).some((c) => c.includes("sr-only"))).toBe(false);
  });

  // ONE HIDDEN MARK SHOWS ITSELF (Hugh, 2026-10-27): a tier that would fold exactly one mark draws it instead of a `+1`.
  it("draws a fifth mark itself at the wide tier rather than a +1, and folds it with the rest below", () => {
    renderRow(<DecklistRow deckId="d1" card={{ ...four, comboPartner: { oracleId: "scepter", name: "Isochron Scepter" } } as DeckDetailCard} newestAsOf={null} />);
    const glyphWrap = screen.getAllByTestId("combo-glyph")[0].closest("span.inline-flex.flex-none")!;
    expect(tokens(glyphWrap)).not.toContain("sr-only");
    expect(tokens(glyphWrap)).toContain("@max-[480px]:sr-only");
    expect(plusSpans().map((p) => p.textContent)).toEqual(["+3", "+4"]);
  });

  it("at the tight tier's boundary: two marks draw both and no +1; three draw the first and +2", () => {
    const two = { ...four, facts: ["gameChanger", "tutor"] } as DeckDetailCard;
    renderRow(<DecklistRow deckId="d1" card={two} newestAsOf={null} />);
    for (const n of [cardMarkCopy.gameChanger, cardMarkCopy.tutor]) {
      expect(tokens(wrapperOf(n)).some((c) => c.includes("sr-only"))).toBe(false);
    }
    expect(plusSpans()).toHaveLength(0);
    cleanup();

    const three = { ...four, facts: ["gameChanger", "massLandDenial", "tutor"] } as DeckDetailCard;
    renderRow(<DecklistRow deckId="d1" card={three} newestAsOf={null} />);
    // The middle tier would fold the third alone, so it draws all three; the tight tier folds two, behind a +2.
    expect(tokens(wrapperOf(cardMarkCopy.tutor))).toContain("@max-[360px]:sr-only");
    expect(tokens(wrapperOf(cardMarkCopy.tutor))).not.toContain("@max-[480px]:sr-only");
    expect(tokens(wrapperOf(cardMarkCopy.massLandDenial))).toContain("@max-[360px]:sr-only");
    expect(plusSpans().map((p) => p.textContent)).toEqual(["+2"]);
    expect(tokens(plusSpans()[0])).toContain("@max-[360px]:inline");
  });

  it("draws a Shopping row's one mark itself at every width, and +2 from two", () => {
    const one = { ...four, owned: false, facts: ["tutor"] } as DeckDetailCard;
    renderRow(<DecklistRow deckId="d1" card={one} shoppingFigure={24} inShopping newestAsOf={null} />);
    expect(tokens(wrapperOf(cardMarkCopy.tutor)).some((c) => c.includes("sr-only"))).toBe(false);
    expect(plusSpans()).toHaveLength(0);
    cleanup();

    renderRow(<DecklistRow deckId="d1" card={{ ...one, facts: ["gameChanger", "tutor"] } as DeckDetailCard} shoppingFigure={24} inShopping newestAsOf={null} />);
    for (const n of [cardMarkCopy.gameChanger, cardMarkCopy.tutor]) expect(tokens(wrapperOf(n))).toContain("@max-[480px]:sr-only");
    expect(plusSpans().map((p) => p.textContent)).toEqual(["+2"]);
  });

  it("draws one +N per tier, aria-hidden, counting what that tier folds", () => {
    renderRow(<DecklistRow deckId="d1" card={four} newestAsOf={null} />);
    const plus = plusSpans();
    // Four marks fold nothing at the wide tier, so it draws no +N; the middle tier folds two and the tight one three.
    expect(plus.map((p) => p.textContent)).toEqual(["+2", "+3"]);
    for (const p of plus) expect(p.querySelector("[aria-hidden='true']")!.textContent).toMatch(/^\+\d$/);
    expect(tokens(plus[0])).toEqual(expect.arrayContaining(["@min-[360px]:@max-[480px]:inline"]));
    expect(tokens(plus[1])).toContain("@max-[360px]:inline");
  });

  // d9, 2026-10-16: a phone Shopping row is a tight one, so the +N stands in for its marks there too, or they reach no screen.
  it("folds every mark of a Shopping row at the middle tier, and keeps one +N standing in for them in the middle and tight tiers", () => {
    renderRow(<DecklistRow deckId="d1" card={{ ...four, owned: false }} shoppingFigure={24} inShopping newestAsOf={null} />);
    for (const n of [cardMarkCopy.gameChanger, cardMarkCopy.tutor]) expect(tokens(wrapperOf(n))).toContain("@max-[480px]:sr-only");
    const plus = plusSpans();
    expect(plus.map((p) => p.textContent)).toEqual(["+4"]);
    expect(tokens(plus[0])).toEqual(expect.arrayContaining(["hidden", "@max-[480px]:inline"]));
    expect(tokens(plus[0]).some((c) => c.startsWith("@min-"))).toBe(false);
  });

  it("keeps an inactive tier's visibility OUTSIDE a fine pointer's tooltip wrapper, so it is no empty flex item", () => {
    vi.stubGlobal("matchMedia", (q: string) => ({
      matches: q.includes("pointer: fine"), media: q, onchange: null, addListener: vi.fn(), removeListener: vi.fn(),
      addEventListener: vi.fn(), removeEventListener: vi.fn(), dispatchEvent: vi.fn(),
    }));
    try {
      renderRow(<DecklistRow deckId="d1" card={four} newestAsOf={null} />);
      const nameBlock = screen.getByRole("button", { name: new RegExp(`^${cardDetailCopy.triggerAria(card.name)}`) }).parentElement!;
      for (const tier of plusSpans()) {
        // The item the name block's gap sees is the one that is `hidden`: nothing hidden sits inside a visible wrapper.
        expect(tier.parentElement).toBe(nameBlock);
        expect(tokens(tier)).toContain("hidden");
      }
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("draws no +N for a row with no marks, and puts @container on the row's own wrapper", () => {
    renderRow(<DecklistRow deckId="d1" card={card} newestAsOf={null} />);
    expect(plusSpans()).toHaveLength(0);
    expect(document.querySelector("[data-decklist-row]")!.parentElement!.className.split(/\s+/)).toContain("@container");
  });

  it("lets a qualified price grow the buy column leftward rather than over its neighbour", () => {
    const asOf = new Date("2026-09-20T00:00:00Z");
    const priced = { ...(card as DeckDetailCard), owned: false, price: { cents: null, foilCents: null, etchedCents: 1250, asOf } } as DeckDetailCard;
    renderRow(<DecklistRow deckId="d1" card={priced} inShopping shoppingFigure={24} newestAsOf={asOf} />);
    const slot = document.querySelector<HTMLElement>("[data-decklist-row] .min-w-\\[84px\\]")!;
    expect(slot).not.toBeNull();
    expect(tokens(slot)).not.toContain("w-[84px]");
    // The fixture really is the wide one: an etched-only price draws its qualifier.
    expect(slot.textContent).toContain("etched");
  });

  it("reserves no 72px track on a read-only row", () => {
    renderRow(<DecklistRow deckId="" card={{ ...(card as DeckDetailCard), manaCost: null }} readOnly newestAsOf={null} />);
    expect(document.querySelector("[data-decklist-row] span.w-\\[72px\\]")).toBeNull();
  });

  it("sets the +N tier's own line box small, so a visible counter cannot grow the 34px row", () => {
    renderRow(<DecklistRow deckId="d1" card={four} newestAsOf={null} />);
    for (const tier of plusSpans()) expect(tokens(tier)).toEqual(expect.arrayContaining(["leading-none", "text-[11px]"]));
  });

  it("draws no empty slot for a marker that draws nothing, which would add a flex gap before the tag", () => {
    // A free card's availability is a summary the marker answers with null: its wrapper must not stand empty in the row.
    const free = { ...(card as DeckDetailCard), owned: false, availability: { owned: 4, hard: 0, soft: 0, free: 4, claims: [] } };
    renderRow(<DecklistRow deckId="d1" card={free} inShopping shoppingFigure={24} newestAsOf={null} />);
    expect(Array.from(document.querySelectorAll("[data-decklist-row] span")).filter((el) => el.childElementCount === 0 && el.textContent === "" && el.className.includes("inline-flex flex-none"))).toHaveLength(0);
  });

  // From the middle tier in All too (d9, 2026-10-16), as in Shopping: at 900 a row reading `1 in a draft` cut a 20-character name.
  it("folds an All row's marker word to its glyph at the middle tier, keeping a count and the spoken sentence", () => {
    const over = { ...(card as DeckDetailCard), availability: { owned: 1, hard: 1, soft: 0, free: -2, claims: [] } };
    renderRow(<DecklistRow deckId="d1" card={over} newestAsOf={null} />);
    const folded = Array.from(document.querySelectorAll<HTMLElement>("[data-decklist-row] span")).filter((el) => tokens(el).includes("@max-[480px]:hidden"));
    expect(folded.length).toBeGreaterThan(0);
    // The count stays outside the folded span, and the sentence is read in full.
    expect(document.querySelector("[data-decklist-row]")!.textContent).toContain("2");
    expect(document.querySelector("[data-decklist-row] .sr-only")).not.toBeNull();
  });
});

// Social R2 PR A: the other-ways press reads a friend's spare on every row the deck is buying (#1875: All's missing
// rows too), at both widths, beside or instead of ⇄.
describe("DecklistRow, the other-ways press", () => {
  const asOf = new Date("2026-09-20T00:00:00Z");
  const missing = (cents: number) =>
    ({ ...(card as DeckDetailCard), owned: false, price: { cents, foilCents: null, etchedCents: null, asOf } }) as DeckDetailCard;
  const fetchMock = vi.fn();
  beforeEach(() => {
    vi.stubGlobal("fetch", fetchMock);
    fetchMock.mockReset();
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({
        spares: [{ oracleId: card.oracleId, friend: { publicId: "p", displayName: "Ana", commander: null, pods: [] }, spare: 1 }],
      }),
    });
  });
  afterEach(() => vi.unstubAllGlobals());
  const withSpares = async (ui: React.ReactNode, tools = true) => {
    await act(async () => {
      renderRow(
        <FriendSparesProvider oracleIds={[card.oracleId]} newestAsOf={asOf}>
          {tools ? (
            <SwapToolsProvider deckId="d1" deckName="Test deck" storedLimitCents={null}>{ui}</SwapToolsProvider>
          ) : (
            ui
          )}
        </FriendSparesProvider>,
      );
    });
  };

  it("draws the spare glyph on a Shopping row the deck is buying, named for the spare", async () => {
    await withSpares(<DecklistRow deckId="d1" card={missing(500)} inShopping newestAsOf={asOf} />);
    const press = screen.getByTestId("other-ways");
    expect(press.getAttribute("aria-label")).toBe(spareCopy.markerAria("Sol Ring"));
    expect(within(press).queryByTestId("standin-glyph")).toBeNull();
  });

  it("draws no press on an All row at any width: it is a buying control, and buying is Shopping's (L2)", async () => {
    await withSpares(<DecklistRow deckId="d1" card={missing(500)} newestAsOf={asOf} />);
    expect(screen.queryByTestId("other-ways")).toBeNull();
  });

  it("draws the press before the buy tag in the DOM, so it sits before it at every width", async () => {
    await withSpares(<DecklistRow deckId="d1" card={missing(500)} inShopping newestAsOf={asOf} />);
    const press = screen.getByTestId("other-ways");
    const tag = screen.getByText(/buy/i, { selector: "span" });
    expect(press.compareDocumentPosition(tag) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("draws nothing on a row the collection holds", async () => {
    await withSpares(<DecklistRow deckId="d1" card={{ ...(card as DeckDetailCard), owned: true }} newestAsOf={asOf} />);
    expect(screen.queryByTestId("other-ways")).toBeNull();
  });

  it("holds ⇄ and the glyph on an over-limit Shopping row, replacing the row's own ⇄", async () => {
    await withSpares(<DecklistRow deckId="d1" card={missing(1500)} shoppingFigure={24} inShopping newestAsOf={asOf} />);
    const presses = screen.getAllByTestId("other-ways");
    expect(presses).toHaveLength(1);
    expect(presses[0].getAttribute("aria-label")).toBe(spareCopy.pressBothAria("Sol Ring", "$10"));
    expect(screen.queryByRole("button", { name: swapToolsCopy.row.swapOverAria("Sol Ring", "$10") })).toBeNull();
  });

  it("offers no ⇄ on an All row over the limit: stand-ins open from Shopping alone", async () => {
    await withSpares(<DecklistRow deckId="d1" card={missing(1500)} newestAsOf={asOf} />);
    expect(screen.queryByTestId("standin-glyph")).toBeNull();
  });

  it("opens the spares-only modal with the swap tools off", async () => {
    await withSpares(<DecklistRow deckId="d1" card={missing(500)} inShopping newestAsOf={asOf} />, false);
    await act(async () => { fireEvent.click(screen.getByTestId("other-ways")); });
    expect(screen.getByRole("dialog", { name: spareCopy.modalTitleSpares })).toBeInTheDocument();
  });
});

// THE COMBO MARK (single-line row PR 2): the last mark, after the facts, folding in the same order. A card with a
// two-card combo partner in this deck draws the glyph, and the name's description speaks the deck-scope sentence.
describe("DecklistRow, the combo mark", () => {
  const scepter = { oracleId: "scepter", name: "Isochron Scepter" };
  const plusSpans = () => Array.from(document.querySelectorAll<HTMLElement>("[data-decklist-row] span.flex-none")).filter((el) => /^\+\d$/.test(el.textContent ?? ""));

  it("draws the glyph and speaks the in-deck partner", () => {
    renderRow(<DecklistRow deckId="d1" card={{ ...card, comboPartner: scepter, comboOtherPartners: 1 }} newestAsOf={null} />);
    expect(screen.getAllByTestId("combo-glyph").length).toBeGreaterThan(0);
    const [trigger] = screen.getAllByRole("button", { name: /Sol Ring/ });
    const spoken = (trigger.getAttribute("aria-describedby") ?? "").split(" ").map((id) => document.getElementById(id)?.textContent);
    expect(spoken).toContain("Two-card combo with Isochron Scepter, and 1 other in this deck.");
  });

  it("draws no glyph for a card with no in-deck partner", () => {
    renderRow(<DecklistRow deckId="d1" card={{ ...card, comboPartner: null }} newestAsOf={null} />);
    expect(screen.queryByTestId("combo-glyph")).toBeNull();
  });

  // The heavy row: three facts and the combo are four marks, so the combo is the 4th and folds at every width.
  it("is the last mark, so beside three facts it is the 4th and folds below the wide tier", () => {
    renderRow(
      <DecklistRow
        deckId="d1"
        card={{ ...(card as DeckDetailCard), facts: ["gameChanger", "massLandDenial", "tutor"], comboPartner: scepter } as DeckDetailCard}
        newestAsOf={null}
      />,
    );
    const glyphWrap = screen.getAllByTestId("combo-glyph")[0].closest("span.inline-flex.flex-none")!;
    expect(glyphWrap.className.split(/\s+/)).toContain("@max-[480px]:sr-only");
    expect(plusSpans().map((p) => p.textContent)).toEqual(["+2", "+3"]);
  });
});

// THE +N SUPPRESSES THE ROW'S PREVIEW (d9, 2026-10-16): the chip's tooltip lists the folded marks, and the card would cover the
// rows under it. Entering the chip closes the preview; leaving it for the name opens it again.
describe("DecklistRow, the +N and the row's preview", () => {
  const heavy = {
    ...(card as DeckDetailCard),
    imageUri: "https://cards.example/sol-ring.jpg",
    facts: ["gameChanger", "massLandDenial", "extraTurns", "tutor"],
  } as DeckDetailCard;
  const preview = () => screen.queryByTestId("hover-preview");
  const chip = () => Array.from(document.querySelectorAll<HTMLElement>("[data-decklist-row] span.flex-none")).find((el) => /^\+\d$/.test(el.textContent ?? ""))!;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal("matchMedia", (q: string) => ({
      matches: q === "(hover: hover)", media: q, onchange: null, addListener: vi.fn(), removeListener: vi.fn(),
      addEventListener: vi.fn(), removeEventListener: vi.fn(), dispatchEvent: vi.fn(),
    }));
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("closes the preview while the pointer is on the +N, and opens it again on leaving for the name", () => {
    render(
      <CardDetailProvider fetchCard={vi.fn().mockResolvedValue(null)}>
        <HoverPreviewProvider>
          <DecklistRow deckId="d1" card={heavy} newestAsOf={null} />
        </HoverPreviewProvider>
      </CardDetailProvider>,
    );
    const row = document.querySelector<HTMLElement>("[data-decklist-row]")!;
    fireEvent.mouseEnter(row, { clientX: 100, clientY: 100 });
    act(() => void vi.advanceTimersByTime(1000));
    expect(preview()).not.toBeNull();

    // Moving within the row: React derives enter and leave from over/out, so the pointer comes from (and goes back to) the name.
    const name = row.querySelector<HTMLElement>("button")!;
    fireEvent.mouseOut(name, { clientX: 140, clientY: 100, relatedTarget: chip() });
    fireEvent.mouseMove(chip(), { clientX: 141, clientY: 100 });
    act(() => void vi.advanceTimersByTime(1000));
    expect(preview()).toBeNull();

    fireEvent.mouseOut(chip(), { clientX: 120, clientY: 100, relatedTarget: name });
    act(() => void vi.advanceTimersByTime(1000));
    expect(preview()).not.toBeNull();
  });
});

// A two-faced card's All row prints its front face beside the `//` mark (d9, 2026-10-16), and a split card keeps both halves.
describe("DecklistRow, a two-faced card's name", () => {
  it("prints the front face and the mark, with the whole name as the press's name", () => {
    renderRow(<DecklistRow deckId="d1" card={{ ...card, name: "Reidane, God of the Worthy // Valkmira, Protector's Shield", layout: "modal_dfc" } as DeckDetailCard} newestAsOf={null} />);
    expect(screen.getByText("Reidane, God of the Worthy")).toBeInTheDocument();
    expect(screen.queryByText(/Valkmira, Protector's Shield/)).toBeNull();
    expect(screen.getByRole("button", { name: cardDetailCopy.triggerAria("Reidane, God of the Worthy // Valkmira, Protector's Shield") })).toBeInTheDocument();
  });

  it("keeps both halves of a split card, which has one face", () => {
    renderRow(<DecklistRow deckId="d1" card={{ ...card, name: "Fire // Ice", layout: "split" } as DeckDetailCard} newestAsOf={null} />);
    expect(screen.getByText("Fire // Ice")).toBeInTheDocument();
  });
});

// THE ONE-LINE ROW AT EVERY WIDTH (Hugh, 2026-10-16): the phone draws the boards' tight tier on one 34px line, so no class in
// the row is gated on `md` and nothing wraps. Class-level: jsdom computes no layout, so these pin the spelling.
describe("DecklistRow, one line at every width", () => {
  const withCost = { ...card, manaCost: "{2}{U}{B}" } as DeckDetailCard;
  const foiled = (over: Partial<DeckDetailCard> = {}) =>
    ({ ...(card as DeckDetailCard), imageUri: "https://cards.example/c.jpg", foil: "foil", manaCost: "{2}{U}", ...over }) as DeckDetailCard;
  const row = () => document.querySelector<HTMLElement>("[data-decklist-row]")!;
  const tokens = (el: Element) => el.className.split(/\s+/);
  // The buy tag's own type steps up at md (`PLACEMENT.row`, shared with the synergy rows), which moves no layout.
  const gated = (el: Element) =>
    tokens(el).filter((c) => (c.startsWith("md:") || c.startsWith("max-md:")) && c !== "md:text-[9.5px]");

  it("draws every row one 34px line, gating nothing on md, in All, Shopping and for a land", () => {
    for (const c of [
      <DecklistRow key="a" deckId="d1" card={withCost} newestAsOf={null} />,
      <DecklistRow key="s" deckId="d1" card={{ ...withCost, owned: false }} shoppingFigure={24} inShopping newestAsOf={null} />,
      <DecklistRow key="l" deckId="d1" card={{ ...card, manaCost: null, cardTypeGroup: "Lands" } as DeckDetailCard} newestAsOf={null} />,
    ]) {
      renderRow(c);
      expect(tokens(row())).toContain("min-h-[34px]");
      expect(tokens(row())).not.toContain("flex-wrap");
      expect(Array.from(row().querySelectorAll("*")).flatMap(gated)).toEqual([]);
      cleanup();
    }
  });

  it("draws an All row's cost once, in the fixed 72px track last before the ✕", () => {
    renderRow(<DecklistRow deckId="d1" card={withCost} newestAsOf={null} />);
    const spoken = screen.getAllByText(spokenManaCost("{2}{U}{B}"));
    expect(spoken).toHaveLength(1);
    const track = spoken[0].closest("span.flex.flex-none")!;
    expect(tokens(track)).toContain("order-1");
    expect(track.querySelector("span")).toHaveStyle({ width: `${COST_TRACK}px` });
    const remove = screen.getByRole("button", { name: addPanelCopy.row.removeAria("Sol Ring") });
    expect(tokens(remove)).toContain("order-2");
  });

  it("keeps the 72px track empty for a costless All row, so its price lines up with a costed row's", () => {
    renderRow(<DecklistRow deckId="d1" card={{ ...card, manaCost: null, cardTypeGroup: "Lands" } as DeckDetailCard} newestAsOf={null} />);
    expect(row().querySelector("span.w-\\[72px\\].order-1")).not.toBeNull();
  });

  it("draws no pips and no EDHREC figure on a Shopping row, with the buy tag in its 84px column and the ✕ after it", () => {
    renderRow(<DecklistRow deckId="d1" card={{ ...withCost, owned: false }} shoppingFigure={24} inShopping newestAsOf={null} />);
    expect(screen.queryByText(spokenManaCost("{2}{U}{B}"))).toBeNull();
    expect(screen.queryByText(/edhrec/)).toBeNull();
    expect(row().querySelector("span.order-1.min-w-\\[84px\\]")).not.toBeNull();
    const remove = screen.getByRole("button", { name: addPanelCopy.row.removeAria("Sol Ring") });
    expect(tokens(remove)).toContain("order-2");
  });

  it("keeps the ✕ a 26px column with a coarse pointer's 44px hit drawn past it", () => {
    renderRow(<DecklistRow deckId="d1" card={card} newestAsOf={null} />);
    const remove = screen.getByRole("button", { name: addPanelCopy.row.removeAria("Sol Ring") });
    expect(tokens(remove)).toEqual(expect.arrayContaining(["w-[26px]", "pointer-coarse:after:h-[max(44px,100%)]", "pointer-coarse:after:w-[max(44px,100%)]"]));
    expect(tokens(remove)).not.toContain("w-[44px]");
  });

  // L5 at every width (d9, 2026-10-16): the glint TAKES the filled dot's place; the phone no longer draws both.
  it("draws a foil owned card's glint in the dot's place and no dot, at every width", () => {
    renderRow(<DecklistRow deckId="d1" card={foiled()} newestAsOf={null} />);
    const glints = screen.getAllByTestId("foil-mark");
    expect(glints).toHaveLength(1);
    const slot = glints[0].closest("span.flex-none")!;
    expect(tokens(slot)).toEqual(expect.arrayContaining(["flex", "w-[8px]", "h-[8px]"]));
    expect(tokens(slot)).not.toContain("hidden");
    const dot = row().firstElementChild!;
    expect(tokens(dot)).toContain("hidden");
  });

  it("keeps the dot and draws no glint in its place on a dashed, proxied or stepper row", () => {
    renderRow(<DecklistRow deckId="d1" card={{ ...foiled(), owned: false }} newestAsOf={null} />);
    expect(screen.queryByTestId("foil-mark")).toBeNull();
    cleanup();
    renderRow(<DecklistRow deckId="d1" card={foiled({ proxied: true })} newestAsOf={null} />);
    expect(screen.queryByTestId("foil-mark")).toBeNull();
    cleanup();
    renderRow(<DecklistRow deckId="d1" card={foiled({ typeLine: "Basic Land — Forest", cardTypeGroup: "Lands", name: "Forest", manaCost: null })} newestAsOf={null} />);
    expect(screen.queryByTestId("foil-mark")).toBeNull();
  });

  // Part-foil (foil handoff F2, Q1): the Collection's tally, after the dot, which stays.
  it("draws the glint and the count after the dot when only some copies are foil, and keeps the dot", () => {
    renderRow(<DecklistRow deckId="d1" card={foiled({ foil: undefined, quantity: 3, foilCopies: 1 })} newestAsOf={null} />);
    const tally = screen.getByTestId("foil-tally");
    expect(tally.textContent).toContain("1");
    expect(tokens(row().firstElementChild!)).not.toContain("hidden");
    expect(document.body.textContent).toContain(foilPartSentence(1, 3, false));
  });

  it("draws the part tally on a basic land's stepper row, and the glint alone when every copy is foil", () => {
    const basic = { typeLine: "Basic Land — Island", cardTypeGroup: "Lands", name: "Island", manaCost: null, foil: undefined, quantity: 12 } as Partial<DeckDetailCard>;
    renderRow(<DecklistRow deckId="d1" card={foiled({ ...basic, foilCopies: 1 })} newestAsOf={null} />);
    expect(screen.getByTestId("foil-tally")).not.toBeNull();
    cleanup();
    renderRow(<DecklistRow deckId="d1" card={foiled({ ...basic, foilCopies: 12 })} newestAsOf={null} />);
    expect(screen.queryByTestId("foil-tally")).toBeNull();
  });

  it("says the finish in the row's description, once, and draws the glint silent", () => {
    renderRow(<DecklistRow deckId="d1" card={foiled({ foil: "etched" })} newestAsOf={null} />);
    const name = screen.getByRole("button", { name: new RegExp(`^${cardDetailCopy.triggerAria(card.name)}`) });
    const ids = name.getAttribute("aria-describedby")!.split(" ");
    expect(ids.map((id) => document.getElementById(id)?.textContent).filter((t) => t === foilMarkCopy.name.etched)).toHaveLength(1);
    for (const g of screen.getAllByTestId("foil-mark")) expect(g.getAttribute("aria-hidden")).toBe("true");
  });

  it("gives a live row and its receipt the same minimum height, so the rows below do not move on Undo", () => {
    const mins = (el: Element) => tokens(el).filter((c) => c.includes("min-h-")).sort();
    for (const inShopping of [false, true]) {
      renderRow(<DecklistRow deckId="d1" card={{ ...withCost, owned: !inShopping }} inShopping={inShopping} newestAsOf={null} />);
      const live = mins(row());
      cleanup();
      renderRow(<DecklistRow deckId="d1" card={{ ...withCost, owned: !inShopping }} inShopping={inShopping} spent newestAsOf={null} />);
      expect(mins(document.querySelector("[class*='rounded-[7px]'][class*='min-h-']")!)).toEqual(live);
      cleanup();
    }
  });

  it("keeps the auto tag ahead of the pip track and the ✕, so it flows left of the fixed columns", () => {
    renderRow(<DecklistRow deckId="d1" card={foiled({ auto: true })} newestAsOf={null} />);
    const tag = row().querySelector<HTMLElement>("span.contents")!;
    expect(tokens(tag)).not.toContain("order-1");
    const remove = screen.getByRole("button", { name: addPanelCopy.row.removeAria(card.name) });
    expect(tag.compareDocumentPosition(remove) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  // The +N's folded marks reach a phone through a tap (d9, 2026-10-16), and the tap opens the bubble, not card details.
  // The folded availability glyph's word reaches a phone the same way (d9, 2026-10-16).
  it("opens the availability marker's bubble on a tap with a coarse pointer, and the tap goes no further", async () => {
    vi.stubGlobal("matchMedia", (q: string) => ({
      matches: q.includes("pointer: coarse"), media: q, onchange: null, addListener: vi.fn(), removeListener: vi.fn(),
      addEventListener: vi.fn(), removeEventListener: vi.fn(), dispatchEvent: vi.fn(),
    }));
    try {
      const fetchCard = vi.fn().mockResolvedValue(null);
      render(
        <CardDetailProvider fetchCard={fetchCard}>
          <DecklistRow deckId="d1" card={{ ...(card as DeckDetailCard), availability: { owned: 1, hard: 1, soft: 0, free: -1, claims: [{ id: "d1", name: "Atraxa", quantity: 1, mature: true, pending: false, commander: false, senior: true }] } } as DeckDetailCard} newestAsOf={null} />
        </CardDetailProvider>,
      );
      const marker = screen.getByText("short");
      expect(marker.closest("[class*='pointer-coarse:after:h-[max(44px,100%)]']")).not.toBeNull();
      await act(async () => { fireEvent.click(marker); });
      expect(screen.getByTestId("fact-tooltip")).toBeInTheDocument();
      expect(fetchCard).not.toHaveBeenCalled();
      expect(screen.queryByRole("dialog")).toBeNull();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("opens the +N's bubble on a tap with a coarse pointer, and the tap goes no further", async () => {
    vi.stubGlobal("matchMedia", (q: string) => ({
      matches: q.includes("pointer: coarse"), media: q, onchange: null, addListener: vi.fn(), removeListener: vi.fn(),
      addEventListener: vi.fn(), removeEventListener: vi.fn(), dispatchEvent: vi.fn(),
    }));
    try {
      const fetchCard = vi.fn().mockResolvedValue(null);
      render(
        <CardDetailProvider fetchCard={fetchCard}>
          <DecklistRow deckId="d1" card={{ ...(card as DeckDetailCard), facts: ["gameChanger", "massLandDenial", "extraTurns", "tutor"] } as DeckDetailCard} newestAsOf={null} />
        </CardDetailProvider>,
      );
      const plus = Array.from(document.querySelectorAll<HTMLElement>("[data-decklist-row] span[aria-hidden='true']")).find((el) => el.textContent === "+2")!;
      await act(async () => { fireEvent.click(plus); });
      expect(screen.getByTestId("fact-tooltip")).toBeInTheDocument();
      expect(fetchCard).not.toHaveBeenCalled();
      expect(screen.queryByRole("dialog")).toBeNull();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

// The All view draws a card to buy as a bare `$` (Hugh, 2026-10-16): the price is Shopping's, and the figure is one hover or
// tap away in the `$`'s tooltip. Shopping keeps its figure.
describe("DecklistRow, the All view's `$`", () => {
  const asOf = new Date("2026-09-20T00:00:00Z");
  const priced = { ...(card as DeckDetailCard), owned: false, price: { cents: 726, foilCents: null, etchedCents: null, asOf } } as DeckDetailCard;
  const drawn = () =>
    Array.from(document.querySelectorAll<HTMLElement>("[data-decklist-row] [aria-hidden='true']")).map((el) => el.textContent);

  it("draws `$` and no price on an All row, and still speaks the figure", () => {
    renderRow(<DecklistRow deckId="d1" card={priced} newestAsOf={asOf} />);
    expect(drawn()).toContain("$");
    expect(drawn().some((t) => t?.includes("7.26"))).toBe(false);
    expect(document.querySelector("[data-decklist-row] .sr-only")!.closest("[data-decklist-row]")!.textContent).toContain("7.26");
  });

  it("leaves a Shopping row's figure drawn", () => {
    renderRow(<DecklistRow deckId="d1" card={priced} inShopping shoppingFigure={24} newestAsOf={asOf} />);
    expect(screen.getAllByText((t) => t.includes("7.26")).length).toBeGreaterThan(0);
    expect(screen.queryByTestId("fact-tooltip")).toBeNull();
  });

  it("opens the price and `needs buying` on a tap with a coarse pointer, and the tap goes no further", async () => {
    vi.stubGlobal("matchMedia", (q: string) => ({
      matches: q.includes("pointer: coarse"), media: q, onchange: null, addListener: vi.fn(), removeListener: vi.fn(),
      addEventListener: vi.fn(), removeEventListener: vi.fn(), dispatchEvent: vi.fn(),
    }));
    try {
      const fetchCard = vi.fn().mockResolvedValue(null);
      render(
        <CardDetailProvider fetchCard={fetchCard}>
          <DecklistRow deckId="d1" card={priced} newestAsOf={asOf} />
        </CardDetailProvider>,
      );
      const glyph = Array.from(document.querySelectorAll<HTMLElement>("[data-decklist-row] [aria-hidden='true']")).find((el) => el.textContent === "$")!;
      expect(glyph.closest("[class*='pointer-coarse:after:h-[max(44px,100%)]']")).not.toBeNull();
      await act(async () => { fireEvent.click(glyph); });
      expect(screen.getByTestId("fact-tooltip")).toHaveTextContent(addPanelCopy.unowned.glyphTip("$7.26"));
      expect(fetchCard).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

// Inline triggers share one line with their neighbours (#1916, Copilot round 1): each one's coarse hit is 44px tall but reaches only
// 3px past its sides, so the `+N`, the availability marker and the `$` never cover one another. jsdom does no hit testing, so this
// pins the spelling; the geometry is that 3px is half the tightest gap between two of them (the name block's 6px).
describe("DecklistRow, inline touch hits", () => {
  it("draws the +N, the availability marker and the $ with a 44px-tall hit that stays inside half the gap", () => {
    vi.stubGlobal("matchMedia", (q: string) => ({
      matches: q.includes("pointer: coarse"), media: q, onchange: null, addListener: vi.fn(), removeListener: vi.fn(),
      addEventListener: vi.fn(), removeEventListener: vi.fn(), dispatchEvent: vi.fn(),
    }));
    try {
      const asOf = new Date("2026-09-20T00:00:00Z");
      renderRow(
        <DecklistRow
          deckId="d1"
          card={{
            ...(card as DeckDetailCard), owned: false, facts: ["gameChanger", "massLandDenial", "extraTurns", "tutor"],
            price: { cents: 726, foilCents: null, etchedCents: null, asOf },
            availability: { owned: 1, hard: 1, soft: 0, free: -1, claims: [{ id: "d1", name: "Atraxa", quantity: 1, mature: true, pending: false, commander: false, senior: true }] },
          } as DeckDetailCard}
          newestAsOf={asOf}
        />,
      );
      const hits = Array.from(document.querySelectorAll<HTMLElement>("[data-decklist-row] [class*='pointer-coarse:after:h-[max(44px,100%)]']"));
      const inline = hits.filter((el) => !el.matches("button"));
      expect(inline.length).toBeGreaterThanOrEqual(3);
      for (const el of inline) {
        expect(el.className).toContain("pointer-coarse:after:w-[calc(100%+6px)]");
        expect(el.className).not.toContain("pointer-coarse:after:w-[max(44px,100%)]");
      }
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

import { forgetJustOwned, noteJustOwned } from "../../lib/decks/just-owned";
import { foilMarkCopy } from "../../lib/copy/foil-mark";

// Add a card from anywhere, O9 (D5, S4): a row whose dot fills under it, after a collection save on the page, rings
// briefly in --success; a proxied row's dot never fills, so it never rings.
describe("DecklistRow — the owned ring", () => {
  const ui = (owned: boolean, proxied = false) => (
    <CardDetailProvider fetchCard={vi.fn().mockResolvedValue(null)}>
      <DecklistRow deckId="d1" card={{ ...card, owned, proxied }} newestAsOf={null} />
    </CardDetailProvider>
  );
  const rowEl = () => document.querySelector<HTMLElement>("[data-decklist-row]")!;

  it("rings when the card turns owned, not when it was owned all along", () => {
    const { rerender } = render(ui(false));
    expect(rowEl()).not.toHaveAttribute("data-owned-ring");
    rerender(ui(true));
    expect(rowEl()).toHaveAttribute("data-owned-ring");
    expect(rowEl().style.boxShadow).toContain("inset 0 0 0 1.5px var(--success)");
  });

  it("rings when the dock's note arrives for this deck's row, not another deck's (K7)", () => {
    render(ui(true));
    expect(rowEl()).not.toHaveAttribute("data-owned-ring");
    act(() => noteJustOwned("d2", "sol-ring"));
    expect(rowEl()).not.toHaveAttribute("data-owned-ring");
    act(() => noteJustOwned("d1", "sol-ring"));
    expect(rowEl()).toHaveAttribute("data-owned-ring");
    forgetJustOwned("d1", "sol-ring");
    forgetJustOwned("d2", "sol-ring");
  });

  it("does not ring when a proxy tag is cleared with no save (K1)", () => {
    const { rerender } = render(ui(true, true));
    rerender(ui(true, false));
    expect(rowEl()).not.toHaveAttribute("data-owned-ring");
  });

  it("does not ring a proxied row", () => {
    const { rerender } = render(ui(false, true));
    rerender(ui(true, true));
    expect(rowEl()).not.toHaveAttribute("data-owned-ring");
  });
});

describe("DecklistRow: not legal in Commander (banned mark handoff, C2)", () => {
  it("draws the ! after the name, spoken once in place; a legal card draws nothing", () => {
    renderRow(<DecklistRow deckId="d1" card={{ ...card, notLegal: true }} newestAsOf={null} />);
    const mark = screen.getByTestId("not-legal-mark");
    expect(mark.textContent).toContain(deckNoticesCopy.card.spoken);
    // Once: no control on the row says it as well.
    expect(screen.queryAllByRole("button", { name: new RegExp(deckNoticesCopy.card.spoken) })).toHaveLength(0);
    cleanup();
    renderRow(<DecklistRow deckId="d1" card={card} newestAsOf={null} />);
    expect(screen.queryByTestId("not-legal-mark")).toBeNull();
  });
});
