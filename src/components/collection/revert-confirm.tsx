"use client";
// §F, the revert confirmation (collection edit F4 to F7). One dialog for the whole decision: it
// reads what the revert would do today (a dry run of the revert itself, so the confirmation and
// the save are one computation), draws it as Then and Now per row with a reason, and, when the
// revert would leave a committed deck short, swaps its own content for §E rather than opening a
// second dialog. Nothing is written until the one press that says Revert, and a refusal writes
// nothing and says so.

import { captureClientError } from "../../lib/sentry/capture-client";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useDialogA11y } from "../../lib/a11y/dialog";
import { correctionMoveOf, rowDelta } from "../../lib/collection/history-view";
import { inertExemptProps, useInertWhileOpen } from "../../lib/a11y/inert-page";
import {
  previewRevert, revertCollectionEntry, type RevertPreview,
} from "../../app/collection/history-actions";
import type { HistoryRow } from "../../db/schema";
import type { ShortDeck } from "../../lib/collection/write";
import { collectionItemKey, type CollectionItemIdentity } from "../../lib/collection/key";
import { collectionEditCopy } from "../../lib/copy/collection-edit";
import { ShortDeckWarning } from "./short-deck-warning";
import { useSheetDrag } from "../ui/sheet-drag";
import { GRAB_AREA, SheetGrabber } from "../ui/sheet-grabber";
import { SteadyLabel } from "../ui/steady-label";

const c = collectionEditCopy.revert;
const SHOWN = 8;
/** The dialog's body: it takes the height the buttons leave and scrolls inside it. The 4px gutter,
 *  on every side, keeps a focus ring inside it (Show all, last in the body) from being clipped by
 *  the scroll box. */
const SCROLL = "-m-[4px] min-h-0 flex-1 overflow-y-auto p-[4px]";
/** The Then and Now grid every row is drawn on, shared with the rows that stand in for them. */
const ROW = "grid min-h-[40px] grid-cols-[1fr_44px_44px] items-center gap-x-[10px] border-b border-b-[color:var(--border)] py-[6px]";

/** The rows standing in while the read is on the way: the row grid, breathing (`anim-skeleton`). */
function RowsLoading() {
  return (
    <div aria-hidden data-testid="revert-rows-loading" className="anim-skeleton">
      {[1, 0.8, 0.6, 0.4, 0.25].map((opacity) => (
        <div key={opacity} className={ROW} style={{ opacity }}>
          <span className="h-[11px] w-[55%] rounded-[3px] bg-[color:var(--elevated)]" />
          <span className="h-[11px] w-[24px] justify-self-end rounded-[3px] bg-[color:var(--elevated)]" />
          <span className="h-[11px] w-[24px] justify-self-end rounded-[3px] bg-[color:var(--elevated)]" />
        </div>
      ))}
    </div>
  );
}
const qty = (s: { quantity: number } | null | undefined) => s?.quantity ?? 0;

type Line = { key: string; name: string; then: number; now: number; reason: string | null };

/** The state a revert restores besides the count: the printing and the condition. */
const sameDetail = (a: HistoryRow["before"], b: HistoryRow["before"]) =>
  (a?.scryfallId ?? null) === (b?.scryfallId ?? null) && (a?.condition ?? null) === (b?.condition ?? null);

/**
 * Every row the ENTRY changed, as Then (what the revert leaves) and Now (today). A row the revert
 * has nothing to do on stays in the list, reading `Already back`: hiding it would make a partial
 * revert look like a complete one (F5). A row whose count moved since the entry says why.
 */
export function revertLines(p: Pick<RevertPreview, "rows" | "entryRows">): Line[] {
  const keyOf = (r: HistoryRow) => collectionItemKey(r as CollectionItemIdentity);
  const today = new Map(p.rows.map((r) => [keyOf(r), r]));
  // A correction is one line, as in the History list: the row its copies left is not drawn.
  return p.entryRows.filter((e) => !e.movedOut).map((e) => {
    const key = keyOf(e);
    const r = today.get(key);
    if (!r) return { key, name: e.name, then: qty(e.before), now: qty(e.before), reason: c.reasonBack };
    const reason =
      qty(r.before) !== qty(e.after) ? c.reasonSince
      // The copies did not move but the revert still changes the holding: it puts the printing or
      // condition back, which Then and Now (counts) cannot show.
      : qty(r.before) === qty(r.after) && !sameDetail(r.before, r.after) ? c.reasonDetails
      : null;
    return { key, name: e.name, then: qty(r.after), now: qty(r.before), reason };
  });
}

