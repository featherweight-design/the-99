"use client";
// Two steps. Buy only what's missing is a deck's own Shopping rows (`DecklistRow` in its Shopping form, dearest first, the
// commanders in a group of their own) under the same key the deck page draws, with "Before you buy" standing open under the rows
// (`demo-buy-ways.tsx`): a friend's spare and cheaper cards for the row pressed, live and in memory. Which deck needs it most? is the card
// itself (`demo-fits-card.tsx`) beside the card view's drawing half, on the card the fixture shares between decks, from its stored read and its free list. The read's own press is not
// here: nothing is asked of a model, and every row's Add and Swap in is held (disabled) as in a read-only view.

import { Fragment, createContext, useContext, useEffect, useId, useMemo, useRef, useState, type ComponentProps } from "react";

import { FitsViewDrawing, type FitsViewList } from "../../cards/fits-view-drawing";
import { DecklistGroupHeader } from "../../decks/decklist-group-header";
import { DecklistRow } from "../../decks/decklist-row";
import { DeckRowWiringProvider, INERT_ROW_WIRING, type DeckRowWiring } from "../../decks/deck-row-wiring";
import { KEY_BOX } from "../../decks/mark-key";
import { buildMarkKeyEntries } from "../../decks/mark-key-entries";
import { ShoppingKey } from "../../decks/shopping-key";
import { SwapReceiptLine } from "../../decks/swap-receipt-line";
import type { RequestsCtx } from "../../social/friend-spare-rows";
import { OtherWaysFace } from "../../social/other-ways-face";
import { SparesContext, cardMark, markWhy, usePageSpares } from "../../social/spare-key-item";
import { TOUCH_HIT } from "../../ui/touch-hit";
import { groupByCardType, type DeckDetailCard } from "../../../lib/decks/grouping";
import { deckCardComparator } from "../../../lib/decks/sort-cards";
import { DEFAULT_DECK_SORT } from "../../../lib/decks/sort-memory";
import { isShoppingCard, shoppingCopies } from "../../../lib/decks/shopping";
import { recommendationsCopy } from "../../../lib/copy/recommendations";
import type { Allowance } from "../../../lib/model/allowance-rule";
import { spareCopy } from "../../../lib/copy/social";
import { swapToolsCopy } from "../../../lib/copy/swap-tools";
import { SPARE_REQUEST_DAYS } from "../../../lib/social/spare-request-rules";
import { demoSparesOf } from "../../../lib/social/demo-friends";
import type { AskStateLine } from "../../../lib/social/spare-requests";
import { SwapToolsProvider, useSwapTools, type SwapReceipt } from "../../../lib/swaps/context";
import type { StandInRow } from "../../../lib/swaps/sheet-model";
import { reveal } from "../../../lib/ui/reveal";
import type { DemoBuyWays } from "../../../lib/demo/project-buy-ways";
import type { DemoDeck } from "../../../lib/demo/project-decks";
import type { Projected } from "../../../lib/demo/projected";
import { DemoBuySheet } from "./demo-buy-ways";
import type { DemoDeckRole } from "./demo-detail";
import { DemoFitsCard } from "./demo-fits-card";
import { DemoDeckScope, usePressedOpener } from "./demo-providers";
import { DemoHead } from "./demo-tabs";

/** The credits the read's drawing is handed: one fixed allowance, never drawn over a stored read (no press is offered). */
const DEMO_ALLOWANCE: Allowance = { used: 0, limit: 1, reopensAt: null, nextAt: null };

const noop = () => {};

/** The deck whose Shopping list the demo draws: the one the step before topped off, else the first of the others with a card to buy. */
export function shoppingDeckOf(data: Projected): DemoDeck | null {
  return [data.decks.under, data.decks.played, data.decks.over].find((d) => d.cards.some(isShoppingCard) || d.commanderShopping.length > 0) ?? null;
}

const NO_IDS: ReadonlySet<string> = new Set();

