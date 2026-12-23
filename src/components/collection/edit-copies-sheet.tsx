"use client";
// The Add cards sheet in edit mode (collection edit R2 §C/§D; collection screens plan, PR 7): the
// same 480px side sheet as adding, scoped to ONE card, with a line per holding. Lines are staged
// locally and one Save is ONE ledger entry under an action id kept across retries. A printing
// fixed by re-picking is the old holding to zero and the new one up, in that one entry.
//
// Raising saves directly. A lowering can leave a committed deck short, and the server answers
// `wouldShort` with the decks: §E draws IN this sheet (an alertdialog over it, the way the discard
// question is), because a second `useDialogA11y` dialog would add a history entry and the sheet
// would be inert beneath it. The same action id is resent with those decks as `confirmShort`.
//
// Removal is every holding at zero: `Remove from collection` stages it, and Save reads
// `Remove N copies` (an elevated secondary, never the accent).

import { finishesByPrinting, type FinishSplit } from "../../lib/collection/edit-reopen";
import { captureClientError } from "../../lib/sentry/capture-client";
import { useCallback, useEffect, useId, useMemo, useRef, useState, type RefObject } from "react";
import { BUSY_HOST, held, waiting } from "../ui/pending-mark";
import { LineShape, LoadingShapes } from "../ui/loading-shapes";
import { createPortal } from "react-dom";
import { editCollection, loadEditSheet, loadTokenEditSheet } from "../../app/collection/edit-actions";
import { useBackDismiss, useDialogA11y } from "../../lib/a11y/dialog";
import { useInertPage } from "../../lib/a11y/inert-page";
import { removeLine } from "../../lib/collection/add-lines";
import type { CardHolding, PrintingChoice } from "../../lib/collection/catalog-read";
import {
  diffParts, diffRows, editChoosePrinting, editSetFinish, editSetQuantity, holdingKey, lineNote, linesFromHoldings, openNewLine, printingLabel, summarizeEdit,
  type EditCard, type EditLineState,
} from "../../lib/collection/edit-lines";
import { tokenLineOf, tokenSheetShapes } from "../../lib/tokens/edit-sheet";
import type { ShortChoice, ShortDeck } from "../../lib/collection/write";
import { collectionEditCopy } from "../../lib/copy/collection-edit";
import { PRIMARY } from "../ui/button";
import { useSheetHost } from "../ui/sheet-host";
import { useIsDesktop } from "../ui/use-is-desktop";
import { CopyLines } from "../copy-lines";
import { AddLine } from "./add-line";
import { useVisualViewportFrame } from "../ui/visual-viewport";
import { SHEET_FOOT_CLASS, SHEET_PANEL_CLASS, SIDE_SHEET_ARRIVAL } from "./sheet-frame";
import { ShortDeckChooser, choosable } from "./short-deck-chooser";
import { ShortDeckWarning } from "./short-deck-warning";
import { ArrivalOrder } from "../ui/arrival-queue";
import { useMomentHold } from "../../lib/moments/hold";
import { useScreenScroll } from "../ui/scroll-reset";
import { FLOOR_PHONE } from "../ui/held-height";
import { GRAB_AREA, SheetGrabber } from "../ui/sheet-grabber";
import { useSheetDrag } from "../ui/sheet-drag";

const c = collectionEditCopy.copies;
const r = collectionEditCopy.remove;

/** What a sheet that wrote tells its host, so the host can redraw the card under it and offer Undo. */
export type EditResult = {
  saved: { entryId: string; removed: boolean; total: number; copiesRemoved: number } | null;
  /**
   * A save that needs no confirmation (it lowers nothing and removes nothing) closes the sheet at once and hands the write to the
   * host: `send` runs it in the background, and nothing waits on it. `total` and `held` are the card's copies after and before.
   */
  optimistic?: {
    total: number; held: number; send: () => Promise<OptimisticOutcome>; removed?: boolean;
    /** Token foil: each printing's copies by finish as the save leaves them (`SET|number` keys), so the reopened details draw
     *  the glint and film at once instead of after the re-read. */
    finishes?: FinishSplit;
  };
};

