// decklist.test.tsx — Shopping-filter grouping (Task 11, #130)
// Tests for the role-grouped Shopping view: group headers, gap clauses, footer
// variants, empty-covered state, row heights, and the EDHREC figure meta line.

import { act, cleanup, fireEvent, render, screen, waitFor, within } from "../../test-utils/render-with-row-wiring";
import { afterEach, describe, expect, it, onTestFinished, vi } from "vitest";
import type { DeckDetailCard } from "../../lib/decks/grouping";
import type { DeckCommander } from "../../lib/decks/read";
import type { DeckStatsInput } from "../../lib/decks/stats";
import type { DeckNotesView } from "../../lib/decks/notes-types";
import type { SwapReceipt } from "../../lib/swaps/context";
import { useEffect } from "react";
import { recommendationsCopy } from "../../lib/copy/recommendations";
import { addPanelCopy } from "../../lib/copy/decks-builder";
import { ROLE_TARGETS } from "../../lib/recs/roles";
import { CardDetailProvider, cardDetailCopy, type Sibling } from "../cards/card-detail-provider";
import { cardCarouselCopy } from "../../lib/copy/card-carousel";
import { DeckSiblingsProvider, useCommanderSiblings } from "./deck-siblings";
// The modal is loaded on demand; loaded here, after the mocks, a press draws it in the same tick.
await (await import("../cards/card-detail-provider")).warmCardModal();
import { PendingChangeProvider } from "./pending-change";
import { DeckTokensProvider } from "./deck-tokens-context";
import type { DeckTokensRead } from "../../lib/tokens/read";
import { LabelRowsProvider } from "./label-rows-context";
import { deckVersioningCopy } from "../../lib/copy/deck-versioning";
import { cardTileCopy, viewToggleCopy } from "../../lib/copy/card-surfaces";
import { proxyCopy } from "../../lib/copy/proxies";
import { DECK_VIEW_KEY } from "./group-toggle";
import { deckStatsCopy } from "../../lib/copy/deck-stats";
import { recommendedMix } from "../../lib/decks/mix";
import { reveal } from "../../lib/ui/reveal";
import { deckNotesCopy } from "../../lib/copy/deck-notes";
import { DeckSwitchHarness } from "../../test-utils/deck-switch";
import { commanderShoppingRows, shoppingCopies } from "../../lib/decks/shopping";
import { manapoolAddDeckUrl } from "../../lib/manapool/links";

/** The asserted baseline, through the real function rather than restated — a hand-built
 *  literal drifts from the type the moment a field is added, which is how 120 of these broke. */
const TEST_MIX = recommendedMix(null, false);

// ── Server-action mocks ───────────────────────────────────────────────────────
vi.mock("../../app/decks/actions", () => ({
  createDeck: vi.fn(),
  getDeckSuggestions: vi.fn(async () => ({ suggestions: [], degraded: false })),
  addCardToDeck: vi.fn(),
  removeCardFromDeck: vi.fn(),
  keepAutoCard: vi.fn(),
  deleteDeck: vi.fn(),
  renameDeck: vi.fn(),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
// The jump is `reveal`'s; its eased scroll is `reveal`'s own test.
vi.mock("../../lib/ui/reveal", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../lib/ui/reveal")>()),
  reveal: vi.fn(),
}));

// ── Dynamic imports (after mocks are set up) ─────────────────────────────────
const { Decklist, LockModeLine, receiptHome } = await import("./decklist");
const { UNTAGGED_GROUP } = await import("../../lib/decks/grouping");
const { deckCardTagsCopy } = await import("../../lib/copy/deck-card-tags");
const { DecklistRow } = await import("./decklist-row");

const { SwapToolsProvider, useSwapTools } = await import("../../lib/swaps/context");

function SeedReceipts({ receipts }: { receipts: SwapReceipt[] }) {
  const addReceipt = useSwapTools()!.addReceipt;
  useEffect(() => receipts.forEach(addReceipt), [addReceipt, receipts]);
  return null;
}

// ── Shared card factories ─────────────────────────────────────────────────────
function makeCard(overrides: Partial<DeckDetailCard> & { oracleId: string; name: string }): DeckDetailCard {
  return {
    typeLine: "Artifact",
    cardTypeGroup: "Artifacts",
    role: "other",
    cmc: 2,
    owned: true,
    quantity: 1,
    auto: true,
    printedName: null,
    printedSetCode: null,
    printedCollectorNumber: null,
    ...overrides,
  };
}

const rampOwned = makeCard({ oracleId: "sol-ring", name: "Sol Ring", role: "ramp", owned: true, auto: true });
const rampUnowned = makeCard({ oracleId: "arcane-signet", name: "Arcane Signet", role: "ramp", owned: false, auto: true });
const drawOwned = makeCard({ oracleId: "rhystic-study", name: "Rhystic Study", role: "draw", owned: true, auto: true });
const drawUnowned = makeCard({ oracleId: "mystic-remora", name: "Mystic Remora", role: "draw", owned: false, auto: true });
const drawUnownedManual = makeCard({ oracleId: "necropotence", name: "Necropotence", role: "draw", owned: false, auto: false });
const basicLand = makeCard({
  oracleId: "forest",
  name: "Forest",
  role: "land",
  typeLine: "Basic Land — Forest",
  cardTypeGroup: "Lands",
  owned: false,
  auto: true,
});

// The Tokens group's press handlers are server actions; nothing here presses them.
vi.mock("../../app/decks/token-actions", () => ({ setTokenHeld: vi.fn(), setTokenJoined: vi.fn() }));

// A Decklist with the Shopping filter active requires the optimistic-deck
// providers. Thread through the minimal BuilderShell context.
const { AddOptimisticCardProvider } = await import("./optimistic-deck");

function renderDecklist(
  cards: DeckDetailCard[],
  opts: {
    shoppingFigures?: Record<string, number> | null;
    filled?: boolean;
    fetchCard?: (oracleId: string) => Promise<unknown>;
    /** Every card drawn as a receipt — H29 lets several stand at once. */
    spentSlots?: DeckDetailCard[];
    filter?: "all" | "shopping";
    grouping?: "type" | "role";
    newestAsOf?: Date | null;
    /** What dates the price strip; without it no strip draws. */
    provenance?: { behind: boolean; when: string } | null;
    onAnnounce?: (message: string) => void;
    pendingChanges?: ReadonlyMap<string, { from: number; to: number }>;
    /** Swap receipts seeded into a `SwapToolsProvider` around the list. */
    receipts?: SwapReceipt[];
    lockMode?: boolean;
    statsData?: DeckStatsInput | null;
    notesData?: DeckNotesView | null;
    statsFocus?: { card: "curve" | "jobs"; n: number } | null;
    onStatsFocused?: () => void;
    games?: { result: "win" | "loss" | "draw"; playedAt: Date; versionNumber: number | null }[];
    versions?: { number: number; committedAt: Date }[];
    onLogGame?: () => void;
    commander?: DeckCommander;
    partner?: DeckCommander | null;
    /** Label rows provided around the list, as the deck page does with the switch on. */
    labelRows?: Record<string, readonly ("ramp" | "draw" | "removal" | "wipes")[]>;
    /** The deck's tokens, provided around the list as the deck page does. */
    tokens?: DeckTokensRead;
    /** Reads what the list publishes for the header's commander carousel, as the deck page does. */
    onSiblings?: (list: readonly Sibling[] | undefined) => void;
  } = {},
) {
  const deckEdits = {
    add: vi.fn(),
    remove: vi.fn(),
    markSpent: vi.fn(),
    announceUndo: vi.fn(),
    reportRemoveFailure: vi.fn(),
    deleteRow: vi.fn(),
    keep: vi.fn(),
  };

  // `Decklist` takes `pendingChanges` as a PROP, but the tiles below it read the
  // same map out of context — which `BuilderShell` provides in the app and this
  // helper did not. Without it every tile saw a null context, so a card-view
  // assertion could pass with the tile's edge and figure missing entirely.
  const filterChange = vi.fn();
  const withDraft = (node: React.ReactNode) =>
    opts.pendingChanges
      ? <PendingChangeProvider value={{ moves: new Map(opts.pendingChanges) }}>{node}</PendingChangeProvider>
      : node;
  const withSwaps = (node: React.ReactNode) =>
    opts.receipts
      ? (
        <SwapToolsProvider deckId="deck-1" deckName="Deck" storedLimitCents={null}>
          <SeedReceipts receipts={opts.receipts} />
          {node}
        </SwapToolsProvider>
      )
      : node;

  const withSiblings = (node: React.ReactNode) =>
    opts.onSiblings ? (
      <DeckSiblingsProvider>
        <SiblingsReader seen={opts.onSiblings} />
        {node}
      </DeckSiblingsProvider>
    ) : node;

  const withTokens = (node: React.ReactNode) =>
    opts.tokens ? <DeckTokensProvider deckId="deck-1" read={opts.tokens}>{node}</DeckTokensProvider> : node;

  render(
    <CardDetailProvider
      fetchCard={(opts.fetchCard ?? vi.fn().mockResolvedValue(null)) as never}
    >
      <AddOptimisticCardProvider value={deckEdits}><LabelRowsProvider value={opts.labelRows ?? null}>{withSiblings(withTokens(withSwaps(withDraft(
        <DeckSwitchHarness
          filter={opts.filter ?? "shopping"}
          onFilterChange={filterChange}
          allCount={cards.reduce((s, c) => s + c.quantity, 0)}
          shoppingCount={shoppingCopies([...(opts.commander ? commanderShoppingRows(opts.commander, opts.partner ?? null, cards) : []), ...cards])}
          notesCount={opts.notesData?.open.length ?? 0}
        >
        <Decklist mix={TEST_MIX}
          deckId="deck-1"
          cards={cards}
          unresolvedRows={[]}
          commanderOracleId={opts.commander?.oracleId ?? "commander-1"}
          commander={opts.commander}
          partner={opts.partner}
          deckOracleIds={cards.map((c) => c.oracleId)}
          built={cards.reduce((s, c) => s + c.quantity, 0)}
          bodySize={99}
          filled={opts.filled ?? false}
          spentSlots={opts.spentSlots ?? []}
          filter={opts.filter ?? "shopping"}
          grouping={opts.grouping ?? "role"}
          onFilterChange={filterChange}
          onGroupingChange={vi.fn()}
          pendingChanges={opts.pendingChanges}
          shoppingFigures={opts.shoppingFigures === undefined ? {} : opts.shoppingFigures}
          newestAsOf={opts.newestAsOf ?? null}
          provenance={opts.provenance}
          onAnnounce={opts.onAnnounce}
          lockMode={opts.lockMode}
          statsData={opts.statsData}
          notesData={opts.notesData}
          statsFocus={opts.statsFocus}
          onStatsFocused={opts.onStatsFocused}
          games={opts.games}
          versions={opts.versions}
          onLogGame={opts.onLogGame}
        />
        </DeckSwitchHarness>
      ))))}</LabelRowsProvider></AddOptimisticCardProvider>
    </CardDetailProvider>,
  );
}

function SiblingsReader({ seen }: { seen: (list: readonly Sibling[] | undefined) => void }) {
  seen(useCommanderSiblings([{ oracleId: "commander-1", imageUri: null }]));
  return null;
}

// ── Test suites ───────────────────────────────────────────────────────────────

// The other direction: card details opened on a row page back through the commanders, which the
// decklist draws no row for. The first card of the 99 used to be position 1 with Prev dead.
describe("card details on the first card of the 99 page back to the commanders", () => {
  const commanderOf = (oracleId: string, name: string): DeckCommander => ({
    oracleId, name, colorIdentity: ["G"], manaCost: null, typeLine: "Legendary Creature",
    oracleText: null, imageUri: null, artCropUri: null, owned: true, availability: null,
  });
  const browse = (oracleId: string, name: string) => ({
    oracleId, name, typeLine: "Legendary Creature", manaCost: null, oracleText: null,
    keywords: [], rarity: "rare" as const, colorIdentity: [], imageUri: null,
    quantity: 0, printings: [], setCodes: [], primarySetCode: "abc", preferredPrinting: null,
  });
  const names: Record<string, string> = { a: "Cmdr A", b: "Cmdr B", "ramp-1": "Arcane Signet", "draw-1": "Mystic Remora" };
  const fetchCard = async (id: string) => browse(id, names[id] ?? id);
  const openFirstCard = async () => {
    await act(async () => {
      fireEvent.click(screen.getAllByRole("button", { name: /^View details for / })[0]);
    });
  };
  const pressPrev = async () => {
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: cardCarouselCopy.prevAria }));
    });
  };

  it("reaches the commander from the first card", async () => {
    renderDecklist([rampOwned, drawOwned], { filter: "all", commander: commanderOf("a", "Cmdr A"), fetchCard });
    await openFirstCard();
    expect(await screen.findAllByText(cardCarouselCopy.position(2, 3))).not.toHaveLength(0);
    expect(screen.getByRole("button", { name: cardCarouselCopy.prevAria })).toHaveAttribute("aria-disabled", "false");
    await pressPrev();
    expect(await screen.findAllByText(cardCarouselCopy.position(1, 3))).not.toHaveLength(0);
  });

  it("reaches both commanders of a partner pair, in the order the header draws them", async () => {
    renderDecklist([rampOwned, drawOwned], {
      filter: "all", commander: commanderOf("a", "Cmdr A"), partner: commanderOf("b", "Cmdr B"), fetchCard,
    });
    await openFirstCard();
    expect(await screen.findAllByText(cardCarouselCopy.position(3, 4))).not.toHaveLength(0);
    await pressPrev();
    expect(await screen.findAllByText(cardCarouselCopy.position(2, 4))).not.toHaveLength(0);
    await pressPrev();
    expect(await screen.findAllByText(cardCarouselCopy.position(1, 4))).not.toHaveLength(0);
  });

  it("still pages the 99 alone where the deck has no commander prop", async () => {
    renderDecklist([rampOwned, drawOwned], { filter: "all", fetchCard });
    await openFirstCard();
    expect(await screen.findAllByText(cardCarouselCopy.position(1, 2))).not.toHaveLength(0);
  });
});

