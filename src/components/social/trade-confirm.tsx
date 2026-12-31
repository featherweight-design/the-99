"use client";
// The trade confirm (handoff `design_handoff_the99_friend_trades/addendum-trade-confirm`, C1 to C6, C10): the sheet that
// writes the reader's side of a Traded trade into their collection, and the receipt toast that follows. One host mounts
// under `TradeSheetHost`; a press anywhere under it (the Traded sheet's foot, the Mark
// traded press, the first mark as much as the second) opens it with `useTradeConfirm().open`.
//
// The sheet lists what Confirm would write (`previewConfirmAction`: the plan the write starts from; a card the write
// later refuses, as a deck would be left short, is named on the receipt). Escape, the ✕, Not
// now and a press outside write nothing. A failure draws an alert in the sheet and Confirm reads Try again; a confirm
// that lands closes the sheet and draws the receipt, whose Undo reverts the whole entry in place.
import Link from "next/link";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { PendingReporter } from "../shell/pending-reporter";
import { held, waiting } from "../ui/pending-mark";
import { afterDialogsReleased } from "../../lib/a11y/dialog";
import { confirmTradeAction, previewConfirmAction, undoTradeConfirmAction } from "../../app/friends/trade-actions";
import { tradeCopy } from "../../lib/copy/trades";
import { PersonText, type PersonParts, type ThirdPartyName } from "../../lib/person-name";
import { captureClientError } from "../../lib/sentry/capture-client";
import { mayHaveEarned } from "../../lib/rewards/signal";
import { printKey } from "../../lib/social/trade-rules";
import type { TradePrint } from "../../lib/social/trade-print";
import type { ConfirmPreview, PreviewLine } from "../../lib/social/trade-confirm";
import { confirmKey, dropTrade } from "../../lib/social/trade-session";
import { keptRead, readAgain } from "../../lib/session/session-reads";
import { TradeConfirmLoading } from "./trade-loading";
import { ModalChrome } from "../decks/receipt-modal";
import { TOAST_MS, ToastFrame, announceCollectionSaved, useToastClock } from "../collection/edit-toast-frame";
import { GhostButton, PrimaryButton, ACTION_SIZE } from "../ui/button";
import { FadingImg } from "../ui/hydrated-art";
import { HoverPreviewProvider, usePreviewRow } from "../decks/hover-preview";
import { FoilMark } from "../cards/foil-mark";
import { PrintChooser, PrintLine } from "./trade-printing";

const t = tradeCopy.confirm;

/** The receipt's window while it holds Undo: longer than a toast's, so the reader has time to check the cards against the
 *  trade (Hugh, 2026-12-31). Once undone there is nothing left to press, and it leaves like any other toast. */
export const TRADE_UNDO_MS = 20_000;

/** What the confirm is for: the trade, the friend (a name the host never reveals) and the trade's day, already formatted. */
export type ConfirmTarget = { tradeId: string; friend: ThirdPartyName; day: string };

type Confirm = { open: (target: ConfirmTarget) => void; reread: () => void };
const ConfirmContext = createContext<Confirm | null>(null);

/** Opens the confirm sheet; null with no host above, and the caller draws no press. */
export function useTradeConfirm(): Confirm | null {
  return useContext(ConfirmContext);
}

/** The printings the reader changed on the sheet, by card, as Confirm sends them. */
type Swaps = { add: Record<string, string>; remove: Record<string, string> };
type Preview = { add: PreviewLine[]; remove: PreviewLine[] };
/** `fresh`: the preview is this open's own read, never one the session kept, so what Confirm writes is what is listed.
 *  `tried`: a press has failed once, so the press reads Try again from then on, busy or not (it never swaps while waiting). */
type Sheet = { target: ConfirmTarget; preview: Preview | null; fresh: boolean; phase: "ready" | "busy" | "failed"; tried?: boolean };
type Receipt = {
  id: number; tradeId: string; friend: ThirdPartyName;
  phase: "saved" | "undoing" | "undone" | "failed";
  text: string; detail: string | PersonParts;
};