/** The row's press, as the app draws it (`OtherWaysFace`), over the demo's own sheet: only a card the sheet can open on has one. */
function DemoOtherWays({ card, openStandIns, standInAria, limitFigure, className = "", oneLine }: ComponentProps<DeckRowWiring["OtherWaysPress"]>) {
  const ctx = usePageSpares();
  const sheet = useContext(SheetContext);
  if (!sheet?.ways.has(card.oracleId) || !openStandIns) return null;
  const spare = ctx?.byCard.has(card.oracleId) ?? false;
  const why = ctx?.requests ? markWhy(ctx.requests.asksFor(card.oracleId)) : null;
  const base = spare ? spareCopy.pressBothAria(card.name, limitFigure) : standInAria;
  return (
    <button
      type="button"
      data-testid="other-ways"
      aria-label={why ? spareCopy.request.markAria(base, why) : base}
      data-oracle-id={card.oracleId}
      aria-expanded={sheet.openId === card.oracleId}
      aria-controls={sheet.id}
      onClick={() => {
        openStandIns();
        sheet.onPress();
      }}
      className={`flex flex-none cursor-pointer items-center justify-center border-0 bg-transparent p-0 ${TOUCH_HIT} ${className}`}
    >
      <OtherWaysFace swap spare={spare} mark={cardMark(ctx?.requests?.asksFor(card.oracleId) ?? [])} oneLine={oneLine} />
    </button>
  );
}

/** The cards the sheet can open on, the one it stands open on, its element, and a press on a row. */
const SheetContext = createContext<{ ways: ReadonlySet<string>; openId: string | undefined; id: string; onPress: () => void } | null>(null);
/** The app's rows with the demo's one live press: every write stays inert (`INERT_ROW_WIRING`). */
const BUY_WIRING: DeckRowWiring = { ...INERT_ROW_WIRING, OtherWaysPress: DemoOtherWays };

/** The deck's Shopping list, with a friend's spare and cheaper cards on the rows over the limit, as the deck page mounts them. */
function DemoShopping({ deck, ways }: { deck: DemoDeck; ways: DemoBuyWays }) {
  const byCard = useMemo(() => demoSparesOf(deck.cards.filter((c) => isShoppingCard(c) && Object.hasOwn(ways.cards, c.oracleId))), [deck, ways]);
  const [asks, setAsks] = useState<readonly AskStateLine[]>([]);
  const spares = useMemo<ComponentProps<typeof SparesContext.Provider>["value"]>(() => {
    const requests: RequestsCtx = {
      asksFor: (oracleId) => asks.filter((a) => a.oracleId === oracleId),
      // In memory: nobody is asked, and the row reads Requested as the app's does.
      ask: async ({ friend, oracleId }) => {
        setAsks((now) => [{ id: `${friend.publicId}-${oracleId}`, oracleId, holder: friend, state: "open", daysLeft: SPARE_REQUEST_DAYS, createdAt: "", answeredAt: null }, ...now]);
        return true;
      },
    };
    return { byCard, seen: byCard, opened: null, open: noop, close: noop, newestAsOf: deck.newestAsOf, requests, loaded: NO_IDS, failed: NO_IDS, retry: noop };
  }, [asks, byCard, deck.newestAsOf]);
  return (
    <SwapToolsProvider deckId={deck.id} deckName={deck.deckName} storedLimitCents={null}>
      <SparesContext.Provider value={spares}>
        <DeckRowWiringProvider value={BUY_WIRING}>
          <ShoppingList deck={deck} ways={ways} />
        </DeckRowWiringProvider>
      </SparesContext.Provider>
    </SwapToolsProvider>
  );
}