// The header's commander carousel pages into the list the decklist DRAWS. Shopping draws its own
// list (only what is to buy, in its own sections), so it publishes that one, not the deck's whole.
describe("the list the commander's carousel pages into", () => {
  const idsOf = (list: readonly Sibling[] | undefined) => (list ?? []).map((s) => (typeof s === "string" ? s : s.oracleId));

  it("is every listed card in All", () => {
    let last: readonly Sibling[] | undefined;
    renderDecklist([rampOwned, rampUnowned, drawOwned], { filter: "all", onSiblings: (l) => (last = l) });
    expect(idsOf(last)[0]).toBe("commander-1");
    expect(new Set(idsOf(last).slice(1))).toEqual(new Set([rampOwned.oracleId, rampUnowned.oracleId, drawOwned.oracleId]));
  });

  // Compared with the rows Shopping draws, in their order. Shopping joins land and other into one
  // section where the role grouping draws them apart, so with these two the order differs from
  // All's: All draws `Zzz Tower` (land) before `Aaa Stone` (other), and Shopping the reverse.
  // Publishing All's list here fails this test.
  it("is Shopping's own list, in the order its rows draw", () => {
    let last: readonly Sibling[] | undefined;
    const otherUnowned = makeCard({ oracleId: "mind-stone", name: "Aaa Stone", role: "other", cardTypeGroup: "Artifacts", owned: false, auto: true });
    const landUnowned = makeCard({ oracleId: "command-tower", name: "Zzz Tower", role: "land", typeLine: "Land", cardTypeGroup: "Lands", owned: false, auto: true });
    renderDecklist([rampOwned, landUnowned, rampUnowned, otherUnowned, drawUnowned], {
      filter: "shopping",
      onSiblings: (l) => (last = l),
    });
    const drawn = Array.from(document.querySelectorAll("[data-decklist-row]"))
      .map((row) => [landUnowned, rampUnowned, otherUnowned, drawUnowned].find((c) => row.textContent?.includes(c.name))?.oracleId)
      .filter(Boolean);
    expect(drawn).toHaveLength(4);
    expect(idsOf(last)).toEqual(["commander-1", ...drawn]);
  });
});

describe("Shopping's intro claims provenance only where it has it", () => {
  it("says we reached past the collection when every row is the fill's", () => {
    renderDecklist([rampUnowned, drawUnowned]);
    expect(
      screen.getByText(recommendationsCopy.shopping.intro("2")),
    ).toBeInTheDocument();
  });

  it("states the size and nothing more once a row is the player's own", () => {
    renderDecklist([rampUnowned, drawUnownedManual]);
    expect(
      screen.getByText(recommendationsCopy.shopping.introUnfilled("2")),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(recommendationsCopy.shopping.intro("2")),
    ).not.toBeInTheDocument();
  });
});

describe("Shopping groups by role and heads each group with the gap it closes", () => {
  it("renders the role label as a group header for unowned cards", () => {
    renderDecklist([rampOwned, rampUnowned, drawOwned, drawUnowned]);

    // Only the unowned cards appear in Shopping — each role that has unowned cards
    // should have a group header with the role name.
    expect(screen.getByText("Ramp")).toBeInTheDocument();
    expect(screen.getByText("Draw")).toBeInTheDocument();
    // Owned-only roles must NOT appear
    expect(screen.queryByText("Removal")).not.toBeInTheDocument();
  });

  it("counts only the copies whose label names the role when a label read is provided", () => {
    const talisman = makeCard({ oracleId: "talisman", name: "Talisman", role: "ramp", owned: false, auto: true });
    const classifier = (() => { renderDecklist([rampOwned, rampUnowned, talisman]); return document.body.textContent ?? ""; })();
    cleanup();
    // The classifier calls both unowned cards ramp; the label names only Arcane Signet as ramp.
    renderDecklist([rampOwned, rampUnowned, talisman], {
      labelRows: { "sol-ring": ["ramp"], "arcane-signet": ["ramp"], talisman: ["draw"] },
    });
    const byLabel = document.body.textContent ?? "";
    expect(classifier).toMatch(/2 · closes (\d+)→(\d+)/);
    expect(byLabel).toMatch(/1 · closes (\d+)→(\d+)/);
    expect(byLabel).not.toMatch(/2 · closes/);
  });

  it("counts an unlabeled copy toward its classifier role when a label read is provided", () => {
    const talisman = makeCard({ oracleId: "talisman", name: "Talisman", role: "ramp", owned: false, auto: true });
    // Arcane Signet has no entry (unlabeled): the classifier's ramp counts. Talisman is labeled draw: not ramp.
    renderDecklist([rampOwned, rampUnowned, talisman], {
      labelRows: { "sol-ring": ["ramp"], talisman: ["draw"] },
    });
    expect(document.body.textContent ?? "").toMatch(/1 · closes (\d+)→(\d+)/);
  });

  it("does not render owned cards in the Shopping filter", () => {
    renderDecklist([rampOwned, rampUnowned]);
    expect(screen.queryByText("Sol Ring")).not.toBeInTheDocument();
    expect(screen.getByText("Arcane Signet")).toBeInTheDocument();
  });
});

describe("the Shopping list reads dearest first", () => {
  // The order the reader decides on. Asserted through the RENDERED rows rather
  // than through the comparator — `price.test.ts` proves the ranking, and what
  // this has to prove is that the list is actually built through it.
  const NEWEST = new Date("2026-09-01T09:00:00.000Z");
  const OLDER = new Date("2026-08-25T09:00:00.000Z");
  const priced = (cents: number | null, asOf = NEWEST) => ({
    cents, foilCents: null, etchedCents: null, asOf,
  });

  const buyable = (oracleId: string, name: string, price: unknown, over: object = {}) =>
    makeCard({ oracleId, name, owned: false, auto: false, price, ...over } as never);

  // One role, so the order under test is the order inside a group rather than
  // the order of the groups themselves.
  const rampRows = [
    buyable("signet", "Arcane Signet", priced(85), { role: "ramp" }),
    buyable("crypt", "Mana Crypt", priced(18999), { role: "ramp" }),
    buyable("sol", "Sol Ring", priced(3410), { role: "ramp" }),
  ];

  // Document order, read off the DOM rather than off the array handed in: the
  // rows are what the list drew, so the assertion has to come from the page.
  const renderedOrder = (wanted: string[]) => {
    const text = [...document.querySelectorAll("*")].map((el) => el.textContent?.trim());
    return wanted
      .map((name) => ({ name, at: text.findIndex((t) => t === name) }))
      .sort((a, b) => a.at - b.at)
      .map((r) => r.name);
  };

  it("orders a role group by price, dearest first", () => {
    renderDecklist(rampRows, { newestAsOf: NEWEST });

    expect(renderedOrder(["Arcane Signet", "Mana Crypt", "Sol Ring"]))
      .toEqual(["Mana Crypt", "Sol Ring", "Arcane Signet"]);
  });

  it("orders a type group the same way", () => {
    renderDecklist(rampRows, { grouping: "type", newestAsOf: NEWEST });

    expect(renderedOrder(["Arcane Signet", "Mana Crypt", "Sol Ring"]))
      .toEqual(["Mana Crypt", "Sol Ring", "Arcane Signet"]);
  });

  // The rows the feed has nothing for. A sold-out row keeps a stale figure and
  // a never-stocked row has none at all; neither is cheap, and both sort last.
  // The spent slot draws the undo receipt rather than a row, and the receipt has
  // no buy tag on it — but H29's "no row shifts" ranks it at its OWN price, not
  // as the figure-less row it draws: removing the dearest card must not move
  // every row below it, which ranking the receipt last would do.
  it("ranks a spent slot at its own price, so no row below it shifts", () => {
    const spent = buyable("crypt", "Mana Crypt", priced(18999), { role: "ramp" });
    renderDecklist([
      buyable("signet", "Arcane Signet", priced(85), { role: "ramp" }),
      buyable("sol", "Sol Ring", priced(3410), { role: "ramp" }),
    ], { spentSlots: [spent], newestAsOf: NEWEST });

    // Dearest first — the receipt leads, exactly where Mana Crypt's own row
    // would have sorted, and the two live rows keep the order they had before
    // it was removed.
    const seen = [...document.querySelectorAll("*")]
      .filter((el) => el.children.length === 0)
      .map((el) => el.textContent?.trim() ?? "");
    const at = (needle: string) => seen.findIndex((t) => t.includes(needle));
    expect(at("Mana Crypt")).toBeLessThan(at("Sol Ring"));
    expect(at("Sol Ring")).toBeLessThan(at("Arcane Signet"));
  });

  it("puts the rows with no live figure at the end of their group", () => {
    renderDecklist([
      buyable("soldout", "Zuran Orb", priced(9999, OLDER), { role: "ramp" }),
      buyable("nostock", "Lotus Petal", null, { role: "ramp" }),
      buyable("signet", "Arcane Signet", priced(85), { role: "ramp" }),
    ], { newestAsOf: NEWEST });

    expect(renderedOrder(["Zuran Orb", "Lotus Petal", "Arcane Signet"]))
      .toEqual(["Arcane Signet", "Lotus Petal", "Zuran Orb"]);
  });
});