export function TradeConfirmHost({ children }: { children: ReactNode }) {
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const serial = useRef(0);
  const working = useRef(false);
  // A page read behind a closing sheet waits for the sheet's history entry to come off: a refresh in flight while the
  // dialog pops its entry makes Next fall back to a full page load, which drops the receipt.
  const [rereads, setReread] = useState(0);

  const reread = useCallback(() => setReread((n) => n + 1), []);
  const open = useCallback((target: ConfirmTarget) => {
    // Opened before this session, it lists the same cards at once and is read again behind them; Confirm waits for that read.
    const kept = keptRead<ConfirmPreview>(confirmKey(target.tradeId));
    setSheet({ target, preview: kept?.ok ? { add: kept.add, remove: kept.remove } : null, fresh: false, phase: "ready" });
    readAgain(confirmKey(target.tradeId), () => previewConfirmAction(target.tradeId)).then((out) => {
      if (out.ok) setSheet((s) => (s && s.target.tradeId === target.tradeId ? { ...s, preview: { add: out.add, remove: out.remove }, fresh: true } : s));
      else { setSheet((s) => (s && s.target.tradeId === target.tradeId ? null : s)); setReread((n) => n + 1); }
    }).catch((e) => {
      captureClientError("trades.confirmPreview", e);
      setSheet((s) => (s && s.target.tradeId === target.tradeId ? { ...s, phase: "failed", tried: true } : s));
    });
  }, []);

  async function confirm(swaps: Swaps) {
    if (!sheet || working.current) return;
    // A preview that failed to load has nothing to confirm yet: Try again reads it again.
    if (!sheet.fresh) { if (sheet.phase === "failed") open(sheet.target); return; }
    working.current = true;
    const { target } = sheet;
    setSheet({ ...sheet, phase: "busy" });
    try {
      const out = await confirmTradeAction(target.tradeId, swaps);
      dropTrade(target.tradeId);
      if (out.ok) {
        setSheet(null);
        const skipped = out.skipped.map((s) => s.name);
        setReceipt({
          id: ++serial.current, tradeId: target.tradeId, friend: target.friend, phase: "saved",
          text: t.saved(out.added, out.removed), detail: skipped.length > 0 ? t.skipped(skipped) : out.fallback > 0 ? t.fellBack(out.fallback) : t.which(target.friend),
        });
        announceCollectionSaved();
        mayHaveEarned();
        setReread((n) => n + 1);
      } else if (out.reason === "failed") {
        setSheet({ ...sheet, phase: "failed", tried: true });
      } else {
        // The trade moved under the reader (already confirmed, or gone): the sheet closes and the page reads it again.
        setSheet(null);
        setReread((n) => n + 1);
      }
    } catch (e) {
      captureClientError("trades.confirm", e);
      setSheet((s) => (s ? { ...s, phase: "failed", tried: true } : s));
    } finally {
      working.current = false;
    }
  }

  async function undo() {
    if (!receipt || receipt.phase !== "saved") return;
    const { id, tradeId } = receipt;
    setReceipt({ ...receipt, phase: "undoing" });
    const settle = (next: Partial<Receipt>) => setReceipt((r) => (r && r.id === id ? { ...r, ...next } : r));
    try {
      const out = await undoTradeConfirmAction(tradeId);
      dropTrade(tradeId);
      settle(out.ok ? { phase: "undone", text: t.undone, detail: "" } : { phase: "failed", text: t.undoFailed, detail: t.undoFailedBody });
      if (out.ok) { announceCollectionSaved(); setReread((n) => n + 1); }
    } catch (e) {
      captureClientError("trades.undoConfirm", e);
      settle({ phase: "failed", text: t.undoFailed, detail: t.undoFailedBody });
    }
  }

  const ctx = useMemo(() => ({ open, reread }), [open, reread]);
  return (
    <ConfirmContext.Provider value={ctx}>
      {children}
      {rereads > 0 ? <Reread n={rereads} /> : null}
      {sheet ? <ConfirmSheet sheet={sheet} onClose={() => { if (sheet.phase !== "busy") setSheet(null); }} onConfirm={(swaps) => void confirm(swaps)} /> : null}
      {receipt ? <ReceiptToast key={receipt.id} receipt={receipt} onUndo={() => void undo()} onDone={() => setReceipt(null)} /> : null}
    </ConfirmContext.Provider>
  );
}

