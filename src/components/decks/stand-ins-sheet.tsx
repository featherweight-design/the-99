"use client";

/**
 * The stand-ins sheet (swap tools, PR 4a): cheaper cards that do the job of one Shopping row, opened
 * by the row's ⇄. `ModalChrome` at 640 (audit F7); the body is `sheetModel`'s, drawn as-is.
 *
 * The list is read when the sheet opens, not shipped with the page: the gather is several queries
 * per card and most rows are never pressed. The head draws at once from the row the reader tapped,
 * and the list arrives under it.
 *
 * Take is PR 4b's: a press that swaps needs its receipt, its refusal and its undo, and a Take drawn
 * without them would be a control that does nothing. The row's grid keeps its first two columns.
 */
import { captureClientError } from "../../lib/sentry/capture-client";
import { useCallback, useEffect, useRef, useState } from "react";

import { printedFaceName } from "../../lib/collection/browse";
import { swapToolsCopy } from "../../lib/copy/swap-tools";
import { CopyLines } from "../copy-lines";
import { useStoreInfo } from "../stores/store-provider";
import type { DeckDetailCard } from "../../lib/decks/grouping";
import { provenanceForm } from "../../lib/decks/price";
import { loadStandInsAction, takeStandInAction, undoSwapAction } from "../../lib/swaps/actions";
import { useSwapTools } from "../../lib/swaps/context";
import type { StandInsRead } from "../../lib/swaps/gather";
import { dropReads, keptRead, readAgain } from "../../lib/session/session-reads";
import { formatLimit, isOverLimit } from "../../lib/swaps/limit";
import { loadingStatus, sheetModel, type SheetGroup, type SheetRow } from "../../lib/swaps/sheet-model";
import { CardDetailTrigger, useCardDetailActions, type SheetFooter } from "../cards/card-detail-provider";
import { Crown } from "../ui/crown";
import { SheetLoading } from "../ui/sheet-loading";
import { HoverPreviewProvider } from "./hover-preview";
import { BuyTag } from "./buy-tag";
import { ModalChrome } from "./receipt-modal";
import { APPLY, PricePlate, ReplacingLine, StandInGroup, StandInRow, TakenRow, Thumb, groupTotal, shownRows, type RowTake } from "./stand-in-rows";
import { FriendSpareSection, useCardSpares } from "../social/friend-spares";
import { spareCopy } from "../../lib/copy/social";
import { landOnReceipt } from "./swap-receipt";
import { ArrivalOrder } from "../ui/arrival-queue";
import { cardSheetCopy } from "../../lib/copy/card-carousel";

// The rows are drawn in `stand-in-rows.tsx`; re-exported so existing imports keep working.
export { ReplacingLine, StandInGroup, StandInRow, PricePlate, Thumb, shownRows, type RowTake };

const copy = swapToolsCopy.sheet;

type Load = { state: "loading" } | { state: "failed" } | { state: "ready"; read: StandInsRead };

const standInsKey = (deckId: string, oracleId: string) => `stand-ins:${deckId}:${oracleId}`;