describe("the grouping toggle reaches Shopping", () => {
  // The toggle's own pills sit above this list in both filters, so a Shopping
  // list that answered only to `role` left the reader pressing a control that
  // did nothing.
  const spokenFor = makeCard({
    oracleId: "cultivate",
    name: "Cultivate",
    role: "ramp",
    typeLine: "Sorcery",
    cardTypeGroup: "Sorceries",
    owned: true,
    // `over` from this deck's own vantage: a negative `free` is what makes an
    // owned card a shopping row (isSpokenFor).
    availability: { owned: 1, free: -1, hard: 1, soft: 0, claims: [] },
  });

  it("groups by card type when the reader asks for By type", () => {
    renderDecklist([rampOwned, rampUnowned, drawUnowned, spokenFor], { grouping: "type" });

    // The type groups these rows fall into, and no role heading.
    expect(screen.getByText("Artifacts")).toBeInTheDocument();
    expect(screen.getByText("Sorceries")).toBeInTheDocument();
    expect(screen.queryByText("Ramp")).not.toBeInTheDocument();
    expect(screen.queryByText("Draw")).not.toBeInTheDocument();
  });

  it("still lists the same cards, contested rows included, under By type", () => {
    renderDecklist([rampOwned, rampUnowned, drawUnowned, spokenFor], { grouping: "type" });

    expect(screen.getByText("Arcane Signet")).toBeInTheDocument();
    expect(screen.getByText("Mystic Remora")).toBeInTheDocument();
    // Spoken for: owned, and on the list because its copies are claimed.
    expect(screen.getByText("Cultivate")).toBeInTheDocument();
    // An owned, unclaimed card is not a shopping row under either grouping.
    expect(screen.queryByText("Sol Ring")).not.toBeInTheDocument();
  });

  // The clause is role arithmetic — "closes 1→2" is a statement about a role's
  // target — so a type section carries none rather than one it cannot honour.
  it("draws no gap clause on a type section", () => {
    renderDecklist([rampOwned, rampUnowned], { grouping: "type" });

    expect(
      screen.queryByText(recommendationsCopy.shopping.groupGap("1", "1", "2")),
    ).not.toBeInTheDocument();
  });

  it("keeps the role list, Other and the pinned spoken-for group under By role", () => {
    renderDecklist([rampOwned, rampUnowned, spokenFor], { grouping: "role" });

    expect(screen.getByText("Ramp")).toBeInTheDocument();
    expect(
      screen.getByText(recommendationsCopy.shopping.spokenForGroupLabel),
    ).toBeInTheDocument();
    expect(screen.queryByText("Artifacts")).not.toBeInTheDocument();
  });
});

describe("the gap clause reads '{n} · closes {from}→{to}' against the deck's real counts", () => {
  it("counts only the owned cards as the 'from', not the ones being bought", () => {
    // owned ramp = 1 (Sol Ring), unowned ramp = 1 (Arcane Signet)
    // from = 1 — where the deck stands before the purchase
    // n = 1, so buying the group lands the deck on 2: "1 · closes 1→2"
    renderDecklist([rampOwned, rampUnowned]);

    expect(
      screen.getByText(recommendationsCopy.shopping.groupGap("1", "1", "2")),
    ).toBeInTheDocument();
    // The unowned card must not be credited to the deck's standing count.
    expect(
      screen.queryByText(recommendationsCopy.shopping.groupGap("1", "2", "3")),
    ).not.toBeInTheDocument();
  });

  // The clause promises where buying the group lands the deck, so it reads the
  // group. Against the role baseline it would draw arithmetic the list cannot
  // honour the moment the player adds unowned cards of their own — and past a
  // role they have already covered, a range that runs backwards.
  it("never promises the baseline when the group overshoots it", () => {
    const extras = Array.from({ length: ROLE_TARGETS.ramp + 2 }, (_, i) =>
      makeCard({ oracleId: `extra-${i}`, name: `Extra ${i}`, role: "ramp", owned: false, auto: false }),
    );
    renderDecklist([rampOwned, ...extras]);

    const n = ROLE_TARGETS.ramp + 2;
    expect(
      screen.getByText(recommendationsCopy.shopping.groupGap(String(n), "1", String(n + 1))),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(
        recommendationsCopy.shopping.groupGap(String(n), "1", String(ROLE_TARGETS.ramp)),
      ),
    ).not.toBeInTheDocument();
  });
});

// The modal's Prev/Next pages an ordered id list the Decklist hands it. Shopping
// renders role-grouped, so a list built from the deck's own order would walk a
// sequence the player is not looking at.
describe("the detail modal pages Shopping in the order the list draws", () => {
  const browseCard = (oracleId: string, name: string) => ({
    oracleId, name, typeLine: "Artifact", manaCost: "{2}", oracleText: null,
    keywords: [], rarity: "rare" as const, colorIdentity: [], imageUri: null,
    quantity: 0, printings: [], setCodes: [], primarySetCode: "abc",
    preferredPrinting: null,
  });

  it("puts a draw card after a ramp card even where the deck holds it first", async () => {
    // Deck order is draw then ramp; Shopping draws ramp first.
    renderDecklist([drawUnowned, rampUnowned], {
      fetchCard: async (id: string) =>
        browseCard(id, id === "mystic-remora" ? "Mystic Remora" : "Arcane Signet"),
    });

    await act(async () => {
      fireEvent.click(
        screen.getByRole("button", { name: cardDetailCopy.triggerAria("Mystic Remora") }),
      );
    });

    await waitFor(() => {
      expect(screen.getAllByText("2 of 2")).not.toHaveLength(0);
    });
  });
});

describe("a basic land never appears in Shopping", () => {
  it("excludes cards with Basic in the typeLine from Shopping", () => {
    renderDecklist([basicLand, rampUnowned]);
    // Forest is a basic land — must not appear in Shopping even if unowned
    expect(screen.queryByText("Forest")).not.toBeInTheDocument();
    // The ramp card still shows
    expect(screen.getByText("Arcane Signet")).toBeInTheDocument();
  });

  it("excludes a basic land the classifier put in a shopping role", () => {
    // The `land` role is already outside SHOPPING_ROLE_ORDER, so the case above
    // would still pass with the typeLine guard deleted. This one reaches
    // Shopping on its role and can only be stopped by the guard itself.
    const basicInRampRole = makeCard({
      oracleId: "forest-ramp",
      name: "Forest",
      role: "ramp",
      typeLine: "Basic Land — Forest",
      cardTypeGroup: "Lands",
      owned: false,
    });
    renderDecklist([basicInRampRole, rampUnowned]);
    expect(screen.queryByText("Forest")).not.toBeInTheDocument();
    expect(screen.getByText("Arcane Signet")).toBeInTheDocument();
  });
});

describe("the Shopping footer counts the trip and not where the cards came from", () => {
  it("reads the same whether every to-buy card is auto or not", () => {
    // Every to-buy card auto: the branch that used to append "all N auto".
    renderDecklist([rampOwned, rampUnowned]);
    expect(screen.getByText(recommendationsCopy.shopping.footer("1"))).toBeInTheDocument();
    expect(screen.queryByText(/ auto$/)).not.toBeInTheDocument();
    cleanup();
    // Some auto and some not: the branch that used to append "N auto".
    renderDecklist([drawOwned, drawUnowned, drawUnownedManual]);
    expect(screen.getByText(recommendationsCopy.shopping.footer("2"))).toBeInTheDocument();
    expect(screen.queryByText(/ auto$/)).not.toBeInTheDocument();
  });

  // The mixed trip: an unowned auto card beside a second copy. The split footer is three clauses,
  // and the old one carried a fourth naming how many were auto.
  it("reads the split footer with no auto clause when the list mixes both kinds of purchase", () => {
    renderDecklist([rampUnowned, rampSpokenFor]);
    expect(screen.getByText(recommendationsCopy.shopping.footerSplit("2", "1", "1"))).toBeInTheDocument();
    expect(screen.queryByText(/auto/)).not.toBeInTheDocument();
  });
});

describe("Shopping draws no auto tag", () => {
  it("leaves the tag off an auto row there, and keeps it on the same row in the deck", () => {
    renderDecklist([rampOwned, rampUnowned]);
    // rampUnowned has auto=true.
    expect(screen.queryByText(recommendationsCopy.auto.tag)).not.toBeInTheDocument();
  });

  it("keeps the tag on the same row in the deck's own list", () => {
    renderDecklist([rampOwned, rampUnowned], { filter: "all" });
    expect(screen.getAllByText(recommendationsCopy.auto.tag).length).toBeGreaterThan(0);
  });
});

describe("the empty-covered state renders when there is nothing to buy", () => {
  it("renders emptyCoveredHeading and emptyCoveredBody when all cards are owned and deck was filled", () => {
    // The compliment is gated on filled=true: a deck the player built by hand
    // that owns everything must not be congratulated on a fill that never ran.
    renderDecklist([rampOwned, drawOwned], { filled: true });
    expect(
      screen.getByText(recommendationsCopy.shopping.emptyCoveredHeading),
    ).toBeInTheDocument();
  });

  it("renders the empty covered body with the open slot count when filled", () => {
    renderDecklist([rampOwned, drawOwned], { filled: true });
    // open = 99 - built(2) = 97
    expect(
      screen.getByText(recommendationsCopy.shopping.emptyCoveredBody("97")),
    ).toBeInTheDocument();
  });

  it("renders emptyUncovered (not the compliment) when the deck was never filled", () => {
    // filled defaults to false in renderDecklist
    renderDecklist([rampOwned, drawOwned]);
    expect(
      screen.getByText(recommendationsCopy.shopping.emptyUncovered),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(recommendationsCopy.shopping.emptyCoveredHeading),
    ).not.toBeInTheDocument();
  });
});

describe("a Shopping row is one 34px line and prints no EDHREC figure (foil addendum R4)", () => {
  it("draws no EDHREC figure when shoppingFigure is provided", () => {
    render(
      <CardDetailProvider fetchCard={vi.fn().mockResolvedValue(null)}>
        <AddOptimisticCardProvider value={{
          add: vi.fn(), remove: vi.fn(), markSpent: vi.fn(),
          announceUndo: vi.fn(), reportRemoveFailure: vi.fn(),
          deleteRow: vi.fn(), keep: vi.fn(),
        }}>
          <DecklistRow deckId="d1" card={rampUnowned} shoppingFigure={42}  newestAsOf={null}/>
        </AddOptimisticCardProvider>
      </CardDetailProvider>,
    );

    expect(screen.queryByText(recommendationsCopy.shopping.rowFigure("42"))).not.toBeInTheDocument();
    expect(screen.queryByText(recommendationsCopy.shopping.rowFigureDesktop("42"))).not.toBeInTheDocument();
  });

  it("a Shopping row is one 34px line when shoppingFigure is provided", () => {
    const { container } = render(
      <CardDetailProvider fetchCard={vi.fn().mockResolvedValue(null)}>
        <AddOptimisticCardProvider value={{
          add: vi.fn(), remove: vi.fn(), markSpent: vi.fn(),
          announceUndo: vi.fn(), reportRemoveFailure: vi.fn(),
          deleteRow: vi.fn(), keep: vi.fn(),
        }}>
          <DecklistRow deckId="d1" card={rampUnowned} shoppingFigure={42}  newestAsOf={null}/>
        </AddOptimisticCardProvider>
      </CardDetailProvider>,
    );

    const rowShell = container.querySelector(".min-h-\\[34px\\]");
    expect(rowShell).toBeInTheDocument();
  });

  // Addendum C5 puts the count inline after the name. A Shopping row's figure
  // sits on its own line on phone, so a count rendered after the whole name
  // block would land beside the figure instead of beside the name.
  it("keeps a multi-copy count beside the name, not the figure", () => {
    render(
      <CardDetailProvider fetchCard={vi.fn().mockResolvedValue(null)}>
        <AddOptimisticCardProvider value={{
          add: vi.fn(), remove: vi.fn(), markSpent: vi.fn(),
          announceUndo: vi.fn(), reportRemoveFailure: vi.fn(),
          deleteRow: vi.fn(), keep: vi.fn(),
        }}>
          <DecklistRow deckId="d1" card={{ ...rampUnowned, quantity: 4 }} shoppingFigure={42}  newestAsOf={null}/>
        </AddOptimisticCardProvider>
      </CardDetailProvider>,
    );

    const count = screen.getByText("×4");
    const name = screen.getByRole("button", { name: cardDetailCopy.triggerAria(rampUnowned.name) });
    expect(count.parentElement).toBe(name.parentElement);
    expect(count).toHaveAttribute("aria-hidden");
  });
});

describe("an All row is one 34px line and prints no figure", () => {
  it("has min-h-[34px] and no EDHREC figure when no shoppingFigure is passed", () => {
    const { container } = render(
      <CardDetailProvider fetchCard={vi.fn().mockResolvedValue(null)}>
        <AddOptimisticCardProvider value={{
          add: vi.fn(), remove: vi.fn(), markSpent: vi.fn(),
          announceUndo: vi.fn(), reportRemoveFailure: vi.fn(),
          deleteRow: vi.fn(), keep: vi.fn(),
        }}>
          <DecklistRow deckId="d1" card={rampUnowned}  newestAsOf={null}/>
        </AddOptimisticCardProvider>
      </CardDetailProvider>,
    );

    const rowShell = container.querySelector(".min-h-\\[34px\\]");
    expect(rowShell).toBeInTheDocument();

    // No figure text rendered
    expect(screen.queryByText(/edhrec/i)).not.toBeInTheDocument();
  });
});