/**
 * Reads the page again once the dialogs have released their history entries. It reads the router itself, so a host with
 * nothing to read (every deck page, and the tests that render one) needs no app router mounted.
 */
function Reread({ n }: { n: number }) {
  const router = useRouter();
  useEffect(() => afterDialogsReleased(() => router.refresh()), [n, router]);
  return null;
}

function ConfirmSheet({ sheet, onClose, onConfirm }: { sheet: Sheet; onClose: () => void; onConfirm: (swaps: Swaps) => void }) {
  const { target, preview, phase } = sheet;
  const busy = phase === "busy";
  // A different printing changed hands: the reader's pick stands on its tile until Confirm writes it.
  const [swaps, setSwaps] = useState<Readonly<Record<string, TradePrint>>>({});
  const [choosing, setChoosing] = useState<{ line: PreviewLine; key: string; sign: "plus" | "minus" } | null>(null);
  const swapped = (sign: "plus" | "minus") => (l: PreviewLine): PreviewLine => {
    const p = swaps[`${sign}:${l.oracleId}`];
    return p ? { ...l, setCode: p.setCode, setName: p.setName, collectorNumber: p.number, finish: p.finish, image: p.imageUri } : l;
  };
  const keysOf = (sign: "plus" | "minus") => Object.fromEntries(Object.entries(swaps).flatMap(([k, p]) => (k.startsWith(`${sign}:`) ? [[k.slice(sign.length + 1), printKey(p.setCode, p.number, p.finish)]] : [])));
  const choose = (sign: "plus" | "minus") => (busy ? undefined : (l: PreviewLine) => setChoosing({ line: l, key: `${sign}:${l.oracleId}`, sign }));
  const foot = (
    <div className="flex flex-col gap-[10px] border-0 border-t border-solid border-[color:var(--border)] px-[14px] pb-[16px] pt-[12px] md:px-[18px] md:pb-[16px]">
      <p className="m-0 text-[12.5px] leading-[1.4] text-[color:var(--fg-muted)]">{t.foot}</p>
      {phase === "failed" ? (
        <div role="alert" data-testid="trade-confirm-failed" className="rounded-[8px] border border-solid border-[color:var(--danger)] px-[12px] py-[8px] text-[12.5px] leading-[1.45] text-[color:var(--fg)]">
          <strong className="font-semibold">{t.failedTitle}</strong> {t.failedBody}
        </div>
      ) : null}
      <div className="flex items-center justify-end gap-[8px]">
        <GhostButton data-testid="trade-confirm-not-now" {...held(busy)} onClick={() => { if (!busy) onClose(); }} className={`${ACTION_SIZE} font-medium`}>{t.notNow}</GhostButton>
        <PrimaryButton data-testid="trade-confirm-go" disabled={!busy && !sheet.fresh && phase !== "failed"} {...waiting(busy)} onClick={() => { if (!busy) onConfirm({ add: keysOf("plus"), remove: keysOf("minus") }); }} className={`${ACTION_SIZE} font-medium`}>
          {sheet.tried ? t.retry : t.confirm}
        </PrimaryButton>
      </div>
    </div>
  );
  return (
    <ModalChrome title={t.title} closeLabel={t.close} closeHeld={busy} onClose={onClose} width={520} hold
      eyebrow={<PersonText text={t.eyebrow(target.friend, target.day)} />} foot={foot}>
      <HoverPreviewProvider waitForMove>
      <div data-testid="trade-confirm" className="flex flex-col px-[14px] md:px-[18px] [&>section+section]:mt-[20px]">
        {/* The cut edges: the sheet's ground fades the cards where they pass under the head and the foot. Invisible at rest, over padding. */}
        <div aria-hidden className="pointer-events-none sticky top-0 z-10 -mb-[12px] h-[12px] flex-none" style={{ background: "linear-gradient(var(--surface-raised), transparent)" }} />
        <div className="h-[16px] flex-none" />
        {preview === null ? (
          // Failed, nothing is on its way: the foot says so and its Try again brings the shapes back.
          phase === "failed" ? <div className="h-[160px]" /> : <TradeConfirmLoading />
        ) : (
          <>
            <Group head={t.addHead} lines={preview.add.map(swapped("plus"))} sign="plus" onChoose={choose("plus")} />
            <Group head={t.removeHead} lines={preview.remove.map(swapped("minus"))} sign="minus" onChoose={choose("minus")} />
          </>
        )}
        <div className="h-[16px] flex-none" />
        <div aria-hidden className="pointer-events-none sticky bottom-0 z-10 -mt-[12px] h-[12px] flex-none" style={{ background: "linear-gradient(transparent, var(--surface-raised))" }} />
      </div>
      </HoverPreviewProvider>
      {choosing ? (
        <PrintChooser cardName={choosing.line.name.split(" // ")[0].split(",")[0]} eyebrow={choosing.sign === "plus" ? t.addHead : t.removeHead} prints={choosing.line.prints ?? []}
          picked={swaps[choosing.key]?.key ?? choosing.line.prints?.find((p) => p.setCode === choosing.line.setCode && p.number === choosing.line.collectorNumber && (p.finishes ?? [p.finish]).includes(choosing.line.finish))?.key ?? ""}
          finish={swaps[choosing.key]?.finish ?? choosing.line.finish} action={tradeCopy.printing.use} onClose={() => setChoosing(null)}
          onPick={(p) => { setSwaps({ ...swaps, [choosing.key]: p }); setChoosing(null); }} />
      ) : null}
    </ModalChrome>
  );
}