type View =
  | { k: "reading"; notice?: boolean }
  | { k: "ready"; p: RevertPreview; notice: boolean }
  | { k: "warning"; p: RevertPreview; decks: ShortDeck[]; fresh: ReadonlySet<string>; changed: boolean }
  | { k: "refused"; text: string; title: string };

export function RevertConfirm({
  entryId, title, titleShape = "entry", when, onClose, onReverted,
}: {
  entryId: string;
  /** What the entry is called in the list, for the title. */
  title: string;
  /**
   * How the title reads: `Revert “<title>”?` for an entry, `Revert this sync?` for a Sync, which is
   * titled by what it was rather than by its file (collection sync call 7).
   */
  titleShape?: "entry" | "sync";
  /** The entry's time, spelled by the list. */
  when: string;
  onClose: () => void;
  /** The revert committed: the host closes this and refreshes the list. */
  onReverted: () => void;
}) {
  const headingId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const inertHost = useInertWhileOpen(true);
  const closeRef = useRef<HTMLButtonElement>(null);
  const [view, setView] = useState<View>({ k: "reading" });
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  const [attempt, setAttempt] = useState(0);
  // Minted once per decision and reused on a retry, so a revert that did commit applies once.
  const actionId = useRef<string | null>(null);

  useDialogA11y(dialogRef, onClose, { initialFocusRef: closeRef, closeOnEscape: !pending });
  const drag = useSheetDrag(true, () => { if (!pending) onClose(); });
  // Pressing Revert disables the button that has focus, which would drop focus to the body and let
  // Tab leave the dialog for the length of the write; the dialog takes it instead.
  useEffect(() => {
    if (pending) dialogRef.current?.focus();
  }, [pending]);

  useEffect(() => {
    let live = true;
    previewRevert(entryId)
      .then((r) => {
        if (!live) return;
        if ("rows" in r) setView((v) => ({ k: "ready", p: r, notice: (v.k === "ready" || v.k === "reading") && v.notice === true }));
        else if ("missingCard" in r) setView({ k: "refused", title: c.catalogTitle, text: c.catalogBody(r.missingCard) });
        else setView({ k: "refused", title: c.catalogTitle, text: c.gone });
      })
      .catch((e) => {
        if (!live) return;
        captureClientError("revert.preview", e);
        setView({ k: "refused", title: c.catalogTitle, text: collectionEditCopy.history.loadFailed });
      });
    return () => {
      live = false;
    };
  }, [entryId, attempt]);

  const preview = view.k === "ready" || view.k === "warning" ? view.p : null;
  const lines = useMemo(() => (preview ? revertLines(preview) : []), [preview]);

  async function revert(confirmShort?: ShortDeck[]) {
    if (!preview || pending) return;
    // A revert that would leave a deck short asks first, inside this same dialog.
    if (view.k === "ready" && preview.decks.length > 0 && !confirmShort) {
      setView({ k: "warning", p: preview, decks: preview.decks, fresh: new Set(), changed: false });
      return;
    }
    setPending(true);
    setError(null);
    actionId.current ??= crypto.randomUUID();
    try {
      const out = await revertCollectionEntry(entryId, actionId.current, preview.expected, confirmShort);
      if ("reverted" in out) return onReverted();
      if ("wouldShort" in out) {
        const was = new Set(view.k === "warning" ? view.decks.map((d) => d.deckId) : []);
        setView({
          k: "warning", p: preview, decks: out.wouldShort,
          // Every answer here differs from the one just confirmed (the preview named no decks, or
          // different ones), so the warning always says it changed.
          fresh: new Set(out.wouldShort.map((d) => d.deckId).filter((id) => !was.has(id))), changed: true,
        });
      } else if ("stale" in out) {
        // The collection moved since this was drawn: read it again and say so.
        actionId.current = null;
        // The old answer is withdrawn while the new one is read: it must not be confirmable.
        setView({ k: "reading", notice: true });
        setAttempt((a) => a + 1);
      } else if ("missingCard" in out) setView({ k: "refused", title: c.catalogTitle, text: c.catalogBody(out.missingCard) });
      else setView({ k: "refused", title: c.catalogTitle, text: c.gone });
    } catch (e) {
      captureClientError("revert.confirm", e);
      setError(collectionEditCopy.history.loadFailed);
    } finally {
      setPending(false);
    }
  }

  const copiesChanged = preview ? preview.rows.reduce((n, r) => (r.movedOut ? n : n + Math.abs(rowDelta(r))), 0) : 0;
  // A revert of a finish or set correction moves copies between printings: its lede says which, never "0 copies".
  const movedRows = preview ? preview.rows.filter((r) => r.moved) : [];
  const move = movedRows.length === 1 && preview?.rows.length === 2 ? correctionMoveOf(movedRows[0]) : null;
  const partial = preview?.differs === true;
  const nothingLeft = preview !== null && preview.rows.length === 0;
  const shown = all ? lines : lines.slice(0, SHOWN);

  // On the body, not where the host draws it: the Undo toast lives in the shell, beside <main>, and a card modal open over
  // the page makes everything beside its path inert (`inert-page.ts`), a dialog inside that toast's wrapper with it. On the
  // body it paints after the card modal, so it is above it, and `inertExemptProps` keeps it live under that modal's hold.
  return createPortal(
    <div
      ref={inertHost}
      {...inertExemptProps}
      className="fixed inset-0 z-50 flex items-end justify-center bg-[color-mix(in_oklab,var(--bg)_70%,transparent)] md:items-center md:bg-[color-mix(in_oklab,var(--bg)_74%,transparent)]"
      role="presentation"
      onClick={() => { if (!pending) onClose(); }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={headingId}
        aria-busy={pending || undefined}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className="anim-sheet-in-phone flex h-[88dvh] w-full flex-col rounded-[22px_22px_0_0] p-[12px_22px_26px] outline-none [border-top:1px_solid_var(--border-strong)] shadow-[0_-20px_50px_rgba(0,0,0,.5)] md:h-[min(620px,88dvh)] md:w-[560px] md:rounded-2xl md:p-[28px_32px] md:[border:1px_solid_var(--border-strong)] md:shadow-[0_40px_100px_rgba(0,0,0,.7)]"
        style={{ background: "var(--surface-rail)", ...drag.style }}
      >
        <SheetGrabber handlers={drag.handle} className={GRAB_AREA} barClassName="mb-[16px]" />

        {/* The dialog holds one height from the moment it opens (Hugh, 2026-10-14): the read, the
            rows and Show all all land inside it, and only the body scrolls, so Cancel and Revert
            never move below the fold. */}
        {view.k === "warning" ? (
          // The warning is laid out for a column of fixed height already: its deck list is the part
          // that shrinks and scrolls, and its own Cancel and Revert sit last, `flex-none`. Its root
          // is told to fill this column, so those buttons stay pinned here too.
          <div className="flex min-h-0 flex-1 flex-col *:min-h-0 *:flex-1">
          <ShortDeckWarning
            titleId={headingId}
            source="revert"
            decks={view.decks}
            pending={pending}
            error={error}
            notice={view.changed}
            freshDeckIds={view.fresh}
            onCancel={onClose}
            onConfirm={() => void revert(view.decks)}
          />
          </div>
        ) : view.k === "refused" ? (
          <div className={`${SCROLL} flex flex-col gap-[12px]`}>
            <h2 id={headingId} className="m-0 font-display text-[20px] font-bold text-[color:var(--fg)]">{view.title}</h2>
            <p role="alert" className="m-0 text-[13.5px] leading-[1.55] text-[color:var(--fg-body)]">{view.text}</p>
            <button ref={closeRef} type="button" onClick={onClose} className="h-[44px] cursor-pointer self-start rounded-[8px] border border-solid border-[color:var(--border-strong)] bg-transparent px-[18px] text-[14px] text-[color:var(--fg)]">
              {c.close}
            </button>
          </div>
        ) : (
          <div className="flex min-h-0 flex-1 flex-col gap-[14px]">
            {/* The title sits above the scroll box, so it stays put while the body moves. */}
            <h2 id={headingId} className="m-0 flex-none font-display text-[20px] font-bold leading-[1.3] text-[color:var(--fg)] md:text-[24px]">{titleShape === "sync" ? c.titleSync : c.title(title)}</h2>
            <div className={`${SCROLL} flex flex-col gap-[14px]`}>
            {view.k === "reading" ? (
              <>
                {view.notice ? (
                  <p className="m-0 text-[13px] leading-[1.5] text-[color:var(--fg-body)]">{collectionEditCopy.shortWarning.changed}</p>
                ) : null}
                <p role="status" className="m-0 text-[13.5px] text-[color:var(--fg-muted)]">{c.reading}</p>
                <RowsLoading />
              </>
            ) : (
              <>
                {view.notice ? (
                  <p role="status" className="m-0 text-[13px] leading-[1.5] text-[color:var(--fg-body)]">{collectionEditCopy.shortWarning.changed}</p>
                ) : null}
                <p className="m-0 text-[14px] text-[color:var(--fg-body)]">
                  {move ? c.ledeMoved(when, move.quantity, move.from, move.to) : copiesChanged === 0 && preview && preview.rows.length > 0 ? c.ledeDetails(when, preview.rows.length) : c.lede(when, copiesChanged)}
                </p>
                {partial && !nothingLeft ? (
                  <p className="m-0 rounded-[8px] border border-[color:var(--border-strong)] border-l-[3px] border-l-[color:var(--warning)] bg-[color:var(--elevated-hover)] p-[10px_12px] text-[13px] leading-[1.5] text-[color:var(--fg-body)]">
                    {c.differs}
                  </p>
                ) : null}
                {nothingLeft ? (
                  <p className="m-0 text-[13.5px] leading-[1.55] text-[color:var(--fg-body)]">{c.nothingLeft}</p>
                ) : (
                  <div>
                    <div data-testid="revert-columns" className="sticky -top-[4px] z-10 grid grid-cols-[1fr_44px_44px] gap-x-[10px] bg-[color:var(--surface-rail)] border-b border-b-[color:var(--border)] pb-[4px] font-mono text-[10.5px] uppercase tracking-[0.1em] text-[color:var(--fg-faint)]">
                      <span aria-hidden />
                      <span className="text-right">{c.then}</span>
                      <span className="text-right">{c.now}</span>
                    </div>
                    <ul className="m-0 list-none p-0">
                      {shown.map((l) => (
                        <li key={l.key} className={`${ROW} last:border-b-0`}>
                          <span className="min-w-0">
                            <span className="block truncate text-[13.5px] text-[color:var(--fg)]">{l.name}</span>
                            {l.reason ? <span className="block text-[11.5px] text-[color:var(--fg-faint)]">{l.reason}</span> : null}
                          </span>
                          <span className="text-right font-mono text-[13px] text-[color:var(--fg)]">×{l.then}</span>
                          <span className="text-right font-mono text-[13px] text-[color:var(--fg-muted)]">×{l.now}</span>
                        </li>
                      ))}
                    </ul>
                    {!all && lines.length > SHOWN ? (
                      <button type="button" onClick={() => setAll(true)} className="mt-[6px] min-h-[44px] cursor-pointer border-0 bg-transparent p-0 text-[13px] text-[color:var(--accent-text)] underline underline-offset-2">
                        {collectionEditCopy.upload.showAll(lines.length)}
                      </button>
                    ) : null}
                  </div>
                )}
                {/* G3: a Sync's tokens are not in the ledger, so its revert leaves them, and says so. */}
                {preview?.syncTokens ? (
                  <p className="m-0 text-[12.5px] leading-[1.5] text-[color:var(--fg-muted)]">{c.syncTokensStay(preview.syncTokens)}</p>
                ) : null}
                {error ? <p role="alert" className="m-0 text-[13px] text-[color:var(--fg-body)]">{error}</p> : null}
              </>
            )}
            </div>
            <div className="flex flex-none flex-col-reverse gap-[10px] md:flex-row md:justify-end">
              <button ref={closeRef} type="button" onClick={onClose} disabled={pending} className="h-[44px] cursor-pointer rounded-[8px] border border-solid border-[color:var(--border-strong)] bg-transparent px-[18px] text-[14px] text-[color:var(--fg)] disabled:opacity-60">
                {nothingLeft ? c.close : collectionEditCopy.shortWarning.cancel}
              </button>
              {!nothingLeft ? (
                <button
                  type="button"
                  onClick={() => void revert()}
                  disabled={pending || view.k === "reading"}
                  className="h-[44px] cursor-pointer rounded-[8px] border border-solid border-[color:var(--border-strong)] bg-[color:var(--elevated)] px-[18px] text-[14px] font-semibold text-[color:var(--fg)] disabled:opacity-60"
                >
                  <SteadyLabel hold={[collectionEditCopy.history.reverting, c.confirmPartial, c.confirm]}>{pending ? collectionEditCopy.history.reverting : partial ? c.confirmPartial : c.confirm}</SteadyLabel>
                </button>
              ) : null}
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}