describe("Shopping rows draw no EDHREC figure at any width (foil addendum R4)", () => {
  it("draws neither the phone sentence nor the desktop dash when there is no figure in the map", () => {
    renderDecklist([rampOwned, rampUnowned], { shoppingFigures: {} });

    expect(screen.queryByText(recommendationsCopy.shopping.rowNoFigure)).not.toBeInTheDocument();
    expect(screen.queryByText(recommendationsCopy.shopping.rowNoFigureDesktop)).not.toBeInTheDocument();
  });

  it("prints no figure line when EDHREC was unreachable either", () => {
    renderDecklist([rampOwned, rampUnowned], { shoppingFigures: null });

    expect(screen.queryByText(/edhrec/i)).not.toBeInTheDocument();
  });

  it("prints no figure when one is known", () => {
    renderDecklist([rampOwned, rampUnowned], {
      shoppingFigures: { "arcane-signet": 67 },
    });

    expect(screen.queryByText(recommendationsCopy.shopping.rowFigure("67"))).not.toBeInTheDocument();
    expect(screen.queryByText(recommendationsCopy.shopping.rowFigureDesktop("67"))).not.toBeInTheDocument();
  });
});

// ── Amendment 5 (#281) — a card you own but cannot spare ─────────────────────
// The whole amendment rests on one claim: a deck with no contested card renders
// exactly what it renders today. Everything else is additive.

/** Owned, and every copy already sleeved into a committed deck elsewhere.
 *  `free < 0` is what `availabilityState(..., { selfExcluded: true })` reads as
 *  `over`; it is NOT recomputable from `owned - hard` on a deck's own list. */
function spokenForCard(overrides: Partial<DeckDetailCard> & { oracleId: string; name: string }) {
  return makeCard({
    owned: true,
    availability: { owned: 1, hard: 2, soft: 0, free: -1, claims: [{ id: "d2", name: "Atraxa", quantity: 1, mature: true, pending: false, commander: false, senior: true }] },
    ...overrides,
  });
}

/** Owned with a spare copy — free > 0 reads `free`, so this stays off Shopping. */
const rampOwnedSpare = makeCard({
  oracleId: "mana-crypt",
  name: "Mana Crypt",
  role: "ramp",
  owned: true,
  availability: { owned: 3, hard: 1, soft: 0, free: 2, claims: [] },
});

const rampSpokenFor = spokenForCard({ oracleId: "smothering-tithe", name: "Smothering Tithe", role: "ramp" });
const drawSpokenFor = spokenForCard({ oracleId: "esper-sentinel", name: "Esper Sentinel", role: "draw" });