/** What a card can be changed to: each printing, in each finish it is made in. */
const choices = (l: PreviewLine) => (l.prints ?? []).reduce((n, p) => n + (p.finishes?.length ?? 1), 0);

function Group({ head, lines, sign, onChoose }: { head: string; lines: readonly PreviewLine[]; sign: "plus" | "minus"; onChoose?: (line: PreviewLine) => void }) {
  if (lines.length === 0) return null;
  return (
    <section aria-label={head} className="flex flex-col gap-[10px]">
      <h3 className="m-0 flex items-baseline justify-between font-mono text-[10px] font-medium uppercase tracking-[.12em] text-[color:var(--fg-faint)]">
        <span>{head}</span><span>{t.count(lines.length)}</span>
      </h3>
      <ul className="m-0 grid list-none grid-cols-3 gap-x-[12px] gap-y-[16px] p-0 md:grid-cols-4">
        {lines.map((l, i) => <CollectionCard key={`${l.oracleId}:${l.setCode}:${l.collectorNumber}:${l.finish}:${i}`} line={l} sign={sign} onChoose={onChoose && choices(l) > 1 ? () => onChoose(l) : undefined} />)}
      </ul>
    </section>
  );
}

/** One card the confirm adds or removes: the printing's whole image, then its name, set code and number, and the sign. Where there is another printing, the line opens them. */
function CollectionCard({ line: l, sign, onChoose }: { line: PreviewLine; sign: "plus" | "minus"; onChoose?: () => void }) {
  const finish = t.finish[l.finish];
  const place = l.setName === "" ? "" : l.collectorNumber === "" ? l.setName : `${l.setName} #${l.collectorNumber}`;
  const spoken = t.tileAria(l.name, place, finish, sign === "plus" ? t.plusAria : t.minusAria);
  const hover = usePreviewRow(l.image, l.finish === "nonfoil" ? undefined : l.finish);
  return (
    <li data-testid="trade-confirm-line" data-sign={sign} {...hover} className="m-0 flex min-w-0 flex-col gap-[6px]">
      <span className="sr-only">{spoken}</span>
      <span aria-hidden className="flex min-w-0 flex-col gap-[6px]">
        <span
          className="relative flex aspect-[63/88] w-full max-w-[109px] items-center justify-center overflow-hidden border border-solid border-[color:var(--border)] bg-[color:var(--surface-sunken)] p-[8px] text-center text-[11px] leading-[1.3] text-[color:var(--fg-muted)]"
          style={{ borderRadius: "4.5% / 3.2%" }}
        >
          {l.image ? <FadingImg src={l.image} alt="" className="absolute inset-0 block h-full w-full object-cover" /> : l.name}
        </span>
        <span className="truncate text-[12.5px] leading-[1.2] text-[color:var(--fg)]">{l.name}</span>
      </span>
      <span className="flex min-w-0 items-center gap-[4px] font-mono text-[11px] leading-[1.2] text-[color:var(--fg-muted)]">
          {onChoose ? <PrintLine print={{ setCode: l.setCode, setName: l.setName, number: l.collectorNumber, finish: l.finish }} cardName={l.name} onPress={onChoose} /> : (
            <span aria-hidden className="flex min-w-0 items-center gap-[4px]">
              <span className="truncate">{l.setName === "" ? t.noSet : t.printingShort(l.setCode, l.collectorNumber)}</span>
              {l.finish !== "nonfoil" ? <FoilMark finish={l.finish} silent /> : null}
            </span>
          )}
          <span aria-hidden className={`ml-auto flex-none font-semibold ${sign === "plus" ? "text-[color:var(--success)]" : "text-[color:var(--fg-muted)]"}`}>{sign === "plus" ? t.plus : t.minus}</span>
      </span>
    </li>
  );
}