export type OptimisticOutcome = { k: "applied"; entryId: string } | { k: "unchanged" } | { k: "stale" } | { k: "failed" };

type Loaded = { choices: PrintingChoice[]; holdings: CardHolding[]; tokenTotal?: number };
type Read = { k: "loading" } | { k: "failed" } | ({ k: "ready" } & Loaded);
type Phase = "editing" | "saving" | "failed";
type Warning = { decks: ShortDeck[]; fresh: ReadonlySet<string>; changed: boolean; choice?: ShortChoice };

const signed = (n: number) => `${n < 0 ? "−" : "+"}${Math.abs(n)}`;
const GHOST =
  "cursor-pointer rounded-[8px] border border-solid border-[color:var(--border-strong)] bg-transparent text-[color:var(--fg)] disabled:cursor-default disabled:opacity-50";

/** The card's copies on the way: one line as `AddLine` draws it and Add a printing under it, or a removal's one-line row. */
function CopiesLoading({ removing }: { removing: boolean }) {
  const box = "rounded-[10px] border border-solid border-[color:var(--border)] bg-[color:var(--bg)] p-[12px]";
  const pill = "block h-[44px] border border-solid border-[color:var(--border-strong)] md:h-[28px]";
  if (removing) {
    return <LoadingShapes label={c.loading} className={box}><LineShape w="55%" line={20} /></LoadingShapes>;
  }
  return (
    <LoadingShapes label={c.loading}>
      <div className={`flex flex-col gap-[10px] ${box}`}>
        <div className="flex items-start gap-[12px]">
          <span className="h-[42px] w-[30px] shrink-0 rounded-[4px] bg-[color:var(--elevated)]" />
          <span className="flex min-w-0 flex-1 flex-col gap-[6px] md:gap-[4px]">
            <LineShape w={130} h={11} line={21} />
            <span className="block h-[32px] w-[104px] rounded-[7px] border border-solid border-[color:var(--border-strong)] md:h-[24px] md:rounded-[6px]" />
          </span>
        </div>
        <div className="flex items-center gap-[8px]">
          <span className={`${pill} w-[76px] rounded-full`} />
          <span className={`${pill} w-[132px] rounded-[9px] md:w-[92px] md:rounded-[7px]`} />
        </div>
      </div>
      <span className={`mt-[12px] block h-[44px] w-full md:h-[38px] ${GHOST} pointer-events-none border-dashed`} />
    </LoadingShapes>
  );
}