describe("Shopping's predicate: unowned, or owned and over-committed", () => {
  it("lists an owned card whose every copy is spoken for elsewhere", () => {
    renderDecklist([rampOwned, rampSpokenFor]);

    expect(screen.getByText("Smothering Tithe")).toBeInTheDocument();
    // An owned card with no availability read is untouched by the amendment.
    expect(screen.queryByText("Sol Ring")).not.toBeInTheDocument();
  });

  it("leaves an owned card with a spare copy off the list", () => {
    renderDecklist([rampOwnedSpare, rampUnowned]);

    expect(screen.queryByText("Mana Crypt")).not.toBeInTheDocument();
    expect(screen.getByText("Arcane Signet")).toBeInTheDocument();
  });

  it("never lists a basic land, contested or not", () => {
    const contestedBasic = makeCard({
      ...basicLand,
      owned: true,
      availability: { owned: 1, hard: 2, soft: 0, free: -1, claims: [] },
    });
    renderDecklist([contestedBasic, rampUnowned]);

    expect(screen.queryByText("Forest")).not.toBeInTheDocument();
  });

  // `availabilityState`'s first guard is `owned <= 0 -> free`, so an unowned
  // card can never read `over`. The two halves of the list are disjoint by
  // construction, and a card is counted once.
  it("counts a card in exactly one half of the split", () => {
    renderDecklist([rampUnowned, rampSpokenFor, drawSpokenFor]);

    expect(
      screen.getByText(recommendationsCopy.shopping.introSplit("3", "1", "2")),
    ).toBeInTheDocument();
  });

  it("pins the spoken-for group after the role groups, with no gap arithmetic", () => {
    renderDecklist([rampUnowned, rampSpokenFor]);

    expect(
      screen.getByText(recommendationsCopy.shopping.spokenForGroupLabel),
    ).toBeInTheDocument();
    expect(
      screen.getByText(recommendationsCopy.shopping.spokenForInClause("1", "Atraxa")),
    ).toBeInTheDocument();
  });

  it("counts only the missing copies of a stack the player owns some of, in the head and the buy link", () => {
    // The strip that holds the link draws only with a date for its prices.
    const asOf = new Date("2026-09-01T09:00:00Z");
    const nazgul = makeCard({
      oracleId: "nazgul", name: "Nazgûl", role: "other", quantity: 9, owned: true,
      price: { cents: 100, foilCents: null, etchedCents: null, asOf },
      availability: { owned: 5, hard: 0, soft: 0, free: -4, claims: [] },
    });
    renderDecklist([nazgul], { newestAsOf: asOf, provenance: { behind: false, when: "Tuesday" } });

    expect(screen.getByText(recommendationsCopy.shopping.spokenForGroupClause("4"))).toBeInTheDocument();
    const hrefs = [...document.querySelectorAll("a")].map((a) => a.getAttribute("href"));
    expect(hrefs).toContain(manapoolAddDeckUrl([{ name: "Nazgûl", quantity: 4 }]));
  });

  it("splits Spoken for by holding deck, most first, and puts cards several decks hold last (held copies L1)", () => {
    const tatyova = { id: "d3", name: "Tatyova Lands", quantity: 1, mature: true, pending: false, commander: false, senior: true };
    const atraxa = { id: "d2", name: "Atraxa", quantity: 1, mature: true, pending: false, commander: false, senior: true };
    const inTatyova = spokenForCard({
      oracleId: "growth", name: "Growth Spiral", role: "ramp",
      availability: { owned: 1, hard: 2, soft: 0, free: -1, claims: [tatyova] },
    });
    const across = spokenForCard({
      oracleId: "rhystic", name: "Rhystic Study", role: "draw",
      availability: { owned: 1, hard: 3, soft: 0, free: -2, claims: [atraxa, tatyova] },
    });
    renderDecklist([rampSpokenFor, drawSpokenFor, inTatyova, across]);
    const clauses = [
      recommendationsCopy.shopping.spokenForInClause("2", "Atraxa"),
      recommendationsCopy.shopping.spokenForInClause("1", "Tatyova Lands"),
      recommendationsCopy.shopping.spokenForAcrossClause("1", 2),
    ].map((t) => screen.getByText(t));
    expect(clauses[0].compareDocumentPosition(clauses[1]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(clauses[1].compareDocumentPosition(clauses[2]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("speaks only of second copies when nothing on the list is unowned", () => {
    renderDecklist([rampOwned, rampSpokenFor, drawSpokenFor]);

    expect(
      screen.getByText(recommendationsCopy.shopping.introOnlySpokenFor("2")),
    ).toBeInTheDocument();
    expect(
      screen.getByText(recommendationsCopy.shopping.footerOnlySpokenFor("2")),
    ).toBeInTheDocument();
  });

  // With EDHREC unreachable every figure is `undefined`, which is also the All
  // view's value. A row that read the view off the figure would drop the plate
  // from the one kind of row whose presence on this list is not self-evident:
  // the player owns the card, so without the plate the row looks like a mistake.
  it("still marks a second copy when EDHREC is unreachable", () => {
    renderDecklist([rampUnowned, rampSpokenFor], { shoppingFigures: null });

    expect(
      screen.getByText(recommendationsCopy.shopping.rowSecondCopyTagAria),
    ).toBeInTheDocument();
  });

  // The plate says `buy` on a contested row, the same as on an unowned one: the
  // heading above it and the marker beside it already say which kind of row it
  // is, and `2nd copy` said it a third time. Only the spoken form still
  // distinguishes them, which the test above covers.
  it("draws the same word on a contested row as on an unowned one", () => {
    renderDecklist([rampUnowned, rampSpokenFor]);

    expect(screen.queryByText(/2nd copy/)).not.toBeInTheDocument();
    // Two ROWS carry the word. The third occurrence in the DOM is the mark key's
    // sample, which is the same component drawn as a legend and is `aria-hidden`
    // for exactly that reason — so the count is taken over the rows rather than
    // over the whole render.
    const key = screen.queryByRole("group", { name: proxyCopy.key.regionAria });
    const rows = screen.getAllByText(addPanelCopy.unowned.tag)
      .filter((el) => !key || !key.contains(el));
    expect(rows).toHaveLength(2);
  });

  // Count-only is the row's own ruling (#354), not a side effect of having a figure
  // to sit beside. Since held copies L1 the deck is named once, in its Spoken for
  // group's clause, and never on a row, with figures or without.
  it.each([
    ["with figures", { "smothering-tithe": 42 }],
    ["with EDHREC unreachable", null],
  ] as const)("never names the claiming deck on a row, only in its group, %s", (_label, shoppingFigures) => {
    renderDecklist([rampUnowned, rampSpokenFor], { shoppingFigures });

    expect(screen.getAllByText(/Atraxa/).map((el) => el.textContent)).toEqual([
      recommendationsCopy.shopping.spokenForInClause("1", "Atraxa"),
    ]);
  });
});

// The regression the amendment's safety rests on. Not "an equivalent sentence"
// — the shipped strings, unchanged, whenever no card is contested.
describe("A deck with nothing contested renders today's Shopping list", () => {
  it("keeps the shipped intro and footer byte-for-byte", () => {
    renderDecklist([rampOwned, rampUnowned, drawUnowned]);

    expect(screen.getByText(recommendationsCopy.shopping.intro("2"))).toBeInTheDocument();
    expect(
      screen.queryByText(recommendationsCopy.shopping.spokenForGroupLabel),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText(recommendationsCopy.shopping.rowSecondCopyTagAria),
    ).not.toBeInTheDocument();

    // Not merely "no split sentence": no string this amendment introduced.
    expect(
      screen.queryByText(recommendationsCopy.shopping.introSplit("2", "2", "0")),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText(recommendationsCopy.shopping.introOnlySpokenFor("0")),
    ).not.toBeInTheDocument();
  });

  it("leaves the role group's gap arithmetic untouched by a contested card", () => {
    renderDecklist([rampOwned, rampUnowned, rampSpokenFor]);

    // Two owned ramp cards are the baseline and the one unowned card is the
    // gap, so `Ramp` closes 2→3 — exactly what it drew before the contested
    // card was listed. `from` already counts that card, because it is an owned
    // card in this deck; pinning it to its own group is what stops `n` from
    // counting it a second time and over-shooting `to`.
    expect(
      screen.getByText(recommendationsCopy.shopping.groupGap("1", "2", "3")),
    ).toBeInTheDocument();
  });
});

describe("Removing a card from Shopping leaves its undo row in place", () => {
  it("keeps a spoken-for row mounted after its slot is spent", () => {
    // A spoken-for card is owned, so the pre-amendment `!card.owned` test
    // would have dropped it from the list outright and taken the only undo
    // affordance with it. #185 exists to stop exactly that.
    renderDecklist([rampUnowned, drawSpokenFor], { spentSlots: [rampSpokenFor] });

    expect(
      screen.getByText(addPanelCopy.undo.removed(rampSpokenFor.name)),
    ).toBeInTheDocument();
  });

  it("counts the deck as it now stands, not as the undo row makes it look", () => {
    renderDecklist([rampOwned, rampUnowned, drawSpokenFor], {
      spentSlots: [rampSpokenFor],
    });

    // One unowned card and one spoken-for card remain on the list. The spent row
    // is drawn among them but is out of the deck already, so every figure on the
    // surface has to read as though it were gone — including `Spoken for`'s own
    // clause, which the row drawn inside it would otherwise inflate to two.
    expect(
      screen.getByText(recommendationsCopy.shopping.introSplit("2", "1", "1")),
    ).toBeInTheDocument();
    expect(
      screen.getByText(recommendationsCopy.shopping.spokenForInClause("1", "Atraxa")),
    ).toBeInTheDocument();
    expect(
      screen.getByText(recommendationsCopy.shopping.groupGap("1", "1", "2")),
    ).toBeInTheDocument();
  });

  it("holds the list open when the spent card was the last thing to buy", () => {
    renderDecklist([], { spentSlots: [rampUnowned], filled: true });

    expect(
      screen.getByText(addPanelCopy.undo.removed(rampUnowned.name)),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(recommendationsCopy.shopping.emptyCoveredHeading),
    ).not.toBeInTheDocument();
  });
});

// Both pending notes promise a visual mapping: the caption says the brass rule
// marks the changed rows, and the group note says how many of a heading's rows
// the draft changed.
//
// That promise used to be keepable in list view only, because `decklist-row.tsx`
// was the only thing drawing the rule — so in card view each sentence pointed at
// a marker the reader could not find. Since card captions (R1) call B,
// `DeckCardTile` draws it too: a 2px accent edge on the caption, and the draft's
// figure in the count's position. Both sentences therefore render in both views,
// and the card-view test below asserts the FIGURE they point at rather than the
// sentences alone — which would pass with the tiles drawing nothing.
describe("the key decodes what is beneath it, and the word differs by one", () => {
  const unowned = { ...rampUnowned, owned: false };

  // One test seeds the stored view, and the store outlives a render. Left set,
  // it hands every later test in this file a card view they did not ask for —
  // which would pass today and break on the first reordering.
  afterEach(() => window.localStorage.removeItem(DECK_VIEW_KEY));

  it("says the shop over rows", () => {
    renderDecklist([unowned], { filter: "all" });

    const key = within(screen.getByLabelText(proxyCopy.key.regionAria));
    expect(key.getByText(proxyCopy.key.buy)).toBeInTheDocument();
  });

  it("says the tile's own word over cards", () => {
    renderDecklist([unowned], { filter: "all" });
    fireEvent.click(screen.getAllByRole("button", { name: viewToggleCopy.deck.card })[0]);

    // `$` marks two different SETS on the two surfaces: the row draws it for
    // `!owned || spokenFor`, the tile for `!owned` alone. A spoken-for card is
    // owned, so `not owned` is false of it — no one word is true of both, which
    // is why this is a differing word rather than shared copy.
    // Scoped to the KEY. The word also appears on the tile — that is the point,
    // and it is why an unscoped query finds two: the key prints the word the
    // mark beneath it already speaks.
    const key = within(screen.getByLabelText(proxyCopy.key.regionAriaCards));
    expect(key.getByText(cardTileCopy.slotUnownedAria)).toBeInTheDocument();
    expect(key.queryByText(proxyCopy.key.buy)).not.toBeInTheDocument();
  });

  it("labels the group for what is under it, on each view", () => {
    renderDecklist([unowned], { filter: "all" });
    fireEvent.click(screen.getAllByRole("button", { name: viewToggleCopy.deck.card })[0]);

    // A sibling string, never an edit: the list still has rows.
    expect(screen.getByLabelText(proxyCopy.key.regionAriaCards)).toBeInTheDocument();
    expect(screen.queryByLabelText(proxyCopy.key.regionAria)).toBeNull();
  });

  it("says the shop over Shopping ROWS even when the stored view is card", () => {
    // The reader's view is PERSISTED and its toggle only renders under `All`, so
    // card view + Shopping is reached by carrying the stored preference into a
    // filter that cannot change it — seeded here the way the browser would hold
    // it, because clicking cannot produce this state.
    //
    // The Shopping branch renders rows: it calls `DecklistRow` directly and takes
    // no `view`. Keyed on the stored value the legend prints `not owned` over
    // rows whose `$` includes spoken-for cards the player OWNS, which is the one
    // thing this key's ruling forbids.
    window.localStorage.setItem(DECK_VIEW_KEY, "card");
    renderDecklist([unowned], { filter: "shopping" });

    const key = within(screen.getByLabelText(proxyCopy.key.regionAria));
    expect(key.getByText(proxyCopy.key.buy)).toBeInTheDocument();
    expect(screen.queryByLabelText(proxyCopy.key.regionAriaCards)).toBeNull();
  });

  it("keeps `P` the same word on both, because it marks the same cards", () => {
    renderDecklist([{ ...rampOwned, proxied: true } as DeckDetailCard], { filter: "all" });
    fireEvent.click(screen.getAllByRole("button", { name: viewToggleCopy.deck.card })[0]);

    // `deckRowTag` returns `proxy` off `card.proxied` on both surfaces, so the
    // set is identical and so is the word. This is what makes the divergence one
    // word wide rather than a vocabulary wide.
    expect(
      within(screen.getByLabelText(proxyCopy.key.regionAriaCards)).getByText(proxyCopy.key.proxy),
    ).toBeInTheDocument();
  });
});

describe("the pending-change notes follow the mark, which both views now draw", () => {
  const pendingChanges = new Map([["sol-ring", { from: 0, to: 1 }]]);

  it("captions the list and heads the group in list view", () => {
    renderDecklist([rampOwned, drawOwned], { filter: "all", pendingChanges });

    expect(
      screen.getByText(deckVersioningCopy.pending.changeListCaption(1)),
    ).toBeInTheDocument();
    expect(
      screen.getByText(deckVersioningCopy.pending.groupChangeNote(1)),
    ).toBeInTheDocument();
  });

  // Small items 2 (`Draft-Note-Phone`): the toolbar's draft note is desktop only because the
  // caption under the toolbar says the draft on a phone. Pinned: the caption is never gated on a width.
  it("draws the caption at every width while a draft exists, so the phone keeps it", () => {
    renderDecklist([rampOwned, drawOwned], { filter: "all", pendingChanges });

    const caption = screen.getByText(deckVersioningCopy.pending.changeListCaption(1));
    for (let el: HTMLElement | null = caption; el && el !== document.body; el = el.parentElement) {
      expect([...el.classList].filter((c) => c === "hidden" || /^(sm|md|lg):(block|inline|flex)$/.test(c))).toEqual([]);
    }
  });

  // Ruled by d9 (small items 2): the group heading's draft note matches the board's 390 frame and
  // shows on a phone too, while the toolbar's note stays desktop only.
  it("draws the group's draft note at every width while a draft exists, so the phone keeps it", () => {
    renderDecklist([rampOwned, drawOwned], { filter: "all", pendingChanges });

    const note = screen.getByText(deckVersioningCopy.pending.groupChangeNote(1));
    for (let el: HTMLElement | null = note; el && el !== document.body; el = el.parentElement) {
      expect([...el.classList].filter((c) => c === "hidden" || /^(sm|md|lg):(block|inline|flex)$/.test(c))).toEqual([]);
    }
  });

  // Shopping's rows are the same `DecklistRow`, so they carry the same brass
  // rule and need the same sentence. The figure is the marks on screen, not the
  // whole draft: this list is a subset, and a caption counting rows the reader
  // cannot see would be a caption about nothing.
  it("captions Shopping over the marked rows it actually shows", () => {
    renderDecklist([rampUnowned, drawUnowned], {
      filter: "shopping",
      pendingChanges: new Map([
        [rampUnowned.oracleId, { from: 0, to: 1 }],
        // In the draft, not in this list — an owned add is nothing to buy.
        ["sol-ring", { from: 0, to: 1 }],
      ]),
    });

    expect(
      screen.getByText(deckVersioningCopy.pending.changeListCaption(1)),
    ).toBeInTheDocument();
  });

  it("says nothing in Shopping when none of its rows is a changed one", () => {
    renderDecklist([rampUnowned, drawUnowned], {
      filter: "shopping",
      pendingChanges: new Map([["sol-ring", { from: 0, to: 1 }]]),
    });

    expect(
      screen.queryByText(deckVersioningCopy.pending.changeListCaption(1)),
    ).not.toBeInTheDocument();
  });

  // A spent slot draws the undo receipt instead of the row, and the receipt
  // carries no brass rule — so its change is real in the draft and invisible in
  // the list. Counting it would promise a mark the reader can hunt for and never
  // find, in the one moment the list is already mid-edit.
  it("leaves a spent slot's change out of both figures", () => {
    renderDecklist([drawOwned], {
      filter: "all",
      spentSlots: [rampOwned],
      pendingChanges: new Map([
        [drawOwned.oracleId, { from: 0, to: 1 }],
        [rampOwned.oracleId, { from: 1, to: 0 }],
      ]),
    });

    expect(
      screen.getByText(deckVersioningCopy.pending.changeListCaption(1)),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(deckVersioningCopy.pending.changeListCaption(2)),
    ).not.toBeInTheDocument();
    // The spent card's own group heading — Ramp holds nothing else here, so a
    // note there would be a note over a group with no marked row in it.
    expect(
      screen.queryByText(deckVersioningCopy.pending.groupChangeNote(1)),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(deckVersioningCopy.pending.groupChangeNote(2)),
    ).not.toBeInTheDocument();
  });

  it("says both in card view too, now that the tiles draw the rule", () => {
    renderDecklist([rampOwned, drawOwned], { filter: "all", pendingChanges });

    fireEvent.click(
      screen.getAllByRole("button", { name: viewToggleCopy.deck.card })[0],
    );

    // This asserted the OPPOSITE until card captions (R1) call B, and the reason
    // it gave was true at the time: the tiles carried no mark, so a sentence
    // pointing at one would have pointed at nothing. The tiles carry it now — a
    // 2px accent edge on the caption, and the draft's figure in the count's
    // position — and the same 2px is deliberate, so a reader switching views
    // sees one treatment rather than two.
    expect(
      screen.getByText(deckVersioningCopy.pending.changeListCaption(1)),
    ).toBeInTheDocument();
    expect(
      screen.getByText(deckVersioningCopy.pending.groupChangeNote(1)),
    ).toBeInTheDocument();
    // And the notes point at something the reader can find. Asserting only the
    // two sentences would pass with the tiles drawing nothing at all, which is
    // the state this change exists to end.
    //
    // The RULE is that something, not a figure: the fixture's move is
    // `{ from: 0, to: 1 }`, and since erratum 11 a single-copy add prints no
    // figure at all — `+1` restated the count beside it. The rule is a drawn
    // strip down the whole tile (erratum 10), which is what the caption above
    // is pointing at.
    const rules = [...document.querySelectorAll<HTMLElement>("span")].filter((el) =>
      el.className.includes("bg-[color:var(--accent)]"),
    );
    expect(rules).toHaveLength(1);
  });
});

// ── The view is a reading preference, and it keeps ────────────────────────────
//
// It used to reset to list on every mount, so a player who reads decks as cards
// re-chose cards each time they opened one. localStorage rather than the URL:
// a deck link that carried a view would hand the recipient this reader's habit.
describe("view preference", () => {
  const cardSegment = () => screen.getAllByRole("button", { name: viewToggleCopy.deck.card })[0];
  const listSegment = () => screen.getAllByRole("button", { name: viewToggleCopy.deck.list })[0];

  it("opens in list view when this browser has never chosen", () => {
    renderDecklist([rampOwned], { filter: "all" });
    expect(listSegment()).toHaveAttribute("aria-pressed", "true");
  });

  it("opens in the view the last visit chose", () => {
    renderDecklist([rampOwned], { filter: "all" });
    fireEvent.click(cardSegment());
    expect(cardSegment()).toHaveAttribute("aria-pressed", "true");
    cleanup();

    renderDecklist([rampOwned], { filter: "all" });
    expect(cardSegment()).toHaveAttribute("aria-pressed", "true");
  });

  it("forgets it again when the reader goes back to list", () => {
    renderDecklist([rampOwned], { filter: "all" });
    fireEvent.click(cardSegment());
    fireEvent.click(listSegment());
    cleanup();

    renderDecklist([rampOwned], { filter: "all" });
    expect(listSegment()).toHaveAttribute("aria-pressed", "true");
  });
});

// The sort control, mounted in the list's toolbar. `FilterPanel` in
// single-select, the same component `/collection`'s Sort ▾ is.
describe("the deck list's sort control", () => {
  const NEWEST = new Date("2026-09-01T09:00:00.000Z");
  const priced = (cents: number) => ({
    cents, foilCents: null, etchedCents: null, asOf: NEWEST,
  });
  const unowned = (oracleId: string, name: string, over: object = {}) =>
    makeCard({ oracleId, name, owned: false, auto: false, ...over } as never);

  const openPanel = () => {
    fireEvent.click(screen.getByRole("button", { name: /Sort the deck list/ }));
    return screen.getByRole("dialog");
  };

  const rows = [
    unowned("crypt", "Mana Crypt", { price: priced(18999), cmc: 0, role: "ramp" }),
    unowned("signet", "Arcane Signet", { price: priced(85), cmc: 2, role: "ramp" }),
    unowned("sol", "Sol Ring", { price: priced(3410), cmc: 1, role: "ramp" }),
  ];

  const renderedOrder = (wanted: string[]) => {
    const text = [...document.querySelectorAll("*")]
      .filter((el) => el.children.length === 0)
      .map((el) => el.textContent?.trim() ?? "");
    return wanted
      .map((name) => ({ name, at: text.findIndex((t) => t === name) }))
      .sort((a, b) => a.at - b.at)
      .map((r) => r.name);
  };

  // The one departure from `/collection`'s block: no `Sort:` prefix. It costs
  // 38px, which is the view well's place on the phone's arrangement line.
  it("reads the whole order with no prefix", () => {
    renderDecklist(rows, { newestAsOf: NEWEST });
    expect(screen.getByRole("button", { name: /Sort the deck list/ }).textContent)
      .toContain("Price · Highest");
    expect(screen.getByRole("button", { name: /Sort the deck list/ }).textContent)
      .not.toContain("Sort:");
  });

  it("offers three orders under Shopping and two under All", () => {
    renderDecklist(rows, { newestAsOf: NEWEST });
    openPanel();
    expect(screen.getAllByRole("option")).toHaveLength(3);
    cleanup();

    renderDecklist(rows, { filter: "all", newestAsOf: NEWEST });
    openPanel();
    const options = screen.getAllByRole("option").map((o) => o.textContent ?? "");
    expect(options).toHaveLength(2);
    expect(options.join(" ")).not.toContain("Price");
  });

  it("re-orders the rows when a key is picked", () => {
    renderDecklist(rows, { newestAsOf: NEWEST });
    // Shopping opens on Price · Highest, which #629 shipped.
    expect(renderedOrder(["Mana Crypt", "Sol Ring", "Arcane Signet"]))
      .toEqual(["Mana Crypt", "Sol Ring", "Arcane Signet"]);

    openPanel();
    fireEvent.click(screen.getByRole("option", { name: /^Name/ }));
    expect(renderedOrder(["Mana Crypt", "Sol Ring", "Arcane Signet"]))
      .toEqual(["Arcane Signet", "Mana Crypt", "Sol Ring"]);
  });

  // The re-pick IS the direction control. Nothing else on screen offers one.
  it("reverses the order when the chosen key is picked again", () => {
    renderDecklist(rows, { newestAsOf: NEWEST });
    openPanel();
    fireEvent.click(screen.getByRole("option", { name: /^Name/ }));
    openPanel();
    fireEvent.click(screen.getByRole("option", { name: /^Name/ }));

    expect(screen.getByRole("button", { name: /Sort the deck list/ }).textContent)
      .toContain("Name · Z–A");
    expect(renderedOrder(["Mana Crypt", "Sol Ring", "Arcane Signet"]))
      .toEqual(["Sol Ring", "Mana Crypt", "Arcane Signet"]);
  });

  it("sorts by mana value up the curve", () => {
    renderDecklist(rows, { newestAsOf: NEWEST });
    openPanel();
    fireEvent.click(screen.getByRole("option", { name: /^Mana value/ }));
    expect(renderedOrder(["Mana Crypt", "Sol Ring", "Arcane Signet"]))
      .toEqual(["Mana Crypt", "Sol Ring", "Arcane Signet"]);

    openPanel();
    fireEvent.click(screen.getByRole("option", { name: /^Mana value/ }));
    expect(renderedOrder(["Mana Crypt", "Sol Ring", "Arcane Signet"]))
      .toEqual(["Arcane Signet", "Sol Ring", "Mana Crypt"]);
  });

  it("announces the order it moved to", () => {
    const onAnnounce = vi.fn();
    renderDecklist(rows, { newestAsOf: NEWEST, onAnnounce });
    openPanel();
    fireEvent.click(screen.getByRole("option", { name: /^Name/ }));
    expect(onAnnounce).toHaveBeenCalledWith("Sorted by Name · A–Z.");
  });

  // This bar says selection with the bone-on-elevated skin, never a coloured
  // ground — and the panel's borrowed `selected.length > 0` branch broke that
  // on arrival, because single-select always has one row chosen.
  it("draws no accent border on the resting trigger", () => {
    renderDecklist(rows, { newestAsOf: NEWEST });
    expect(screen.getByRole("button", { name: /Sort the deck list/ }).className)
      .not.toContain("border-[color:var(--accent)]");
  });
});

// One sort per lane, remembered. The two lanes answer different questions —
// `Price` is not even offered under `All` — so the orders are held apart and
// restored per lane. The state lives in `the99:deck-sort`, so this walks it the
// way a reader would: choose in one lane, come back to the other, return.
describe("the deck list remembers one order per lane", () => {
  const NEWEST = new Date("2026-09-01T09:00:00.000Z");
  const priced = (cents: number) => ({
    cents, foilCents: null, etchedCents: null, asOf: NEWEST,
  });
  const rows = [
    makeCard({ oracleId: "crypt", name: "Mana Crypt", owned: false, auto: false, cmc: 0, role: "ramp", price: priced(18999) } as never),
    makeCard({ oracleId: "signet", name: "Arcane Signet", owned: false, auto: false, cmc: 2, role: "ramp", price: priced(85) } as never),
  ];
  const triggerText = () =>
    screen.getByRole("button", { name: /Sort the deck list/ }).textContent ?? "";
  const pick = (name: RegExp) => {
    fireEvent.click(screen.getByRole("button", { name: /Sort the deck list/ }));
    fireEvent.click(screen.getByRole("option", { name }));
  };

  it("keeps All's order out of Shopping's, and restores each", () => {
    window.localStorage.removeItem("the99:deck-sort");

    // Shopping opens on #629's order and is moved to Name.
    renderDecklist(rows, { newestAsOf: NEWEST });
    expect(triggerText()).toContain("Price · Highest");
    pick(/^Name/);
    expect(triggerText()).toContain("Name · A–Z");
    cleanup();

    // All has its own, untouched by that — and `Price` is not on offer here.
    renderDecklist(rows, { filter: "all", newestAsOf: NEWEST });
    expect(triggerText()).toContain("Name · A–Z");
    pick(/^Mana value/);
    expect(triggerText()).toContain("Mana value · Curve up");
    cleanup();

    // Back to Shopping: its own choice, not All's.
    renderDecklist(rows, { newestAsOf: NEWEST });
    expect(triggerText()).toContain("Name · A–Z");
    cleanup();

    // And All still holds what All was left in.
    renderDecklist(rows, { filter: "all", newestAsOf: NEWEST });
    expect(triggerText()).toContain("Mana value · Curve up");
  });

  // The comparator is threaded into BOTH grouping branches, and only one of
  // them is the default. A regression that dropped it from `groupByCardType`
  // would pass every other test here.
  it("orders the rows inside a TYPE group too, not only a role group", () => {
    window.localStorage.removeItem("the99:deck-sort");
    renderDecklist(rows, { filter: "all", grouping: "type", newestAsOf: NEWEST });

    const order = (wanted: string[]) => {
      const text = [...document.querySelectorAll("*")]
        .filter((el) => el.children.length === 0)
        .map((el) => el.textContent?.trim() ?? "");
      return wanted
        .map((name) => ({ name, at: text.findIndex((t) => t === name) }))
        .sort((a, b) => a.at - b.at)
        .map((r) => r.name);
    };

    expect(order(["Mana Crypt", "Arcane Signet"])).toEqual(["Arcane Signet", "Mana Crypt"]);
    pick(/^Mana value/);
    expect(order(["Mana Crypt", "Arcane Signet"])).toEqual(["Mana Crypt", "Arcane Signet"]);
  });
});

// The cross-tab case. `useStoredView` syncs this key between tabs, so a write
// that serialised THIS render's snapshot would carry an older value for the
// lane it is not changing and quietly undo the other tab's choice.
describe("writing one lane's order", () => {
  it("merges against the latest stored value, not the rendered one", () => {
    window.localStorage.setItem("the99:deck-sort", "all:name:asc|shopping:price:desc");
    renderDecklist([makeCard({ oracleId: "a", name: "Arcane Signet", owned: false } as never)], {
      filter: "shopping",
    });

    // Another tab moves the OTHER lane while this render is on screen.
    window.localStorage.setItem("the99:deck-sort", "all:mana:desc|shopping:price:desc");

    fireEvent.click(screen.getByRole("button", { name: /Sort the deck list/ }));
    fireEvent.click(screen.getByRole("option", { name: /^Name/ }));

    // This lane moved; the other tab's choice survived.
    expect(window.localStorage.getItem("the99:deck-sort"))
      .toBe("all:mana:desc|shopping:name:asc");
  });
});

// A swap receipt draws in the section its cut sat in (swap tools, PR 4b), by the list's own rules.
describe("receiptHome", () => {
  it("files a cut by its type group under By type", () => {
    expect(receiptHome(rampUnowned, "type")).toEqual({ key: "Artifacts", label: "Artifacts" });
  });

  it("files a cut under By tag by its first tag A to Z, keyed apart from the fixed sections, else No tag", () => {
    expect(receiptHome(rampUnowned, "tag", () => ["Stax", "commander"])).toEqual({ key: "tag:commander", label: "commander" });
    expect(receiptHome(rampUnowned, "tag", () => [])).toEqual({ key: UNTAGGED_GROUP, label: deckCardTagsCopy.untagged });
  });

  it("files a targeted role's cut under that role, and any other role under Other", () => {
    expect(receiptHome(rampUnowned, "role")).toEqual({ key: "ramp", label: "Ramp" });
    const land = makeCard({ oracleId: "plateau", name: "Plateau", role: "land", owned: false, typeLine: "Land", cardTypeGroup: "Lands" });
    expect(receiptHome(land, "role")).toEqual({ key: "other", label: "Other" });
  });

  it("files a spoken-for cut in its holding deck's Spoken for group (held copies L1)", () => {
    expect(receiptHome(rampSpokenFor, "role")).toEqual({
      key: "spoken-for:d2",
      label: recommendationsCopy.shopping.spokenForGroupLabel,
    });
  });

  it("files a spoken-for cut in the pinned spoken-for group, never its role", () => {
    const spoken = makeCard({
      oracleId: "demonic", name: "Demonic Tutor", role: "draw", owned: true,
      availability: { owned: 1, free: -1, hard: 1, soft: 0, claims: [] },
    });
    expect(receiptHome(spoken, "role")).toEqual({
      key: "spoken-for",
      label: recommendationsCopy.shopping.spokenForGroupLabel,
    });
  });
});

describe("a swap receipt keeps the Shopping list up when the take emptied it", () => {
  it("draws the receipt, and not the empty state, when no row is left to buy", async () => {
    const cut = makeCard({ oracleId: "plateau", name: "Plateau", role: "land", owned: false, typeLine: "Land", cardTypeGroup: "Lands" });
    const receipt: SwapReceipt = { swapId: "s1", deckId: "deck-1", cutOracleId: "plateau", cut: "Plateau", add: "Rugged Prairie", cutCard: cut, free: true, cutLeft: 0 };
    await act(async () => renderDecklist([rampOwned, drawOwned], { filled: true, receipts: [receipt] }));
    expect(screen.getByTestId("swap-receipt")).toBeInTheDocument();
    expect(screen.queryByText(recommendationsCopy.shopping.emptyCoveredHeading)).not.toBeInTheDocument();
  });

  it("gives two emptied sections of one name a single section", async () => {
    const land = (id: string, name: string) =>
      makeCard({ oracleId: id, name, role: "land", owned: false, typeLine: "Land", cardTypeGroup: "Lands" });
    const receipts: SwapReceipt[] = [
      { swapId: "s1", deckId: "deck-1", cutOracleId: "a", cut: "A", add: "X", cutCard: land("a", "A"), free: true, cutLeft: 0 },
      { swapId: "s2", deckId: "deck-1", cutOracleId: "b", cut: "B", add: "Y", cutCard: land("b", "B"), free: true, cutLeft: 0 },
    ];
    await act(async () => renderDecklist([rampUnowned], { grouping: "type", receipts }));
    expect(screen.getAllByTestId("swap-receipt")).toHaveLength(2);
    // Both receipts sit in the one section, so exactly one `Lands` label heads them.
    expect(screen.getAllByText("Lands", { exact: true })).toHaveLength(1);
    const section = screen.getByText("Lands", { exact: true }).closest(".mb-\\[16px\\]") as HTMLElement;
    expect(within(section).getAllByTestId("swap-receipt")).toHaveLength(2);
  });
});

// The mode's line is exported for the About page's Locked cards figure. The export is only honest
// while the list draws exactly what a standalone mount draws, so the two are compared.
describe("LockModeLine", () => {
  it("is the line the list draws while the mode runs", () => {
    renderDecklist([{ ...rampOwned, locked: true }, drawOwned], { filter: "all", lockMode: true });
    const inList = screen.getByTestId("lock-mode-line").outerHTML;
    cleanup();
    render(<LockModeLine count={1} />);
    expect(screen.getByTestId("lock-mode-line").outerHTML).toBe(inList);
  });
});

// H28: a commander is not a `deck_cards` row, so the Shopping list never billed it while the
// deck tile and the roll-up did. It heads the list now, in a group of its own, through the same
// predicate as every row, and it is counted wherever the list is.
describe("an unowned commander heads the Shopping list", () => {
  const atraxa: DeckCommander = {
    oracleId: "atraxa",
    name: "Atraxa, Praetors' Voice",
    colorIdentity: ["W", "U", "B", "G"],
    manaCost: "{G}{W}{U}{B}",
    typeLine: "Legendary Creature — Phyrexian Angel Horror",
    oracleText: null,
    imageUri: null,
    artCropUri: null,
    owned: false,
  };

  const triggers = () =>
    screen.getAllByRole("button", { name: /^View details for / });

  it("lists the commander first, under the Commander heading, with no remove control", () => {
    renderDecklist([rampOwned, rampUnowned, drawUnowned], { commander: atraxa });

    const heading = screen.getByText(recommendationsCopy.shopping.commanderGroupLabel(1));
    const first = triggers()[0];
    expect(first).toHaveAccessibleName(cardDetailCopy.triggerAria(atraxa.name));
    // Under the heading: the heading precedes the row in document order.
    expect(heading.compareDocumentPosition(first) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // And above every other section's heading.
    expect(
      screen.getByText("Ramp").compareDocumentPosition(heading) & Node.DOCUMENT_POSITION_PRECEDING,
    ).toBeTruthy();

    expect(
      screen.queryByRole("button", { name: addPanelCopy.row.removeAria(atraxa.name) }),
    ).not.toBeInTheDocument();
    // The list's own rows keep theirs.
    expect(
      screen.getByRole("button", { name: addPanelCopy.row.removeAria("Arcane Signet") }),
    ).toBeInTheDocument();
  });

  // d9: the pill promises exactly the rows the list shows, commander included.
  it("counts the commander in the Shopping pill, which equals the rows listed", () => {
    renderDecklist([rampOwned, rampUnowned, drawUnowned], { commander: atraxa });

    const rows = triggers();
    expect(rows).toHaveLength(3);
    expect(screen.getByRole("tab", { name: `Shopping ${rows.length}` })).toBeInTheDocument();
  });

  it("does not list an owned commander with a copy to spare", () => {
    renderDecklist([rampUnowned], { commander: { ...atraxa, owned: true, availability: null } });

    expect(
      screen.queryByText(recommendationsCopy.shopping.commanderGroupLabel(1)),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Shopping 1" })).toBeInTheDocument();
  });

  it("leaves the All view without the commander", () => {
    renderDecklist([rampOwned, rampUnowned], { commander: atraxa, filter: "all" });

    expect(
      screen.queryByRole("button", { name: cardDetailCopy.triggerAria(atraxa.name) }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText(recommendationsCopy.shopping.commanderGroupLabel(1)),
    ).not.toBeInTheDocument();
    // The pill under All still counts what Shopping would show.
    expect(screen.getByRole("tab", { name: "Shopping 2" })).toBeInTheDocument();
  });
});

describe("the Stats panel", () => {
  describe("Notes", () => {
    const noteOf = (id: string, text: string) => ({ id, body: text, drawn: [{ kind: "text" as const, text }], createdAt: "2026-10-02T12:00:00.000Z", doneAt: null });

    it("draws a Notes segment counting open notes", () => {
      renderDecklist([rampOwned], { filter: "all", notesData: { open: [noteOf("a", "one"), noteOf("b", "two")], done: [], readAt: 1 } });
      expect(screen.getByRole("tab", { name: "Notes, 2 open" })).toBeTruthy();
    });

    it("says none yet at zero and draws no count", () => {
      renderDecklist([rampOwned], { filter: "all", notesData: { open: [], done: [], readAt: 1 } });
      expect(screen.getByRole("tab", { name: deckNotesCopy.head.segmentAriaNone })).toBeTruthy();
    });

    it("sits beside Stats, and pressing it swaps the list for the panel", () => {
      renderDecklist([rampOwned], { filter: "all", statsData: { commanders: [] }, notesData: { open: [noteOf("a", "water the plants")], done: [], readAt: 1 } });
      expect(screen.getByRole("tab", { name: deckStatsCopy.segment.aria })).toBeTruthy();
      fireEvent.click(screen.getByRole("tab", { name: "Notes, 1 open" }));
      expect(screen.getByText("water the plants")).toBeTruthy();
      expect(document.querySelector("[data-deck-stats]")).toBeNull();
      // Choosing a list segment returns to the list.
      fireEvent.click(screen.getByRole("tab", { name: /^All/ }));
      expect(screen.queryByText("water the plants")).toBeNull();
    });
  });

  it("reads friends' spares once, and keeps the bar mounted, moving between the list and Notes (Social R2 PR 8b)", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ spares: [] }) });
    vi.stubGlobal("fetch", fetchMock);
    onTestFinished(() => { vi.unstubAllGlobals(); });
    // The provider also reads the reader's asks (`/api/spare-requests`); only the spares read is counted.
    const sparesCalls = () => fetchMock.mock.calls.filter(([url]) => String(url).startsWith("/api/friend-spares")).length;
    await act(async () => {
      renderDecklist([rampOwned, rampUnowned], { filter: "all", notesData: { open: [], done: [], readAt: 1 } });
    });
    expect(sparesCalls()).toBe(1);
    const bar = screen.getByRole("tablist");
    await act(async () => { fireEvent.click(screen.getByRole("tab", { name: deckNotesCopy.head.segmentAriaNone })); });
    await act(async () => { fireEvent.click(screen.getByRole("tab", { name: /^All/ })); });
    expect(sparesCalls()).toBe(1);
    expect(screen.getByRole("tablist")).toBe(bar);
  });

  it("opens on the list even when an earlier deck was left on Stats: the choice is not stored", () => {
    window.localStorage.setItem("the99:deck-panel", "stats");
    onTestFinished(() => window.localStorage.removeItem("the99:deck-panel"));
    renderDecklist([rampOwned], { filter: "all", statsData: { commanders: [] } });
    expect(document.querySelector("[data-deck-stats]")).toBeNull();
    fireEvent.click(screen.getByRole("tab", { name: deckStatsCopy.segment.aria }));
    expect(document.querySelector("[data-deck-stats]")).not.toBeNull();
  });

  it("ties the chosen tab to the panel it shows, a labelled tabpanel, on the list and on Stats", () => {
    renderDecklist([rampOwned], { filter: "all", statsData: { commanders: [] } });
    const panelOf = (tab: HTMLElement) => {
      const id = tab.getAttribute("aria-controls");
      expect(id).toBeTruthy();
      const panel = document.getElementById(id!)!;
      expect(panel.getAttribute("role")).toBe("tabpanel");
      expect(panel.getAttribute("aria-labelledby")).toBe(tab.id);
      return panel;
    };
    const all = screen.getByRole("tab", { name: /^All/ });
    expect(screen.getByRole("tab", { name: /^Shopping/ }).getAttribute("aria-controls")).toBeNull();
    expect(panelOf(all).textContent).toContain(rampOwned.name);
    fireEvent.click(screen.getByRole("tab", { name: deckStatsCopy.segment.aria }));
    const stats = screen.getByRole("tab", { name: deckStatsCopy.segment.aria });
    expect(panelOf(stats).querySelector("[data-deck-stats]")).not.toBeNull();
  });

  it("keeps keyboard focus on the bar when arrowing into Stats and back to the list", () => {
    renderDecklist([rampOwned], { filter: "all", statsData: { commanders: [] } });
    const shopping = screen.getByRole("tab", { name: /^Shopping/ });
    shopping.focus();
    fireEvent.keyDown(shopping, { key: "ArrowRight" });
    expect(document.querySelector("[data-deck-stats]")).not.toBeNull();
    const stats = screen.getByRole("tab", { name: deckStatsCopy.segment.aria });
    expect(document.activeElement).toBe(stats);
    fireEvent.keyDown(stats, { key: "ArrowLeft" });
    expect(document.querySelector("[data-deck-stats]")).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole("tab", { name: /^Shopping/ }));
    fireEvent.keyDown(document.activeElement!, { key: "ArrowRight" });
    expect(document.activeElement).toBe(screen.getByRole("tab", { name: deckStatsCopy.segment.aria }));
  });

  it("opens at the card a ledger's Stats link asks for, and scrolls it into view once", () => {
    const scroll = vi.mocked(reveal);
    scroll.mockClear();
    const focused = vi.fn();
    renderDecklist([rampOwned], { filter: "all", statsData: { commanders: [] }, statsFocus: { card: "jobs", n: 1 }, onStatsFocused: focused });
    expect(document.querySelector("[data-deck-stats]")).not.toBeNull();
    expect(scroll).toHaveBeenCalledTimes(1);
    // The shell is told, so it drops the request: a remount on a tab switch must not answer it again.
    expect(focused).toHaveBeenCalledTimes(1);
    expect(scroll).toHaveBeenCalledWith(document.querySelector('[data-stats-card="jobs"]'), "start");
    // Focus lands on that card, not the body: the ledger that held it has unmounted.
    expect(document.activeElement).toBe(document.querySelector('[data-stats-card="jobs"]'));
    // Back to the list: the answered request does not reopen Stats.
    fireEvent.click(screen.getAllByRole("tab", { name: /^All/ })[0]);
    expect(document.querySelector("[data-deck-stats]")).toBeNull();
    expect(scroll).toHaveBeenCalledTimes(1);
  });

  it("draws the segment, and the six shells once Stats is chosen", () => {
    renderDecklist([rampOwned], { filter: "all" });

    expect(document.querySelector("[data-deck-stats]")).toBeNull();
    fireEvent.click(screen.getByRole("tab", { name: deckStatsCopy.segment.aria }));

    expect(document.querySelector("[data-deck-stats]")).not.toBeNull();
    expect(screen.getAllByRole("figure")).toHaveLength(6);
    expect(screen.queryByText("Sol Ring")).toBeNull();
  });

  it("draws the curve from the passed cards plus the commanders, so an optimistic change moves it", () => {
    const stats = { filter: "all" as const, statsData: { commanders: [{ cmc: 4, typeLine: "Legendary Creature", quantity: 1, manaCost: "{2}{G}{G}", colorIdentity: ["G"] }] } };
    renderDecklist([rampOwned], stats);
    fireEvent.click(screen.getByRole("tab", { name: deckStatsCopy.segment.aria }));
    const count = (cmc: number) => document.querySelector(`[data-curve-column="${cmc}"]`)!.querySelectorAll("[data-curve-square]").length;
    const before = count(2);
    expect(count(4)).toBe(1);
    cleanup();

    renderDecklist([rampOwned, drawOwned], stats);
    fireEvent.click(screen.getByRole("tab", { name: deckStatsCopy.segment.aria }));
    expect(count(2)).toBe(before + 1);
    expect(count(4)).toBe(1);
  });

  it("draws the Results card from the games and versions the page holds, and its empty link opens Games", () => {
    const stats = { filter: "all" as const, statsData: { commanders: [] } };
    const onLogGame = vi.fn();
    renderDecklist([rampOwned], { ...stats, onLogGame });
    fireEvent.click(screen.getByRole("tab", { name: deckStatsCopy.segment.aria }));
    fireEvent.click(screen.getByRole("button", { name: /Log a game in Games/ }));
    expect(onLogGame).toHaveBeenCalledTimes(1);
    cleanup();

    renderDecklist([rampOwned], {
      ...stats,
      games: [{ result: "win", playedAt: new Date(), versionNumber: 1 }],
      versions: [{ number: 1, committedAt: new Date() }],
    });
    fireEvent.click(screen.getByRole("tab", { name: deckStatsCopy.segment.aria }));
    expect(screen.getByRole("figure", { name: "Results, 1 game" })).toBeInTheDocument();
    expect(document.querySelector("[data-result-version='1']")).toHaveTextContent("1–0–0");
  });

  it("tallies the Jobs rows from the passed cards and the shipped labels, so an optimistic change moves them", () => {
    const stats = {
      filter: "all" as const,
      statsData: { commanders: [], jobs: { "sol-ring": ["ramp" as const], "rhystic-study": ["draw" as const] } },
    };
    const rowCount = (key: string) => document.querySelector(`[data-job-squares="${key}"]`)!.children.length;
    renderDecklist([rampOwned], stats);
    fireEvent.click(screen.getByRole("tab", { name: deckStatsCopy.segment.aria }));
    expect(rowCount("ramp")).toBe(1);
    expect(rowCount("draw")).toBe(0);
    cleanup();

    renderDecklist([rampOwned, drawOwned], stats);
    fireEvent.click(screen.getByRole("tab", { name: deckStatsCopy.segment.aria }));
    expect(rowCount("draw")).toBe(1);
  });

  it("compares the 99 to the shipped average, so an optimistic add moves its rows and a commander never counts", () => {
    const average = {
      body: 99,
      basis: { of: "commander" as const, names: ["Cmdr"], label: "", decks: 100 },
      targets: { land: 36, basic: 20, nonbasic: 16, creature: 26, instant: 8, sorcery: 9, artifact: 10, enchantment: 6, planeswalker: 1, battle: 0 },
      curve: null,
      manaValue: null,
      roles: null,
    };
    const stats = {
      filter: "all" as const,
      statsData: { commanders: [{ cmc: 4, typeLine: "Legendary Artifact Creature", quantity: 1, manaCost: "{2}{G}{G}", colorIdentity: ["G"] }], average },
    };
    const you = (key: string) => document.querySelector(`[data-average-row="${key}"]`)!.getAttribute("aria-label");
    renderDecklist([rampOwned], stats);
    fireEvent.click(screen.getByRole("tab", { name: deckStatsCopy.segment.aria }));
    // Sol Ring is the one artifact; the commander is a creature the Average card leaves out.
    expect(you("artifact")).toBe("Artifacts: this deck 1, average 10, 9 fewer");
    expect(you("creature")).toBe("Creatures: this deck 0, average 26, 26 fewer");
    cleanup();

    renderDecklist([rampOwned, rampUnowned], stats);
    fireEvent.click(screen.getByRole("tab", { name: deckStatsCopy.segment.aria }));
    expect(you("artifact")).toBe("Artifacts: this deck 2, average 10, 8 fewer");
  });

  it("keeps the Jobs card a shell when no labels were shipped", () => {
    renderDecklist([rampOwned], { filter: "all", statsData: { commanders: [], jobs: null } });
    fireEvent.click(screen.getByRole("tab", { name: deckStatsCopy.segment.aria }));
    expect(document.querySelector("[data-job-row]")).toBeNull();
  });

  it("draws the Colors card from the shipped land text, the commanders and the passed cards, so an optimistic change moves it", () => {
    const stats = {
      filter: "all" as const,
      statsData: {
        commanders: [{ cmc: 4, typeLine: "Legendary Creature", quantity: 1, manaCost: "{2}{G}{G}", colorIdentity: ["G", "U"] }],
        lands: { dual: ["U" as const, "G" as const] },
        sources: { "sol-ring": ["C" as const] },
      },
    };
    const dual = makeCard({ oracleId: "dual", name: "Dual", typeLine: "Land", role: "land", cmc: 0 });
    const spell = makeCard({ oracleId: "spell", name: "Spell", typeLine: "Creature", manaCost: "{U}{G}", cmc: 2 });
    // A land added after load has no shipped text, so it reads its type line alone.
    const addedForest = makeCard({ oracleId: "forest", name: "Forest", typeLine: "Basic Land — Forest", role: "land", cmc: 0, quantity: 2 });
    const cell = (c: string) => document.querySelector(`[data-color-row="${c}"]`)!.getAttribute("aria-label");
    renderDecklist([dual, spell, rampOwned], stats);
    fireEvent.click(screen.getByRole("tab", { name: deckStatsCopy.segment.aria }));
    expect(cell("G")).toBe("Green, 3 pips, 75 percent; 1 source, 33 percent");
    expect(cell("U")).toBe("Blue, 1 pip, 25 percent; 1 source, 33 percent");
    expect(cell("C")).toBe("Colorless, 0 pips, 0 percent; 1 source, 0 lands and 1 other, 33 percent");
    expect(document.querySelector('[data-color-row="C"] [data-segment=nonland]')).not.toBeNull();
    cleanup();

    renderDecklist([dual, spell, addedForest], stats);
    fireEvent.click(screen.getByRole("tab", { name: deckStatsCopy.segment.aria }));
    expect(cell("G")).toBe("Green, 3 pips, 75 percent; 3 sources, 75 percent");
    expect(document.querySelector("[data-segment=nonland]")).toBeNull();
  });

  it("keeps the Colors card a shell when no land text was shipped", () => {
    renderDecklist([rampOwned], { filter: "all", statsData: { commanders: [], lands: null, sources: {} } });
    fireEvent.click(screen.getByRole("tab", { name: deckStatsCopy.segment.aria }));
    expect(document.querySelector("[data-colors-rows]")).toBeNull();
  });

  it("keeps the Colors card a shell when the non-land source read failed", () => {
    renderDecklist([rampOwned], { filter: "all", statsData: { commanders: [], lands: {}, sources: null } });
    fireEvent.click(screen.getByRole("tab", { name: deckStatsCopy.segment.aria }));
    expect(document.querySelector("[data-colors-rows]")).toBeNull();
  });

  it("draws the Money card from the Shopping basket, so its to-buy is the pill's basket (a longer list draws a larger one)", () => {
    const NOW = new Date("2026-10-05T09:00:00.000Z");
    const p = (cents: number) => ({ cents, foilCents: null, etchedCents: null, asOf: NOW });
    const stats = { filter: "all" as const, newestAsOf: NOW, statsData: { commanders: [] } };
    const own = makeCard({ oracleId: "own", name: "Own", owned: true, price: p(1000) } as never);
    const buy = makeCard({ oracleId: "buy", name: "Buy", owned: false, price: p(2500) } as never);
    const forest = makeCard({ ...basicLand, quantity: 10, price: p(5) } as never);
    renderDecklist([own, buy, forest], stats);
    fireEvent.click(screen.getByRole("tab", { name: deckStatsCopy.segment.aria }));
    const money = () => document.querySelector('[data-stats-card="money"]')!;
    expect(money()).toHaveTextContent("$35.00");
    expect(money()).toHaveTextContent("1 copy, plus 10 basics");
    expect(money().querySelector('[data-money-figure="TO BUY"]')).toHaveTextContent("$25.00");
    expect(money().querySelectorAll('[data-money-square="toBuy"]')).toHaveLength(1);
    expect(money().querySelectorAll('[data-money-square="basic"]')).toHaveLength(10);
    cleanup();

    const another = makeCard({ oracleId: "buy2", name: "Buy 2", owned: false, price: p(400) } as never);
    renderDecklist([own, buy, another, forest], stats);
    fireEvent.click(screen.getByRole("tab", { name: deckStatsCopy.segment.aria }));
    expect(money().querySelector('[data-money-figure="TO BUY"]')).toHaveTextContent("$29.00");
    expect(money().querySelectorAll('[data-money-square="toBuy"]')).toHaveLength(2);
  });

  it("opens Shopping from the Money card's link", () => {
    const NOW = new Date("2026-10-05T09:00:00.000Z");
    const buy = makeCard({ oracleId: "buy", name: "Buy", owned: false, price: { cents: 2500, foilCents: null, etchedCents: null, asOf: NOW } } as never);
    renderDecklist([buy], { filter: "all", newestAsOf: NOW, statsData: { commanders: [] } });
    fireEvent.click(screen.getByRole("tab", { name: deckStatsCopy.segment.aria }));
    fireEvent.click(document.querySelector("[data-money-shop]")!);
    // The control returns to the list body; the filter itself is the page's to hold.
    expect(document.querySelector("[data-deck-stats]")).toBeNull();
  });

  it("returns to the list when All is pressed from Stats", () => {
    renderDecklist([rampOwned], { filter: "all" });
    fireEvent.click(screen.getByRole("tab", { name: deckStatsCopy.segment.aria }));
    fireEvent.click(screen.getByRole("tab", { name: /^All\b/ }));

    expect(document.querySelector("[data-deck-stats]")).toBeNull();
  });
});

describe("the Tokens group is mounted at the foot of Your deck", () => {
  const read: DeckTokensRead = {
    status: "ok", read: true, makerCount: 2, newestPriceAsOf: null,
    tokens: [{
      oracleId: "t-food", name: "Food", typeLine: "Token Artifact — Food", colors: [], power: null, toughness: null,
      oracleText: null, makers: [{ oracleId: "sol-ring", name: "Sol Ring", imageUri: null }], state: "not", source: null,
      joined: false, picture: null, printingPick: null, price: null,
    }],
  };

  it("draws after every card group under All, in both groupings", () => {
    for (const grouping of ["type", "role"] as const) {
      renderDecklist([rampOwned, drawOwned], { filter: "all", grouping, tokens: read });
      const heading = screen.getByRole("heading", { name: "Tokens · 1" });
      // Both cards' rows come first in the document, whichever group they landed in.
      for (const name of ["Sol Ring", "Rhystic Study"]) {
        const row = screen.getAllByText(name)[0];
        expect(row.compareDocumentPosition(heading) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      }
      cleanup();
    }
  });

  it("is absent without the provider (the switch off)", () => {
    renderDecklist([rampOwned], { filter: "all" });
    expect(screen.queryByRole("heading", { name: /Tokens/ })).toBeNull();
  });

  it("draws no JOINED-token group on the Shopping filter when nothing is joined, and the deck group is not repeated there", () => {
    renderDecklist([rampUnowned], { filter: "shopping", tokens: read });
    expect(screen.queryByRole("heading", { name: /Tokens/ })).toBeNull();
    expect(screen.queryByText(/not in the deck’s count/)).toBeNull();
  });

  it("draws the joined tokens last on Shopping, after the card rows, and leaves the Shopping pill the cards'", () => {
    const joined: DeckTokensRead = {
      ...read,
      tokens: read.status === "ok" ? read.tokens.map((t) => ({ ...t, joined: true })) : [],
    };
    renderDecklist([rampUnowned], { filter: "shopping" });
    const pillWithout = screen.getByRole("tab", { name: /^Shopping/ }).textContent;
    cleanup();
    renderDecklist([rampUnowned], { filter: "shopping", tokens: joined });
    expect(screen.getByText("1 · not in the deck’s count")).toBeTruthy();
    expect(screen.getByText("Food")).toBeTruthy();
    const card = screen.getAllByText("Arcane Signet")[0];
    expect(card.compareDocumentPosition(screen.getByText("Food")) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // A token never moves the deck's own count.
    expect(screen.getByRole("tab", { name: /^Shopping/ }).textContent).toBe(pillWithout);
  });

  it("draws the joined tokens on a deck with no card left to buy", () => {
    const joined: DeckTokensRead = {
      ...read,
      tokens: read.status === "ok" ? read.tokens.map((t) => ({ ...t, joined: true })) : [],
    };
    renderDecklist([rampOwned], { filter: "shopping", tokens: joined });
    expect(screen.getByText(recommendationsCopy.shopping.emptyUncovered)).toBeTruthy();
    expect(screen.getByText("Food")).toBeTruthy();
  });
});