function ShoppingList({ deck, ways }: { deck: DemoDeck; ways: DemoBuyWays }) {
  const tools = useSwapTools()!;
  const spares = usePageSpares()!;
  const sheetId = useId();
  const sheetRef = useRef<HTMLDivElement>(null);
  const sort = DEFAULT_DECK_SORT.shopping;
  const compare = deckCardComparator(sort.key, sort.direction, deck.newestAsOf);
  const taken = new Map(tools.receipts.map((r) => [r.cutOracleId, r]));
  const listed = deck.cards.filter(isShoppingCard);
  const buying = listed.filter((c) => !taken.has(c.oracleId));
  const key = buildMarkKeyEntries({ cards: deck.cards, filter: "shopping", inCardView: false, commanderRows: deck.commanderShopping });
  const sections = [
    ...(deck.commanderShopping.length > 0
      ? [{ label: recommendationsCopy.shopping.commanderGroupLabel(deck.commanderShopping.length), cards: deck.commanderShopping.slice().sort(compare) }]
      : []),
    // The receipt holds its row's place, so a section keeps its cards in the order it opened with.
    ...groupByCardType(listed, compare).map(([label, cards]) => ({ label, cards })),
  ];
  // The sheet stands open from the start on the row nearest it with both a friend's spare and cheaper cards, so neither waits for a press.
  const openable = Object.keys(ways.cards).filter((id) => listed.some((c) => c.oracleId === id));
  const openId = tools.standIns?.oracleId ?? openable.findLast((id) => spares.byCard.has(id)) ?? openable[0];
  const open = listed.find((c) => c.oracleId === openId);
  /** In the section the open card is in, the last row the sheet can open on. */
  const lastWithWays = (cards: readonly DeckDetailCard[]) => (open && cards.includes(open) ? cards.findLast((c) => Object.hasOwn(ways.cards, c.oracleId)) : undefined);
  // A press on a row brings its sheet into view, a second press on the same row too; standing open on arrival, it moves nothing.
  const [presses, setPresses] = useState(0);
  useEffect(() => {
    if (presses > 0 && sheetRef.current) return reveal(sheetRef.current, "nearest");
  }, [presses]);
  const sheets = useMemo(() => ({ ways: new Set(Object.keys(ways.cards)), openId, id: sheetId, onPress: () => setPresses((n) => n + 1) }), [ways, openId, sheetId]);
  // Take and Undo swap each take away the button pressed, so focus lands on what replaced it, as the app's sheet lands it.
  const listRef = useRef<HTMLDivElement>(null);
  const landOn = useRef<(() => HTMLElement | null | undefined) | null>(null);
  useEffect(() => {
    const target = landOn.current;
    landOn.current = null;
    const active = document.activeElement;
    if (!target || (active && active !== document.body && active.isConnected)) return;
    target()?.focus({ preventScroll: true });
  }, [tools.receipts]);
  const take = (card: DeckDetailCard, row: StandInRow) => {
    landOn.current = () => sheetRef.current?.querySelector<HTMLElement>("[data-testid=stand-in-taken]");
    tools.addReceipt({ swapId: `demo-${card.oracleId}`, deckId: deck.id, cutOracleId: card.oracleId, cut: card.name, add: row.name, cutCard: card, free: row.free, cutLeft: 0 });
    tools.announce(swapToolsCopy.announce.taken(card.name, row.name));
  };
  const undo = (receipt: SwapReceipt, from: "sheet" | "list") => {
    landOn.current = () =>
      from === "list"
        ? listRef.current?.querySelector<HTMLElement>(`[data-testid=other-ways][data-oracle-id="${receipt.cutOracleId}"]`)
        : [...(sheetRef.current?.querySelectorAll<HTMLElement>("button") ?? [])].find((b) => b.getAttribute("aria-label") === swapToolsCopy.sheet.takeAria(receipt.add, receipt.cut));
    tools.dropReceipt(receipt.swapId);
    tools.announce(swapToolsCopy.announce.undone(receipt.cut, receipt.add));
  };
  return (
    <SheetContext.Provider value={sheets}>
      <div ref={listRef} data-testid="demo-shopping">
        <DemoHead deckName={deck.deckName} />
        <div className={`${KEY_BOX} mb-[14px]`}>
          <ShoppingKey shoppingCount={shoppingCopies(buying)} rowMarks={key} />
        </div>
        {sections.map(({ label, cards }) => (
          <div key={label} className="mb-[16px] md:mb-[20px]">
            <DecklistGroupHeader label={label} count={shoppingCopies(cards.filter((c) => !taken.has(c.oracleId)))} />
            <div className="flex flex-col gap-[3px] md:grid md:gap-x-[20px] md:gap-y-[4px]" style={{ gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr)" }}>
              {cards.map((card) => {
                const receipt = taken.get(card.oracleId);
                return (
                  <Fragment key={card.oracleId}>
                    {receipt ? (
                      <SwapReceiptLine receipt={receipt} onUndo={() => undo(receipt, "list")} />
                    ) : (
                      <DecklistRow deckId={deck.id} card={card} siblings={deck.siblings} newestAsOf={deck.newestAsOf} inShopping hideRemove />
                    )}
                    {/* The app opens this over the list; here it stands under the rows that open it, dearest first, before the ones that need no
                        help, so a phone meets it in the first screens. */}
                    {open && card === lastWithWays(cards) ? (
                      <div ref={sheetRef} id={sheetId} className="col-span-full my-[10px]">
                        <DemoBuySheet
                          key={open.oracleId}
                          card={open}
                          way={ways.cards[open.oracleId]}
                          spares={spares.byCard.get(open.oracleId) ?? []}
                          requests={spares.requests!}
                          newestAsOf={deck.newestAsOf}
                          listAsOf={ways.newestAsOf}
                          taken={ways.cards[open.oracleId].picks.find((r) => r.name === taken.get(open.oracleId)?.add)?.oracleId ?? null}
                          onTake={(row) => take(open, row)}
                          onUndo={() => undo(taken.get(open.oracleId)!, "sheet")}
                        />
                      </div>
                    ) : null}
                  </Fragment>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </SheetContext.Provider>
  );
}

export function StepWhich({ data, onOpenCard }: { data: Projected; onOpenCard: (oracleId: string, opener: HTMLElement | null) => void }) {
  const press = usePressedOpener(onOpenCard);
  const fits = data.fits;
  // The read as it stood when it was made: the fixture's decks were edited after it, which the app would answer with Run again, a press the demo has not got.
  const stored = fits.panel?.view.stored;
  // A read made before a read had one cut (`IncludedCut`) named one on each deck: the first is drawn as the cut found, with no reason, since none was written.
  const old = stored?.picks.find((p) => p.cut);
  const cut = stored?.cut ?? (old?.cut ? { deckId: old.deckId, state: "found" as const, oracleId: old.cut, reason: "" } : null);
  const view = fits.panel && stored ? { ...fits.panel.view, stored: { ...stored, cut, changed: [], setChanged: false, current: true } } : fits.panel?.view;
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [foldOpen, setFoldOpen] = useState(false);
  const read = fits.list.read;
  const list: FitsViewList = {
    read,
    shown: read?.fits ?? [],
    holds: read?.holds ?? [],
    role: read?.card.role ?? "other",
    loadState: "ready",
    busy: null,
    refused: null,
    noteFor: () => null,
  };
  return (
    <div data-testid="demo-which" onClickCapture={press.capture} className="@container overflow-hidden rounded-[10px] border border-solid border-[color:var(--border)]">
      <div className="flex flex-col @min-[640px]:flex-row">
      <DemoFitsCard name={fits.name} shown={fits.shown} onOpen={() => press.open(fits.card.oracleId)} />
      <div className="min-w-0 flex-1">
      <FitsViewDrawing
        card={fits.card}
        name={fits.name}
        owned={fits.owned}
        freeNow={fits.freeNow}
        countsKnown={fits.countsKnown}
        panel={fits.panel && view ? { ...fits.panel, view, planSources: {}, allowance: DEMO_ALLOWANCE } : null}
        list={list}
        running={null}
        now={0}
        runCount={null}
        pressFailed={false}
        tooBigFor={null}
        fresh={null}
        foldOpen={foldOpen}
        // Every row's write is held: this view reads, and nothing it draws adds a card to anything.
        busy
        writing={false}
        refused={null}
        actFor={() => null}
        announced=""
        bodyReady
        restored
        leaving={false}
        headingRef={headingRef}
        onBack={noop}
        onOpenCard={press.open}
        onPress={noop}
        onToggleFold={() => setFoldOpen((o) => !o)}
        onRetryList={noop}
        onSwap={noop}
        onFindCut={noop}
        cardImage={fits.shown.imageUri}
        onAddRead={noop}
        onAddFree={noop}
        onMaybe={noop}
        // A deck's name is the visitor's to open only when it is theirs: here it is text.
        inert
      />
      </div>
      </div>
    </div>
  );
}

/** Which of the fixture's three decks `deck` is, so a card pressed on its Shopping list carries that deck's role (`detailFor` lays that deck's own combos over the card it opens). */
export function deckRoleOf(data: Projected, deck: DemoDeck): DemoDeckRole {
  return deck === data.decks.played ? "played" : deck === data.decks.over ? "over" : "under";
}

export function StepBuy({ data }: { data: Projected }) {
  const deck = shoppingDeckOf(data);
  return <div data-testid="demo-buy">{deck ? <DemoDeckScope role={deckRoleOf(data, deck)}><DemoShopping deck={deck} ways={data.buyWays} /></DemoDeckScope> : null}</div>;
}