export function EditCopiesSheet({
  card,
  onClose,
  returnFocusRef,
}: {
  card: EditCard;
  onClose: (result: EditResult) => void;
  returnFocusRef?: RefObject<HTMLElement | null>;
}) {
  const phone = !useIsDesktop();
  // Over whatever window its card was opened from, which stays up behind it.
  const host = useSheetHost(true, { over: true });
  useInertPage(host, true);

  const titleId = useId();
  const warnId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const addRef = useRef<HTMLButtonElement>(null);
  const keepRef = useRef<HTMLButtonElement>(null);
  const failedRef = useRef<HTMLParagraphElement>(null);

  const [read, setRead] = useState<Read>({ k: "loading" });
  const [reload, setReload] = useState(0);
  const [lines, setLines] = useState<EditLineState[]>([]);
  const [removing, setRemoving] = useState(false);
  const bodyRef = useRef<HTMLDivElement>(null);
  useScreenScroll(bodyRef, removing ? "remove" : "edit");
  const [phase, setPhase] = useState<Phase>("editing");
  const [pickerFor, setPickerFor] = useState<string | null>(null);
  const [warning, setWarning] = useState<Warning | null>(null);
  const [discarding, setDiscarding] = useState(false);
  const [notice, setNotice] = useState<{ text: string; kind: "status" | "alert" } | null>(null);
  const [announce, setAnnounce] = useState("");
  const [pulse, setPulse] = useState<{ id: string; n: number } | null>(null);
  // The id belongs to ONE payload: a retry of the same rows reuses it (the first try may have
  // committed with its response lost), an edited list gets a fresh one.
  const attempt = useRef<{ id: string; payload: string } | null>(null);

  const loaded = read.k === "ready" ? read : null;
  const holdings = useMemo(() => loaded?.holdings ?? [], [loaded]);

  // Read the card's holdings and every catalog printing together, and build the lines from them.
  // A stale answer reads again (`reload`), dropping whatever was staged: it was staged against
  // counts that are no longer true.
  useEffect(() => {
    let live = true;
    (card.kind === "token"
      ? loadTokenEditSheet(card.oracleId).then((t) => (t ? tokenSheetShapes(t) : null))
      : loadEditSheet(card.oracleId)
    )
      .then((out) => {
        if (!live) return;
        if (!out) return setRead({ k: "failed" });
        setRead({ k: "ready", ...out });
        const held = linesFromHoldings(card, out.choices, out.holdings);
        if (out.holdings.length === 0) {
          // A card the player does not own: the sheet opens on the required printing step.
          const id = crypto.randomUUID();
          const opened = openNewLine([], id, card, out.choices, out.holdings);
          // Opened from a previewed printing (alternate printings from search): that one is already chosen, so the step is skipped.
          const preset = card.printingId ? out.choices.find((c) => c.scryfallId === card.printingId) : undefined;
          setLines(preset ? editChoosePrinting(opened, id, preset).lines : opened);
          setPickerFor(preset ? null : id);
        } else {
          // Opened from a previewed printing the player holds none of: it joins as a new line, already chosen.
          const named = card.printingId ? out.choices.find((c) => c.scryfallId === card.printingId) : undefined;
          const preset = named && !out.holdings.some((h) => h.setCode === named.setCode && h.collectorNumber === named.collectorNumber)
            ? named
            : undefined;
          if (preset) {
            const id = crypto.randomUUID();
            setLines(editChoosePrinting(openNewLine(held, id, card, out.choices, out.holdings), id, preset).lines);
          } else {
            setLines(held);
          }
          setPickerFor(null);
        }
        setRemoving(false);
        setPhase("editing");
        setWarning(null);
        attempt.current = null;
      })
      .catch((e) => {
        if (!live) return;
        captureClientError("collection.edit-read", e);
        setRead({ k: "failed" });
      });
    return () => {
      live = false;
    };
  }, [card, reload]);

  const choosing = lines.find((l) => l.printing === null) ?? null;
  const saving = phase === "saving";
  const sum = useMemo(() => summarizeEdit(card.oracleId, holdings, lines, removing), [card.oracleId, holdings, lines, removing]);
  const isRemoval = removing || sum.removes;
  const owned = holdings.length > 0;
  // A card whose every printing is held has nothing for `Add another printing` to offer.
  const hasUnheldPrinting = (loaded?.choices ?? []).some((p) => !holdings.some((h) => h.setCode === p.setCode && h.collectorNumber === p.collectorNumber));
  const canSave = loaded !== null && sum.changed && choosing === null && !saving;

  const dirty = sum.changed && !saving;
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  useEffect(() => {
    if (discarding) keepRef.current?.focus();
  }, [discarding]);
  useEffect(() => {
    if (phase === "failed" && warning === null) failedRef.current?.focus();
  }, [phase, warning]);

  const cancelPicker = useCallback(() => {
    setPickerFor(null);
    // A line that never got its printing goes; a held line keeps the one it had.
    setLines((ls) => ls.filter((l) => l.printing !== null));
  }, []);

  // Escape, the close button and Back share one answer, in order: the deck question, the discard
  // question, the picker, the staged changes, the sheet.
  const requestClose = useCallback(() => {
    if (saving) return;
    if (warning) return setWarning(null);
    if (discarding) return setDiscarding(false);
    if (pickerFor !== null) return cancelPicker();
    if (dirty) return setDiscarding(true);
    onClose({ saved: null });
  }, [saving, warning, discarding, pickerFor, cancelPicker, dirty, onClose]);

  useDialogA11y(panelRef, requestClose, { initialFocusRef: addRef, lockScroll: false, returnFocusRef });
  // The phone sheet is the visible window, which the keyboard shrinks (sheet-frame.ts).
  const visible = useVisualViewportFrame(phone);
  // It locks no scroll, so it holds moments and the tour off itself while it is up (hold.ts).
  useMomentHold(true);
  // The ✕'s own path: changes not saved are asked about, so the sheet comes back up to hold the question.
  const drag = useSheetDrag(!discarding && warning === null, requestClose, { leaves: !dirty && !saving && pickerFor === null });
  const discardDrag = useSheetDrag(discarding, () => setDiscarding(false));
  const warningDrag = useSheetDrag(warning !== null, () => { if (!saving) setWarning(null); }, { leaves: !saving });
  useBackDismiss(true, requestClose);

  function afterChoose(res: { lines: EditLineState[]; merged: EditLineState | null; overflow?: true }) {
    if (res.overflow) {
      setNotice({ text: c.tooMany, kind: "alert" });
      return;
    }
    setLines(res.lines);
    setPickerFor(null);
    if (res.merged) {
      setPulse({ id: res.merged.id, n: (pulse?.n ?? 0) + 1 });
      setNotice({ text: collectionEditCopy.add.combined(res.merged.name, res.merged.quantity), kind: "status" });
      setAnnounce("");
    } else {
      setNotice(null);
    }
  }

  function addPrinting() {
    if (!loaded || choosing || saving || !hasUnheldPrinting) return;
    const id = crypto.randomUUID();
    const next = openNewLine(lines, id, card, loaded.choices, loaded.holdings);
    setLines(next);
    setPickerFor(id);
    setNotice(null);
    // The picker lists what is left once the held printings are out, so that is what is announced.
    setAnnounce(collectionEditCopy.add.announceChoose(card.name, next[0].choices.length));
  }

  async function save(confirmShort?: ShortDeck[], keep?: { oracleId: string; deckId: string } | null) {
    if (!canSave) return;
    setPhase("saving");
    setNotice(null);
    const rows = diffRows(card.oracleId, holdings, lines, removing);
    // A token's save is one token line (the sheet's lines read back as a total and the printings it changed).
    const tokenLine = card.kind === "token" && loaded?.tokenTotal !== undefined
      ? tokenLineOf(card.oracleId, { choices: loaded.choices, holdings, tokenTotal: loaded.tokenTotal }, lines, removing)
      : null;
    const json = JSON.stringify(tokenLine ?? rows);
    if (attempt.current?.payload !== json) attempt.current = { id: crypto.randomUUID(), payload: json };
    // `seen` is every holding the sheet drew, with its count: one added or changed elsewhere since
    // (a holding this save never touches included) answers `stale`.
    const seen = holdings.map((h) => ({
      oracleId: card.oracleId, setCode: h.setCode, collectorNumber: h.collectorNumber, finish: h.finish, quantity: h.quantity, condition: h.condition,
    }));
    // Never make the reader wait on a write that cannot ask them anything: only a save that lowers or removes can come back with
    // a question (`wouldShort`, `assignRefused`), so every other save goes back to the card at once and the host sends it.
    // A token is in no deck's count, so none of its saves can come back with a question: lower and remove go at once too.
    if (tokenLine || (!sum.lowers && !isRemoval && !confirmShort && !keep)) {
      const id = attempt.current.id;
      onClose({
        saved: null,
        optimistic: {
          total: sum.total,
          held: sum.held,
          ...(tokenLine && isRemoval ? { removed: true } : {}),
          ...(tokenLine && !isRemoval ? { finishes: finishesByPrinting(lines) } : {}),
          send: async () => {
            try {
              const out = tokenLine ? await editCollection(id, [], undefined, undefined, undefined, [tokenLine]) : await editCollection(id, rows, undefined, seen);
              if ("applied" in out) return { k: "applied", entryId: out.applied.id };
              if ("unchanged" in out) return { k: "unchanged" };
              if ("stale" in out) return { k: "stale" };
            } catch (e) {
              captureClientError("collection.edit-save", e);
            }
            return { k: "failed" };
          },
        },
      });
      return;
    }
    try {
      const out = keep ? await editCollection(attempt.current.id, rows, confirmShort, seen, keep) : await editCollection(attempt.current.id, rows, confirmShort, seen);
      if ("applied" in out) {
        onClose({ saved: { entryId: out.applied.id, removed: isRemoval, total: sum.total, copiesRemoved: sum.held } });
        return;
      }
      if ("unchanged" in out) return onClose({ saved: null });
      if ("wouldShort" in out) {
        const was = new Set(warning?.decks.map((d) => d.deckId) ?? []);
        const chosen = out.choices?.find((x) => x.oracleId === card.oracleId && choosable(x));
        setWarning({
          decks: out.wouldShort,
          // A confirm that comes back with a different answer redraws the same dialog, saying so.
          fresh: new Set(warning ? out.wouldShort.map((d) => d.deckId).filter((id) => !was.has(id)) : []),
          changed: warning !== null,
          // The removal chooser (#2983): offered only when the server says exactly one copy is left and 2+ committed decks list it.
          ...(chosen ? { choice: chosen } : {}),
        });
        setPhase("editing");
        return;
      }
      if ("assignRefused" in out) {
        // The keeper cannot hold the copy any more (its list or the claims changed): nothing was saved, the answer is read afresh.
        setWarning(null);
        setPhase("editing");
        setNotice({ text: collectionEditCopy.shortWarning.chooser.keeperRefused, kind: "alert" });
        return;
      }
      if ("stale" in out) {
        setWarning(null);
        // The write is over: a reload that fails must not leave the sheet closed to Escape and Back.
        setPhase("editing");
        setNotice({ text: c.stale, kind: "alert" });
        setRead({ k: "loading" });
        setReload((n) => n + 1);
        return;
      }
    } catch (e) {
      captureClientError("collection.edit-save", e);
      // Falls through to the failed state: the staged lines stay, and the same id is retried.
    }
    setPhase("failed");
  }

  const title = owned || read.k === "loading" ? c.sheetTitle : c.addToCollection;
  // The card's name holds the line until its counts are read, so the lines under it do not move when they land.
  const sub = !loaded ? card.name : owned
    ? c.sheetSub(card.name, sum.held, new Set(holdings.map((h) => `${h.setCode}|${h.collectorNumber}`)).size)
    : c.sheetSubNone(card.name);
  const parts = diffParts(sum);
  const diffText = !parts
    ? null
    : "moved" in parts
      ? c.printingChanged(parts.moved)
      : [parts.up > 0 ? `+${parts.up}` : null, parts.down > 0 ? `−${parts.down}` : null].filter(Boolean).join(" · ");
  const footNote = choosing
    ? c.newPrintingFirst
    : removing
      ? r.leaves(card.name)
      : sum.removes && owned
        ? c.lastCopy(card.name)
        : null;
  const saveLabel = phase === "failed" ? c.retry
    : isRemoval ? r.confirm(sum.held)
    : c.save;

  const dialog = (
    <div
      ref={panelRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      className={`${SHEET_PANEL_CLASS} ${SIDE_SHEET_ARRIVAL}`}
      style={{ ...visible, ...drag.style }}
    >
      <div inert={discarding || warning !== null || undefined} className="flex min-h-0 flex-1 flex-col">
        <SheetGrabber handlers={drag.handle} className="touch-none cursor-grab" barClassName="mb-0" />
        <div className="flex items-start gap-[12px] px-[18px] pb-[12px] pt-[16px] md:px-[22px] md:pb-[14px] md:pt-[20px]">
          <div className="min-w-0 flex-1">
            <h2 id={titleId} className="m-0 font-display text-[19px] font-bold md:text-[21px]">{title}</h2>
            {sub ? <p className="m-0 mt-[2px] truncate text-[12.5px] text-[color:var(--fg-muted)]">{sub}</p> : null}
          </div>
          <button
            type="button"
            aria-label={collectionEditCopy.add.closeAria}
            {...held(saving)}
            onClick={saving ? undefined : requestClose}
            className="flex h-[44px] w-[44px] shrink-0 cursor-pointer items-center justify-center rounded-[10px] bg-[color:var(--elevated)] text-[color:var(--fg-muted)] md:h-[34px] md:w-[34px] md:rounded-[8px]"
          >
            {"✕"}
          </button>
        </div>

        <div ref={bodyRef} className="min-h-0 flex-1 overflow-y-auto px-[18px] py-[12px] md:px-[22px]">
          {notice ? (
            <p
              role={notice.kind === "alert" ? "alert" : "status"}
              className="mx-0 mb-[10px] mt-0 rounded-[8px] border border-solid border-[color:var(--border)] bg-[color:var(--surface-rail)] px-[12px] py-[10px] text-[13px] text-[color:var(--fg-body)]"
            >
              {notice.text}
            </p>
          ) : null}
          {phase === "failed" ? (
            <p
              ref={failedRef}
              tabIndex={-1}
              role="alert"
              className="mx-0 mb-[10px] mt-0 rounded-[8px] border border-solid border-[color:var(--border-strong)] bg-[color:var(--surface-rail)] px-[12px] py-[10px] text-[13px] text-[color:var(--fg-body)] outline-none"
            >
              {c.failed}
            </p>
          ) : null}

          {read.k === "loading" ? (
            <CopiesLoading removing={removing} />
          ) : read.k === "failed" ? (
            <div role="alert" className="flex flex-col items-start gap-[10px] py-[16px]">
              <span className="text-[13.5px] leading-[1.55] text-[color:var(--fg-body)]">{c.loadFailed}</span>
              <button
                type="button"
                onClick={() => { setRead({ k: "loading" }); setReload((n) => n + 1); }}
                className={`min-h-[44px] px-[16px] text-[14px] md:min-h-[38px] ${GHOST}`}
              >
                {c.retry}
              </button>
            </div>
          ) : removing ? (
            <ul aria-label={r.action} className="m-0 flex list-none flex-col gap-[8px] p-0">
              {holdings.map((h) => {
                const key = holdingKey(card.oracleId, h);
                const set = read.choices.find((p) => p.setCode === h.setCode && p.collectorNumber === h.collectorNumber)?.setName;
                const label = h.setCode === "" && h.collectorNumber === "" ? c.noPrinting : printingLabel(h);
                return (
                  <li key={key} className="flex items-center gap-[12px] rounded-[10px] border border-solid border-[color:var(--border)] bg-[color:var(--bg)] p-[12px] text-[13px]">
                    {/* A long set name gives way first: the number and finish are what tell two rows apart. */}
                    <span className="flex min-w-0 flex-1">
                      {set ? <span className="min-w-0 truncate">{set}</span> : null}
                      <span className="shrink-0 whitespace-pre">{set ? " · " : null}<CopyLines lines={[label, h.finish === "nonfoil" ? null : collectionEditCopy.add[h.finish]]} sep=" · " /></span>
                    </span>
                    <span className="font-mono text-[12px] text-[color:var(--fg-muted)]">{`×${h.quantity} → 0`}</span>
                  </li>
                );
              })}
            </ul>
          ) : (
            <>
              <ul className="m-0 flex list-none flex-col gap-[8px] p-0">
                <ArrivalOrder>
                {lines.map((l) => {
                  const note = lineNote(card.oracleId, holdings, l);
                  return (
                    <AddLine
                      key={l.id}
                      line={l}
                      picking={pickerFor === l.id}
                      // The other lines fold to one row while a picker is open, a fix's as well as a new line's.
                      collapsed={pickerFor !== null && pickerFor !== l.id}
                      pulse={pulse?.id === l.id ? pulse.n : null}
                      phone={phone}
                      disabled={saving}
                      title={l.origins.length === 0 ? c.newPrinting : undefined}
                      intro={l.origins.length > 0 ? c.fixIntro(l.choices.length) : undefined}
                      note={
                        note === null ? null
                        : note.kind === "delta" ? { text: signed(note.delta), tone: note.delta > 0 ? "up" : "down" }
                        : { text: <CopyLines lines={[c.was(note.from === "" ? c.noPrinting : note.from), c.goesWith(note.copies)]} sep=" · " />, tone: "plain" }
                      }
                      onOpenPicker={() => setPickerFor(pickerFor === l.id ? null : l.id)}
                      onChoose={(p) => afterChoose(editChoosePrinting(lines, l.id, p))}
                      // edit-finish S1: on two or more copies the unlit Foil is the count dropdown, as in Add.
                      finishCounts
                      onFinish={(f, n) => {
                        const res = editSetFinish(lines, l.id, f, n);
                        if (res.merged) afterChoose(res);
                        else setLines(res.lines);
                      }}
                      onQuantity={(q) => setLines(editSetQuantity(lines, l.id, q))}
                      onRemove={() => {
                        setLines(removeLine(lines, l.id));
                        if (pickerFor === l.id) setPickerFor(null);
                      }}
                    />
                  );
                })}
                </ArrivalOrder>
              </ul>
              {loaded ? (
                <button
                  ref={addRef}
                  type="button"
                  disabled={choosing !== null || !hasUnheldPrinting}
                  {...held(saving)}
                  onClick={saving ? undefined : addPrinting}
                  className={`mt-[12px] min-h-[44px] w-full px-[14px] text-left text-[14px] md:min-h-[38px] ${GHOST} border-dashed`}
                >
                  {"+ "}{c.addPrinting}
                </button>
              ) : null}
            </>
          )}
        </div>

        {loaded ? (
          // edit-finish R2 (Hugh): what the save will do sits on its own band above the foot, outside the buttons' row,
          // so the two buttons stay side by side at every width. A sentence reads from the left, the diff from the right.
          // The live region stays mounted (a region inserted with its text is often not announced); only the band's frame waits for text.
          <p
            aria-live="polite"
            className={
              footNote ?? diffText
                ? `m-0 border-0 border-t border-solid border-[color:var(--border)] px-[18px] py-[9px] text-[12px] leading-[1.5] text-[color:var(--fg-muted)] md:px-[22px] ${footNote ? "text-left" : "text-right font-mono"}`
                : "sr-only"
            }
          >
            {footNote ?? diffText}
          </p>
        ) : null}
        {loaded ? (
          <div className={`${SHEET_FOOT_CLASS} flex-nowrap!`}>
            {removing ? (
              <button
                type="button"
                {...held(saving)}
                onClick={() => !saving && setRemoving(false)}
                className={`h-[46px] shrink-0 whitespace-nowrap px-[14px] text-[14px] md:h-[40px] ${GHOST}`}
              >
                {r.keep(sum.held)}
              </button>
            ) : owned ? (
              <button
                type="button"
                disabled={choosing !== null}
                {...held(saving)}
                onClick={() => { if (saving) return; setRemoving(true); setNotice(null); }}
                className={`h-[46px] shrink-0 whitespace-nowrap px-[14px] text-[14px] md:h-[40px] ${GHOST}`}
              >
                {r.action}
              </button>
            ) : null}
            <button
              type="button"
              disabled={!canSave && !saving}
              {...waiting(saving)}
              onClick={() => void save()}
              className={`${BUSY_HOST} ml-auto h-[46px] shrink-0 cursor-pointer whitespace-nowrap rounded-[10px] px-[22px] text-[15px] font-semibold disabled:cursor-default disabled:opacity-50 md:h-[40px] md:rounded-[8px] md:px-[20px] md:text-[14px] ${
                isRemoval
                  ? "border border-solid border-[color:var(--border-strong)] bg-[color:var(--elevated)] text-[color:var(--fg)]"
                  : PRIMARY
              }`}
            >
              {saveLabel}
            </button>
          </div>
        ) : null}
      </div>

      {warning ? (
        <div className="absolute inset-0 z-10 flex items-end justify-center bg-[color-mix(in_oklab,var(--bg)_72%,transparent)] md:items-center">
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby={warnId}
            // The question fills the phone's minimum height, so its buttons stand at the bottom.
            className={`anim-sheet-in-phone flex max-h-[88%] w-full ${FLOOR_PHONE} flex-col overflow-y-auto rounded-t-[16px] border border-solid border-[color:var(--border-strong)] bg-[color:var(--surface-rail)] p-[20px] *:shrink-0 *:grow md:w-[400px] md:rounded-[12px]`}
            style={warningDrag.style}
          >
            <SheetGrabber handlers={warningDrag.handle} className={`${GRAB_AREA} -mt-[20px] !grow-0`} barClassName="mb-[10px]" />
            {warning.choice ? (
              <ShortDeckChooser
                key={JSON.stringify(warning.choice.claimants)}
                titleId={warnId}
                source={isRemoval ? "remove" : "save"}
                cardName={card.name}
                choice={warning.choice}
                pending={saving}
                error={phase === "failed" ? c.failed : null}
                notice={warning.changed}
                onCancel={() => setWarning(null)}
                onConfirm={(short, keep) => void save(short, keep)}
              />
            ) : (
              <ShortDeckWarning
                titleId={warnId}
                source={isRemoval ? "remove" : "save"}
                cardName={card.name}
                decks={warning.decks}
                pending={saving}
                error={phase === "failed" ? c.failed : null}
                notice={warning.changed}
                freshDeckIds={warning.fresh}
                onCancel={() => setWarning(null)}
                onConfirm={() => void save(warning.decks)}
              />
            )}
          </div>
        </div>
      ) : null}

      {discarding ? (
        <div className="absolute inset-0 z-10 flex items-end justify-center bg-[color-mix(in_oklab,var(--bg)_72%,transparent)] md:items-center">
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby={`${titleId}-discard`}
            aria-describedby={`${titleId}-discard-body`}
            className={`anim-sheet-in-phone flex w-full ${FLOOR_PHONE} flex-col rounded-t-[16px] border border-solid border-[color:var(--border-strong)] bg-[color:var(--surface-rail)] p-[20px] md:w-[360px] md:rounded-[12px]`}
            style={discardDrag.style}
          >
            <SheetGrabber handlers={discardDrag.handle} className={`${GRAB_AREA} -mt-[20px]`} barClassName="mb-[10px]" />
            <p id={`${titleId}-discard`} className="m-0 font-display text-[17px] font-semibold">{c.discardTitle}</p>
            <p id={`${titleId}-discard-body`} className="mb-0 mt-[8px] text-[13.5px] text-[color:var(--fg-body)]">{c.discardBody}</p>
            <div className="mt-auto flex gap-[10px] pt-[16px]">
              <button type="button" onClick={() => onClose({ saved: null })} className={`min-h-[44px] flex-1 text-[14px] ${GHOST}`}>
                {c.discard}
              </button>
              <button ref={keepRef} type="button" onClick={() => setDiscarding(false)} className={`min-h-[44px] flex-1 cursor-pointer rounded-[8px] text-[14px] font-semibold ${PRIMARY}`}>
                {c.keep}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      <p role="status" aria-live="polite" className="sr-only">{announce}</p>
    </div>
  );

  return host ? createPortal(dialog, host) : null;
}