export function StandInsSheet({
  card,
  newestAsOf,
  onClose,
  fromCard = false,
}: {
  /** The Shopping row pressed. Its name and price draw the head before the list arrives. */
  card: DeckDetailCard;
  newestAsOf: Date | null;
  onClose: () => void;
  /** Opened from the card modal's door: the sheet sits over that card, and its close goes back to it. */
  fromCard?: boolean;
}) {
  const tools = useSwapTools();
  const store = useStoreInfo();
  const { close: closeCard } = useCardDetailActions();
  const deckId = tools?.deckId;
  // Opened for this card before this session, it draws that list at once and reads it again behind it.
  const key = standInsKey(deckId ?? "", card.oracleId);
  const [load, setLoad] = useState<Load>(() => {
    const kept = keptRead<StandInsRead>(key);
    return kept ? { state: "ready", read: kept } : { state: "loading" };
  });
  // Friends' spares of this card (Social R2 PR 8a), read beside the stand-ins.
  const spareRead = useCardSpares(card.oracleId);

  // Whether the list in hand is every stand-in (`Show all` asked for it) or the capped first read. A ref
  // so a re-read after a refusal reads back the same size of list the reader was looking at.
  const full = useRef(false);
  const fetchList = useCallback(() => {
    if (!deckId) return;
    const read = () => loadStandInsAction(deckId, card.oracleId, full.current);
    // Only the capped first read is kept: the whole list is asked for by its own press.
    (full.current ? read() : readAgain(key, read))
      // An answer with no list (the card left the deck) replaces a kept one; only a read that never answered leaves it standing.
      .then((r) => setLoad(r ? { state: "ready", read: r } : { state: "failed" }))
      .catch((e) => { captureClientError("standins.load", e); setLoad((now) => (now.state === "ready" ? now : { state: "failed" })); });
  }, [deckId, card.oracleId, key]);

  // Expanded groups, by heading. Held here rather than in each group, because the stacked card's
  // Prev/Next pages the rows the sheet is showing and has to know which groups are open.
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set());
  const [fetchingAll, setFetchingAll] = useState(false);
  const toggleGroup = (group: SheetGroup) => {
    const open = (on: boolean) => setExpanded((prev) => {
      const next = new Set(prev);
      if (on) next.add(group.heading); else next.delete(group.heading);
      return next;
    });
    if (expanded.has(group.heading)) return open(false);
    if (group.rows.length >= groupTotal(group)) return open(true);
    // The first read was capped: fetch the whole list, then open. A failed fetch leaves the group
    // collapsed under its true count rather than opening it on a silent partial list.
    if (!deckId) return;
    setFetchingAll(true);
    loadStandInsAction(deckId, card.oracleId, true)
      .then((r) => {
        if (!r) return;
        full.current = true;
        setLoad({ state: "ready", read: r });
        open(true);
      })
      .catch((e) => { captureClientError("standins.load-all", e); })
      .finally(() => setFetchingAll(false));
  };

  // The sheet opens loading, so the first read needs no state change of its own.
  useEffect(fetchList, [fetchList]);
  const retry = () => {
    setLoad({ state: "loading" });
    setRefused(null);
    fetchList();
  };

  // One take per sheet (R2): once one lands the other rows put Take away until it is undone.
  const [taking, setTaking] = useState<string | null>(null);
  const [taken, setTaken] = useState<{ addId: string; add: string; swapId: string } | null>(null);
  const [refused, setRefused] = useState<{ addId: string; reason: string } | null>(null);
  const [failedTake, setFailedTake] = useState<string | null>(null);
  const [undoing, setUndoing] = useState(false);
  const [undoFailed, setUndoFailed] = useState(false);
  // A ref, not the `taking` state: two presses in one frame both read the state before either
  // render lands, and each would start its own swap.
  const inFlight = useRef(false);

  // Closed after a take from a Shopping row, the sheet lands on the receipt the take left, as the card's
  // door does (close-out ruling 2): the row that opened it left the list, so the dialog's focus return
  // has nowhere to go and dropped to the page, thousands of pixels above the receipt. From the card's
  // door the sheet closes back onto the card, which does this itself when it closes.
  const takenSwap = useRef<string | null>(null);
  useEffect(() => {
    takenSwap.current = fromCard ? null : taken?.swapId ?? null;
  });
  // Whether the sheet is still up: a take the reader closed the sheet on lands after this has unmounted.
  const mounted = useRef(true);
  // FOCUS AFTER A TAKE. The take replaces the row the reader pressed in, whether they pressed its
  // Take or a stacked card's (whose close hands focus back to that row's name), so the focused
  // control leaves the document and focus falls to <body>. It lands on the taken row instead, or on
  // the sheet's heading where no row stands.
  const takenRowRef = useRef<HTMLDivElement | null>(null);
  const sheetBodyRef = useRef<HTMLDivElement | null>(null);
  // Undo is the same move backwards: the taken row, and its focused Undo, give way to the row's own
  // Take again, so focus lands there (pre-open review).
  const lastTaken = useRef<{ add: string } | null>(null);
  useEffect(() => {
    const undone = !taken ? lastTaken.current : null;
    lastTaken.current = taken ? { add: taken.add } : null;
    const active = document.activeElement;
    if (active && active !== document.body && active.isConnected) return;
    const heading = sheetBodyRef.current?.closest('[role="dialog"]')?.querySelector<HTMLElement>("h2");
    if (taken) {
      (takenRowRef.current ?? heading)?.focus();
      return;
    }
    if (!undone) return;
    const label = copy.takeAria(undone.add, printedFaceName(card));
    const back = [...(sheetBodyRef.current?.querySelectorAll<HTMLElement>("button[aria-label]") ?? [])]
      .find((b) => b.getAttribute("aria-label") === label);
    (back ?? heading)?.focus();
  }, [taken, card]);
  useEffect(() => () => {
    mounted.current = false;
    if (takenSwap.current) landOnReceipt(takenSwap.current);
  }, []);

  if (!tools) return null;
  const model = load.state === "ready" ? sheetModel(load.read) : null;
  const spares = spareRead === "loading" ? [] : spareRead;
  const hasSpares = spares.length > 0;
  // The title waits for both reads (plan, "Stand-ins modal"), so it never names one thing and then another:
  // `Before you buy` with spares and stand-ins, `Friends with a spare` with spares alone (a failed stand-ins read
  // included), and the shipped title otherwise.
  const settled = spareRead !== "loading" && load.state !== "loading";
  // The body waits with the title: until both reads are in it holds the loading block, so neither answer draws
  // and then has the other land above or beside it.
  const shown = settled ? model : null;
  const title = !settled ? ""
    : hasSpares ? (model && model.groups.length > 0 ? spareCopy.modalTitleBoth : spareCopy.modalTitleSpares)
    : copy.title;
  const over = isOverLimit(card.price, newestAsOf, tools.limitCents);
  const status = loadingStatus(card.role);
  const name = printedFaceName(card);

  const take = async (row: SheetRow) => {
    if (inFlight.current) return;
    inFlight.current = true;
    setTaking(row.oracleId);
    setRefused(null);
    setFailedTake(null);
    try {
      const result = await takeStandInAction(tools.deckId, card.oracleId, row.oracleId);
      if (result.ok) {
        // The deck changed: every list read for it is read afresh.
        dropReads(standInsKey(tools.deckId, ""));
        setTaken({ addId: row.oracleId, add: row.name, swapId: result.swapId });
        tools.addReceipt({
          swapId: result.swapId, deckId: tools.deckId, cutOracleId: card.oracleId, cut: name, add: row.name,
          cutCard: card,
          free: result.addWasFree, cutLeft: result.cutLeft,
        });
        tools.announce(swapToolsCopy.announce.taken(name, row.name));
        // Closed while the take was in flight: the unmount found no swap to land on, so the take does.
        if (!mounted.current && !fromCard) landOnReceipt(result.swapId);
      } else {
        setRefused({ addId: row.oracleId, reason: result.reason });
      }
    } catch (e) {
      captureClientError("standins.take", e);
      setFailedTake(row.oracleId);
    } finally {
      inFlight.current = false;
      setTaking(null);
    }
  };


  const undo = async () => {
    if (!taken) return;
    setUndoing(true);
    setUndoFailed(false);
    try {
      const { ok } = await undoSwapAction(taken.swapId);
      if (ok) {
        dropReads(standInsKey(tools.deckId, ""));
        tools.dropReceipt(taken.swapId);
        tools.announce(swapToolsCopy.announce.undone(name, taken.add));
        setTaken(null);
      } else {
        setUndoFailed(true);
      }
    } catch (e) {
      captureClientError("standins.undo", e);
      setUndoFailed(true);
    } finally {
      setUndoing(false);
    }
  };

  const rowTake = (row: SheetRow): RowTake => ({
    onTake: taken ? null : () => void take(row),
    taking: taking === row.oracleId,
    busy: taking !== null,
    cut: name,
    error: failedTake === row.oracleId ? copy.takeFailed : null,
    refused: refused?.addId === row.oracleId
      ? {
          // F11: the cause is named only when the swap body reported it.
          body: refused.reason === "cutGone"
            ? copy.refused.body(tools.deckName, name, row.name)
            : copy.refused.bodyPlain(name, row.name),
          onReread: retry,
          onClose: () => setRefused(null),
        }
      : null,
  });
  // The stacked card pages the rows the sheet is SHOWING, in its order across its groups: five of a
  // collapsed group, all of an expanded one (ruling 8). `rows` stays the whole list, for the stack's lookup.
  const keep = taken?.addId ?? null;
  const rows = model?.groups.flatMap((g) => g.rows) ?? [];
  const shownBy = new Map(model?.groups.map((g) => [g.heading, shownRows(g, expanded.has(g.heading), keep)]) ?? []);
  const siblings = [...shownBy.values()].flat().map((r) => ({ oracleId: r.oracleId, name: r.name, imageUri: r.imageUri }));
  const listAsOf = load.state === "ready" ? load.read.newestAsOf : null;

  // A stand-in's card, stacked over the sheet, takes it from where the reader is (§7.3). Nothing for
  // a card that is not one of the list's, and nothing once a take has landed.
  const stackFooter: SheetFooter = (oracleId, layout, priced) => {
    const row = rows.find((r) => r.oracleId === oracleId);
    if (!row || taken) return null;
    const press = () => {
      closeCard();
      void take(row);
    };
    const where = swapToolsCopy.modal.inPlaceOf(name, tools.deckName);
    const takeLabel = swapToolsCopy.modal.take(row.name);
    if (layout === "row") {
      return (
        <span data-testid="stand-in-footer" className="flex flex-1 min-w-0 items-center gap-[12px]">
          <span className="flex-1 min-w-0 font-mono text-[10.5px]" style={{ color: "var(--fg-muted)" }}>{where}</span>
          <PricePlate row={row} newestAsOf={listAsOf} />
          <button type="button" onClick={press} aria-label={copy.takeAria(row.name, name)} className={APPLY}>
            {copy.take}
          </button>
        </span>
      );
    }
    // THE PHONE (stacked sheets R1, call 9). A buy price plate would repeat the teaser's second line,
    // so it goes, with two exceptions: a FREE row keeps its chip, because that line shows a buy price
    // and nothing else on the phone says the reader already owns a spare copy (pre-open review); and
    // a card whose price line names no figure (a failed read, or `no stock`) keeps the stand-in's
    // (rounds 1 and 2).
    const plate = row.free || priced === false ? <PricePlate row={row} newestAsOf={listAsOf} /> : null;
    if (layout === "teaserNote") {
      return (
        <span data-testid="stand-in-footer" className="flex min-w-0 items-center gap-[8px] font-mono text-[11px]" style={{ color: "var(--fg-muted)" }}>
          <span className="min-w-0 truncate">{where}</span>
          {plate}
        </span>
      );
    }
    if (layout === "teaserAction") {
      return (
        <button
          type="button"
          onClick={press}
          aria-label={copy.takeAria(row.name, name)}
          className="flex h-[34px] min-w-0 items-center rounded-[8px] px-[14px] text-[13.5px] font-medium whitespace-nowrap bg-transparent cursor-pointer text-[color:var(--accent-text)] [border:1px_solid_var(--accent)]"
        >
          <span className="truncate">{takeLabel}</span>
        </button>
      );
    }
    // `foot`: the full sheet, pinned at its foot over the home inset.
    return (
      <div
        data-testid="stand-in-footer"
        className="flex items-center gap-[12px] px-[20px] pt-[10px] pb-[44px] border-t border-[color:var(--border)]"
        style={{ background: "var(--surface-sunken)" }}
      >
        <span className="flex-1 min-w-0 font-mono text-[11px]" style={{ color: "var(--fg-muted)" }}>{where}</span>
        {plate}
        <button
          type="button"
          onClick={press}
          aria-label={copy.takeAria(row.name, name)}
          // Bounded and truncated as the teaser's is: a long name (a `Front // Back` card) must not
          // push the note out or run past the sheet's edge (round 1).
          className="flex h-[44px] min-w-0 max-w-[62%] flex-none items-center rounded-[8px] px-[16px] text-[13.5px] font-medium whitespace-nowrap bg-transparent cursor-pointer text-[color:var(--accent-text)] [border:1px_solid_var(--accent)]"
        >
          <span className="truncate">{takeLabel}</span>
        </button>
      </div>
    );
  };
  const provenance = newestAsOf ? provenanceForm(newestAsOf, new Date()) : null;

  return (
    // Its own preview provider, as the version synopsis has (swap tools v2, item 5): a stand-in row
    // previews its card like a decklist row does, raised above the sheet since it sits in a dialog.
    // It opens under the pointer that pressed its ⇄, often right over a row: a preview waits for a move.
    <HoverPreviewProvider waitForMove>
    <ModalChrome
      title={title}
      closeLabel={hasSpares ? spareCopy.close : copy.closeAria}
      onClose={onClose}
      width={640}
      // Desktop stands at its cap, loading and loaded, so the answer landing never resizes the sheet (Hugh, 2026-10-27).
      stand
      // Fixed: a label that moved when the spares landed would re-register the sheet under an open card.
      backLabel={copy.backLabel}
      backKind={cardSheetCopy.back.kinds.standIns}
      // Named while the title waits, or the dialog would open with no accessible name.
      pendingName={copy.title}
      stackFooter={stackFooter}
      overCard={fromCard ? { name, backAria: copy.backToCardAria(name) } : undefined}
    >
      <div ref={sheetBodyRef} data-testid="stand-ins-sheet" className="flex flex-col gap-[12px] md:gap-[14px] px-[16px] pt-[14px] pb-[24px] md:px-[18px] md:pt-[16px] md:pb-[18px]">
        <section
          className="flex flex-col gap-[6px] px-[13px] pt-[11px] pb-[12px] rounded-[10px] border border-[color:var(--border)]"
          style={{ background: "var(--bg)" }}
        >
          <span className="font-mono text-[9.5px] tracking-[0.12em] uppercase" style={{ color: "var(--fg-faint)" }}>
            {copy.replacing(tools.deckName)}
          </span>
          <ReplacingLine imageUri={card.imageUri ?? (load.state === "ready" ? load.read.original.imageUri : null)}>
            <Thumb imageUri={card.imageUri ?? (load.state === "ready" ? load.read.original.imageUri : null)} side="head" />
            <span aria-hidden="true" className="flex-none w-[7px] h-[7px] rounded-full" style={{ border: "1px dashed var(--fg-faint)" }} />
            <CardDetailTrigger
              oracleId={card.oracleId}
              name={name}
              className="text-left text-[14px] font-semibold bg-transparent border-0 p-0 cursor-pointer"
              style={{ color: "var(--fg)", borderBottom: "1px dotted var(--accent)" }}
            >
              {name}
            </CardDetailTrigger>
            <BuyTag variant="row" price={card.price ?? null} newestAsOf={newestAsOf} />
            {over ? (
              <span className="font-mono text-[10px] whitespace-nowrap" style={{ color: "var(--warning)" }}>
                {swapToolsCopy.row.over(formatLimit(tools.limitCents))}
              </span>
            ) : null}
          </ReplacingLine>
          {model ? (
            <p className="m-0 font-mono text-[10.5px] leading-[1.5]" style={{ color: "var(--fg-muted)" }}><CopyLines lines={model.job} sep=" · " /></p>
          ) : null}
        </section>

        {/* Friends first (O1): the copy a friend could hand over comes before any card to buy instead. */}
        {settled && hasSpares ? <FriendSpareSection spares={spares} card={card} /> : null}

        {!settled ? <SheetLoading heading={copy.loadingHeading} status={status} /> : null}

        {settled && load.state === "failed" ? (
          <div
            role="alert"
            className="flex flex-col items-center text-center px-[20px] pt-[30px] pb-[26px] rounded-[10px] border border-[color:var(--border)]"
            style={{ background: "var(--surface)" }}
          >
            <Crown tone="quiet" />
            <span className="mt-[18px] font-mono text-[9.5px] tracking-[0.12em] uppercase" style={{ color: "var(--critical-fg)" }}>
              {copy.failed.tag}
            </span>
            <h3 className="m-0 mt-[8px] w-full font-display font-bold text-[18px] leading-[1.25] [text-wrap:balance]" style={{ color: "var(--fg)" }}>
              {copy.failed.heading}
            </h3>
            <p className="m-0 mt-[10px] max-w-[420px] text-[13px] leading-[1.55] [text-wrap:pretty]" style={{ color: "var(--fg-body)" }}>
              {copy.failed.body}
            </p>
            <p className="m-0 mt-[8px] max-w-[420px] text-[12.5px] leading-[1.55] [text-wrap:pretty]" style={{ color: "var(--fg-muted)" }}>
              {copy.failed.kept(name)}
            </p>
            <button
              type="button"
              onClick={retry}
              className="mt-[18px] inline-flex items-center justify-center h-[44px] md:h-auto px-[18px] md:px-[16px] md:py-[7px] rounded-[8px] md:rounded-[7px] text-[13px] md:text-[12.5px] leading-none font-semibold bg-transparent cursor-pointer border border-solid border-[color:var(--accent)] text-[color:var(--accent-text)]"
            >
              {copy.retry}
            </button>
          </div>
        ) : null}

        {/* The taken state drops the lead and says why the others are put away. */}
        {taken ? (
          <p className="m-0 text-[12.5px] leading-[1.55] [text-wrap:pretty]" style={{ color: "var(--fg-muted)" }}>{copy.takenNote(name)}</p>
        ) : null}
        {shown?.lead && !taken ? (
          <p className="m-0 text-[12.5px] leading-[1.55] [text-wrap:pretty]" style={{ color: "var(--fg-body)" }}><CopyLines lines={shown.lead} /></p>
        ) : null}

        {/* O2: with a friend's spare in hand, the sentence saying nothing cheaper exists is not drawn. */}
        {shown?.sentence && !hasSpares ? (
          <p className="m-0 pt-[12px] border-t border-[color:var(--border)] text-[13px] leading-[1.6] [text-wrap:pretty]" style={{ color: "var(--fg-body)" }}>
            {shown.sentence}
          </p>
        ) : null}

        <ArrivalOrder>{shown?.groups.map((group) => (
          <StandInGroup
            key={group.heading}
            group={group}
            keep={keep}
            expanded={expanded.has(group.heading)}
            fetching={fetchingAll}
            onToggle={() => toggleGroup(group)}
          >
            {(row) => (
              taken?.addId === row.oracleId ? (
                <TakenRow key={row.oracleId} rowRef={takenRowRef} cut={name} add={row.name} busy={undoing} error={undoFailed ? copy.undoRefused : null} onUndo={() => void undo()} />
              ) : (
                <StandInRow
                  key={row.oracleId}
                  row={row}
                  newestAsOf={load.state === "ready" ? load.read.newestAsOf : null}
                  take={rowTake(row)}
                  siblings={siblings}
                />
              )
            )}
          </StandInGroup>
        ))}</ArrivalOrder>

        {shown?.foot && provenance ? (
          <p className="m-0 font-mono text-[9.5px] leading-[1.5]" style={{ color: "var(--fg-locked)" }}>{copy.foot(store, provenance.when)}</p>
        ) : null}
      </div>
    </ModalChrome>
    </HoverPreviewProvider>
  );
}