/**
 * The receipt (C6): the shared centre toast. Saved holds Undo; Undoing disables it; Undone has no action; a failed undo is
 * an alert, which stays until closed, with a link to History. Hover and focus hold the window.
 */
function ReceiptToast({ receipt, onUndo, onDone }: { receipt: Receipt; onUndo: () => void; onDone: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState(false);
  const [focus, setFocus] = useState(false);
  const failed = receipt.phase === "failed";
  const { restart } = useToastClock(ref, !hover && !focus, onDone, receipt.phase === "undone" ? TOAST_MS : TRADE_UNDO_MS);
  // A phase change is a new message: it gets the whole window again.
  useEffect(() => { restart(); }, [receipt.phase, restart]);
  // Undo lets go of the focus hold: the button leaves once undone, and an unmounted control fires no blur.
  const btn = "min-h-[44px] flex-none cursor-pointer border-0 bg-transparent px-[12px] text-[13.5px] font-semibold text-[color:var(--accent-text)] underline underline-offset-2 disabled:cursor-default disabled:no-underline";
  return (
    <ToastFrame
      frameRef={ref} role={failed ? "alert" : "status"} kind={receipt.phase} onDismiss={onDone}
      onHold={(kind, on) => (kind === "hover" ? setHover : setFocus)(on)}
      title={receipt.phase === "undoing" ? t.undoing : receipt.text}
      detail={receipt.detail ? <PersonText text={receipt.detail} /> : undefined}
      actions={
        receipt.phase === "saved" || receipt.phase === "undoing" ? (
          <button type="button" data-testid="trade-confirm-undo" {...waiting(receipt.phase === "undoing")} onClick={() => { if (receipt.phase !== "undoing") { setFocus(false); onUndo(); } }} className={btn}>{t.undo}</button>
        ) : failed ? (
          <Link href="/collection/history" data-testid="trade-confirm-history" className={`${btn} inline-flex items-center`}>{t.history}<PendingReporter href="/collection/history" /></Link>
        ) : null
      }
    />
  );
}
