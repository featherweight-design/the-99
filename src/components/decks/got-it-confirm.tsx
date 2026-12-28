"use client";
// I got it's confirm (handoff R2 §B, plan PR 2): `Bought this card?`, the printing, its finish and
// how many, then one write. The app's normal modal on desktop (520px, the shared scrim, the round ✕,
// a focus trap) and the bottom sheet on the phone: one form, one element, as ConfirmModal draws it.
//
// The printing is required and shows no price (Hugh, 2026-10-10): the preset is the printing
// behind a LIVE figure, nothing otherwise, and a card's only printing is selected (gotItPreset).
// Nothing is written until Add; Cancel, Escape, the ✕ and a press outside write nothing.

import { captureClientError } from "../../lib/sentry/capture-client";
import { useEffect, useId, useRef, useState, type ReactNode, type RefObject } from "react";
import { loadPrintingChoices } from "../../app/collection/edit-actions";
import { useDialogA11y } from "../../lib/a11y/dialog";
import { useInertWhileOpen } from "../../lib/a11y/inert-page";
import type { PrintingChoice } from "../../lib/collection/catalog-read";
import { FINISHES, type CollectionItemIdentity, type Finish } from "../../lib/collection/key";
import { gotItCopy } from "../../lib/copy/i-got-it";
import { markBought } from "../../app/decks/mark-bought-actions";
import type { DeckDetailCard } from "../../lib/decks/grouping";
import type { ReceiptFacts } from "../../lib/decks/mark-bought";
import type { PriceFact } from "../../lib/decks/price";
import { collapseTwins, finishFor, gotItPreset, presetQuantity, rebaseStale, type GotItChoice } from "../../lib/decks/got-it-preset";
import { gotItNeed } from "../../lib/decks/shopping";
import { MARK_BOUGHT_MAX } from "../../lib/decks/mark-bought";
import { identityGradient } from "../../lib/cards/gradients";
import { PrintingRegion } from "../cards/printing-region";
import type { GotItWritten } from "./got-it-receipt";
import { ArtLayer } from "../ui/art-layer";
import { HELD_NARROW, HELD_PHONE } from "../ui/held-height";
import { SteadyLabel } from "../ui/steady-label";
import { BUSY_HOST, BusyEdge } from "../ui/pending-mark";
import { LineShape, LoadingShapes } from "../ui/loading-shapes";
import { GRAB_AREA, SheetGrabber } from "../ui/sheet-grabber";
import { useSheetDrag } from "../ui/sheet-drag";
import { WarningMark } from "../ui/warning-mark";

const c = gotItCopy.confirm;
const MONO_LABEL = "font-mono text-[9.5px] uppercase tracking-[0.14em] text-[color:var(--fg-faint)]";
const BANNER =
  "flex items-start gap-[10px] rounded-[8px] border border-solid border-[color:var(--border-strong)] [border-left:3px_solid_var(--warning)] bg-[color:var(--elevated-hover)] px-[12px] py-[10px] text-[12.5px] leading-[1.5] text-[color:var(--fg-body)] outline-none";

// `staleRemoved`: the holding fell elsewhere. The banner's sentence names an addition, so only
// its title is drawn; the need line under the stepper carries the new need.
type Notice = "stale" | "staleRemoved" | "failed" | null;

/** What a press sends: one printing, its finish, the count to add and the count it was read at. */
export type GotItWriteInput = { scryfallId: string; finish: Finish; quantity: number; expected: number; id: string };

/**
 * What the write answered, as the confirm needs it. Every refusal folds into `failed`: nothing was
 * written and the choices stay (B9). The caller maps its own action's outcome onto this.
 */
export type GotItWriteResult<F> =
  | { applied: { id: string; receipt: F | null } }
  /** `need`, when the write knows it better than the holding does (the cart's roll-up). */
  | { stale: (CollectionItemIdentity & { quantity: number })[]; need?: number }
  | { failed: true };

type DeckConfirmProps = {
  deckId: string;
  card: DeckDetailCard;
  cardName: string;
  newestAsOf: Date | null;
  onClose: () => void;
  onDone: (written: GotItWritten) => void;
  onAway: (answer: "stale" | "failed") => void;
  onPendingChange: (pending: boolean) => void;
  returnFocusRef?: RefObject<HTMLElement | null>;
};

/** The printing row while it is read: `PrintingRegion`'s confirm tiles, each with its set and its count line. */
function PrintingsLoading() {
  return (
    <LoadingShapes label={c.loadingPrintings} className="-mx-[4px] flex gap-[12px] overflow-hidden px-[4px] pb-[2px] pt-[4px] md:gap-[14px]">
      {[72, 58, 66, 50, 62].map((w, i) => (
        <span key={i} className="flex w-[100px] flex-none flex-col md:w-[104px]">
          <span className="block w-full rounded-[9px] bg-[color:var(--border)] [aspect-ratio:63/88]" />
          <LineShape w={w} h={9} line={18} className="mt-[7px]" />
          <LineShape w={44} h={7} line={16} className="mt-[2px]" />
        </span>
      ))}
    </LoadingShapes>
  );
}

/** I got it on a deck's own Shopping row: one deck, through `markBought`. */
export function GotItConfirm({ deckId, card, ...rest }: DeckConfirmProps) {
  return (
    <GotItConfirmForm<ReceiptFacts>
      oracleId={card.oracleId}
      price={card.price}
      initialNeed={gotItNeed(card)}
      listQuantity={card.quantity}
      write={async (input) => {
        const out = await markBought(deckId, card.oracleId, input);
        return "applied" in out ? out : "stale" in out ? out : { failed: true };
      }}
      {...rest}
    />
  );
}

/**
 * The form itself, with its write injected: a deck's Shopping row (`GotItConfirm`, below) or a cart
 * line (cart PR 6). Everything a press decides (printing, finish, count, the press id, the stale
 * re-base) lives here once.
 */
/** What a confirm's caller can read of the form: the stepper's count, and whether a press is in flight. */
export type GotItFormState = { quantity: number; pending: boolean };

export function GotItConfirmForm<F>({
  oracleId, price, initialNeed, listQuantity, write, needLine, staleLine, children, footer, decision,
  cardName, newestAsOf, onClose, onDone, onAway, onPendingChange, returnFocusRef,
}: {
  oracleId: string;
  /** The figure the row drew, which decides the preset printing (gotItPreset). */
  price: PriceFact | null | undefined;
  /** Copies still to buy, which the stepper presets to (capped at `MARK_BOUGHT_MAX`). */
  initialNeed: number;
  /** Copies the list asks for in all: a stale answer never re-bases the need above it. */
  listQuantity: number;
  /** The write: a deck's `markBought`, or the cart's `markBoughtForDecks`. */
  write: (input: GotItWriteInput) => Promise<GotItWriteResult<F>>;
  /** The line under the stepper; the deck's own by default (`gotItCopy.confirm.need`). */
  needLine?: (need: number) => ReactNode;
  /** The stale banner's body for a need still owed and for none; the deck's own by default. */
  staleLine?: { owed: (need: number) => string; done: string };
  /**
   * Drawn after the card's name: the cart's deck list, or its chooser. A function reads the
   * stepper's count.
   */
  children?: ReactNode | ((form: GotItFormState) => ReactNode);
  /** Drawn under the stepper: the cart's lock-7 sentence, and the chooser's undo. */
  footer?: ReactNode | ((form: GotItFormState) => ReactNode);
  /**
   * Anything else the caller's write depends on (the cart's S1b pick). A change is a new decision,
   * so a retry after it mints a new press id rather than replaying the old one.
   */
  decision?: unknown;
  /** The name the row prints. */
  cardName: string;
  /** The price table's newest `as_of`, which decides whether the row's figure is live. */
  newestAsOf: Date | null;
  onClose: () => void;
  /** The write landed: what it recorded, for the receipt (call 5). */
  onDone: (written: GotItWritten<F>) => void;
  /**
   * The answer was a refusal and the dialog had closed before it came: nothing was written. The host says
   * so under the row or cart line that holds the card (error placement W3, handoff Q2).
   */
  onAway?: (answer: "stale" | "failed") => void;
  /** The tag behind the scrim stays pending while this is true, even after the dialog closes (A8). */
  onPendingChange: (pending: boolean) => void;
  /** Where focus goes when the confirm closes: the tag that opened it, or a stable fallback. */
  returnFocusRef?: RefObject<HTMLElement | null>;
}) {
  const titleId = useId();
  const nameId = useId();
  const howManyId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const bannerRef = useRef<HTMLDivElement>(null);
  const primaryRef = useRef<HTMLButtonElement>(null);
  const [choices, setChoices] = useState<GotItChoice[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [finish, setFinish] = useState<Finish | null>(null);
  const [need, setNeed] = useState(initialNeed);
  const [qty, setQty] = useState(() => presetQuantity(initialNeed));
  const [notice, setNotice] = useState<Notice>(null);
  const [pending, setPending] = useState(false);
  // Minted once per decision and reused on a retry, so a press that did commit records once. Any
  // change to what would be written is a new decision.
  const pressId = useRef<string | null>(null);

  useDialogA11y(dialogRef, onClose, { closeOnEscape: true, returnFocusRef });
  const drag = useSheetDrag(true, onClose);
  const inertRef = useInertWhileOpen(true);

  useEffect(() => {
    let live = true;
    loadPrintingChoices(oracleId)
      .then((all) => {
        if (!live) return;
        const cs = collapseTwins(all, price?.printing?.scryfallId);
        const preset = gotItPreset(price, newestAsOf, cs);
        setChoices(cs);
        setSelected(preset.scryfallId);
        setFinish(preset.finish);
      })
      .catch((e) => { captureClientError("gotit.printings", e); if (live) setLoadFailed(true); });
    return () => {
      live = false;
    };
  }, [oracleId, price, newestAsOf]);

  // B4: one printing draws no picker, so focus goes to the form's action instead of a tile.
  const single = choices !== null && choices.length === 1;
  useEffect(() => {
    if (single) primaryRef.current?.focus();
  }, [single]);
  // The stale banner takes focus (README "Other decisions"). A pending press leaves focus where it
  // is: Add is not disabled while it waits, so it keeps focus and its edge.
  useEffect(() => {
    if (notice === "stale" || notice === "staleRemoved") bannerRef.current?.focus();
  }, [notice]);
  // Whether the dialog is still up. A press answered after Cancel, Esc, the backdrop or X reaches no form:
  // its refusal goes to `onAway` instead (error placement W3).
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  const choice = choices?.find((p) => p.scryfallId === selected) ?? null;
  const expected = choice && finish ? choice.owned[finish] ?? 0 : 0;
  const ready = choice !== null && finish !== null;

  function changed() {
    pressId.current = null;
  }
  useEffect(() => {
    pressId.current = null;
  }, [decision]);

  const form: GotItFormState = { quantity: qty, pending };

  function pick(p: PrintingChoice) {
    if (pending) return;
    changed();
    setSelected(p.scryfallId);
    setFinish((f) => finishFor(p.finishes, f));
  }

  function setPendingBoth(on: boolean) {
    setPending(on);
    onPendingChange(on);
  }

  async function submit() {
    if (!ready || pending || !choice || !finish) return;
    setPendingBoth(true);
    setNotice(null);
    pressId.current ??= crypto.randomUUID();
    try {
      const out = await write({
        scryfallId: choice.idFor[finish] ?? choice.scryfallId, finish, quantity: qty, expected, id: pressId.current,
      });
      if ("applied" in out) {
        onDone({
          entryId: out.applied.id, facts: out.applied.receipt, quantity: qty,
          setCode: choice.setCode, collectorNumber: choice.collectorNumber, finish,
        });
        return;
      }
      if ("stale" in out) {
        if (!mounted.current) {
          onAway?.("stale");
          return;
        }
        // Nothing was written. Re-base on the count the server holds now, and confirm again.
        const rebased = rebaseStale(out.stale, choice, finish, expected, need, listQuantity);
        const next = out.need === undefined ? rebased : { ...rebased, need: out.need };
        setChoices((cs) => cs?.map((p) => (p.scryfallId === choice.scryfallId
          ? { ...p, owned: { ...p.owned, [finish]: next.expected } }
          : p)) ?? cs);
        setNeed(next.need);
        // At need 0 the count stays: the banner says Add anyway if this is a spare.
        if (next.need > 0) setQty(presetQuantity(next.need));
        pressId.current = null;
        setNotice(next.added ? "stale" : "staleRemoved");
      } else {
        // Refused or the catalog no longer holds it: nothing was written; the choices stay (B9).
        if (mounted.current) setNotice("failed");
        else onAway?.("failed");
      }
    } catch (e) {
      captureClientError("gotit.record", e);
      // The id is kept, so a retry of a press that did commit records once.
      if (mounted.current) setNotice("failed");
      else onAway?.("failed");
    } finally {
      setPendingBoth(false);
    }
  }

  // Finish chips derive from the selected printing (finding 1). A printing with one finish that is
  // not nonfoil draws nonfoil dashed beside it, with the line that says why (B3).
  const offered: Finish[] = choice ? FINISHES.filter((f) => choice.finishes.includes(f)) : ["nonfoil", "foil"];
  const off: Finish | null = choice && offered.length === 1 && offered[0] !== "nonfoil" ? "nonfoil" : null;
  const chips: Finish[] = off ? [...offered, off] : offered;
  const finishNote = off ? (offered[0] === "foil" ? c.foilOnly : c.etchedOnly) : null;
  const spare = qty - need;

  function onFinishKey(e: React.KeyboardEvent, f: Finish) {
    const i = offered.indexOf(f);
    const step = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
    if (step === 0 || i === -1) return;
    e.preventDefault();
    const next = offered[Math.min(offered.length - 1, Math.max(0, i + step))];
    if (next === f) return;
    changed();
    setFinish(next);
    document.getElementById(`${titleId}-finish-${next}`)?.focus();
  }

  const step = "inline-flex h-[44px] w-[44px] md:h-[32px] md:w-[32px] items-center justify-center rounded-[8px] border border-solid border-[color:var(--border-strong)] bg-[color:var(--surface-sunken)] text-[16px] text-[color:var(--fg)] cursor-pointer disabled:cursor-default disabled:text-[color:var(--fg-disabled)]";

  return (
    <div
      ref={inertRef}
      className="fixed inset-0 z-50 flex items-end justify-center bg-[color-mix(in_oklab,var(--bg)_70%,transparent)] md:items-center md:bg-[color-mix(in_oklab,var(--bg)_74%,transparent)]"
      role="presentation"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={nameId}
        aria-busy={pending || undefined}
        tabIndex={-1}
        style={drag.style}
        onClick={(e) => e.stopPropagation()}
        // Phone: the bottom sheet, 16px top corners, top border only. Desktop: the 520px modal, centered.
        // One height from open to close (docs/agents/sheet-height.md): the printings load into it. The title and the buttons
        // stay put and the form between them scrolls.
        className={`relative flex ${HELD_PHONE} ${HELD_NARROW} w-full flex-col gap-[18px] overflow-hidden anim-sheet-in-phone rounded-[16px_16px_0_0] bg-[color:var(--surface)] px-[18px] pb-[18px] pt-[10px] outline-none [border-top:1px_solid_var(--border-strong)] md:w-[520px] md:rounded-[14px] md:px-[24px] md:pb-[20px] md:pt-[24px] md:[border:1px_solid_var(--border-strong)] md:[box-shadow:var(--modal-shadow)]`}
      >
        <SheetGrabber handlers={drag.handle} className={GRAB_AREA} barClassName="mb-[2px]" />
        <button
          type="button"
          aria-label={c.close}
          onClick={onClose}
          className="absolute right-[18px] top-[18px] hidden h-[36px] w-[36px] cursor-pointer items-center justify-center rounded-full border border-solid border-[color:var(--border-strong)] bg-transparent text-[13px] text-[color:var(--fg-muted)] disabled:cursor-default md:flex"
        >
          ✕
        </button>

        <div className="flex flex-none flex-col gap-[6px] md:pr-[44px]">
          <h3 id={titleId} className="m-0 font-display text-[19px] font-bold leading-[1.25] text-[color:var(--fg)] md:text-[21px]">{c.title}</h3>
          <span id={nameId} className="text-[15px] leading-[1.4] text-[color:var(--fg-body)]">{cardName}</span>
        </div>
        {/* The 6px inset keeps a chip's or a tile's focus ring inside this clip. */}
        <div className="-m-[6px] flex min-h-0 flex-1 flex-col gap-[18px] overflow-y-auto overscroll-contain p-[6px]">
          {typeof children === "function" ? children(form) : children}

          <div className="flex flex-col gap-[18px]">
            <div className="flex flex-col gap-[10px]">
              <div className="flex items-baseline justify-between gap-[10px]">
                <span className={MONO_LABEL}>{c.printing}</span>
                {choices ? (
                  <span className="font-mono text-[10px] text-[color:var(--fg-faint)]">{c.printingCount(choices.length)}</span>
                ) : null}
              </div>
              {choices === null ? (
                // The choices are read when the form opens: what the player holds of each printing is
                // the count the write is checked against.
                loadFailed ? null : <PrintingsLoading />
              ) : single ? (
                <SinglePrinting choice={choices[0]} />
              ) : (
                <PrintingRegion
                  role="choose"
                  tiles="confirm"
                  source="catalog"
                  layout="row"
                  id={`${titleId}-printings`}
                  printings={choices}
                  selected={selected}
                  cardName={cardName}
                  colorIdentity={[]}
                  onPick={pick}
                  autoFocus
                />
              )}
            </div>

            <div className="flex flex-col gap-[18px]" style={{ opacity: ready ? 1 : 0.4 }}>
              <div className="flex flex-col gap-[8px]">
                <span id={`${titleId}-finish`} className={MONO_LABEL}>{c.finish}</span>
                <div role="radiogroup" aria-labelledby={`${titleId}-finish`} className="flex flex-wrap items-center gap-[6px]">
                  {chips.map((f) => {
                    const on = ready && f === finish;
                    const isOff = f === off;
                    const usable = ready && !isOff && !pending;
                    return (
                      <button
                        key={f}
                        id={`${titleId}-finish-${f}`}
                        type="button"
                        role="radio"
                        aria-checked={on}
                        aria-disabled={!usable || undefined}
                        tabIndex={usable && (on || (finish === null && f === offered[0])) ? 0 : -1}
                        onClick={() => {
                          if (!usable || on) return;
                          changed();
                          setFinish(f);
                        }}
                        onKeyDown={(e) => usable && onFinishKey(e, f)}
                        className={`inline-flex h-[44px] items-center rounded-full border px-[13px] text-[12.5px] md:h-[32px] ${
                          isOff ? "border-dashed" : "border-solid"
                        } border-[color:var(--border-strong)] ${usable ? "cursor-pointer" : "cursor-default"} ${
                          on
                            ? "bg-[color:var(--accent)] font-semibold text-[color:var(--bg)]"
                            : isOff
                              ? "bg-transparent text-[color:var(--fg-locked)]"
                              : "bg-[color:var(--elevated)] text-[color:var(--fg)]"
                        }`}
                      >
                        {c.finishes[f]}
                      </button>
                    );
                  })}
                  {ready && finishNote ? <span className="text-[12px] text-[color:var(--fg-muted)]">{finishNote}</span> : null}
                </div>
              </div>

              <div className="flex flex-col gap-[8px]">
                <span id={howManyId} className={MONO_LABEL}>{c.howMany}</span>
                <div role="group" aria-labelledby={howManyId} className="flex flex-wrap items-center gap-[12px]">
                  <span className="flex items-center gap-[6px]">
                    <button
                      type="button"
                      aria-label={c.fewer}
                      disabled={!ready || pending || qty <= 1}
                      onClick={() => { changed(); setQty((q) => Math.max(1, q - 1)); }}
                      className={step}
                    >
                      −
                    </button>
                    <output
                      aria-live="polite"
                      className="inline-flex h-[44px] min-w-[48px] items-center justify-center rounded-[8px] border border-solid border-[color:var(--border-strong)] bg-[color:var(--bg)] font-mono text-[15px] text-[color:var(--fg)] md:h-[32px] md:min-w-[44px]"
                    >
                      {qty}
                    </output>
                    <button
                      type="button"
                      aria-label={c.more}
                      disabled={!ready || pending || qty >= MARK_BOUGHT_MAX}
                      onClick={() => { changed(); setQty((q) => Math.min(MARK_BOUGHT_MAX, q + 1)); }}
                      className={step}
                    >
                      +
                    </button>
                  </span>
                  <span className="text-[12.5px] text-[color:var(--fg-body)]">
                    {needLine ? needLine(need) : c.need(need)}
                    {spare > 0 ? <span className="text-[color:var(--fg-muted)]">{` · ${c.spare(spare)}`}</span> : null}
                  </span>
                </div>
                {typeof footer === "function" ? footer(form) : footer}
              </div>
            </div>
          </div>

          {/* Error placement W1: a form's answer is one banner, right above its buttons, whichever it says. */}
          {notice === "stale" || notice === "staleRemoved" ? (
            <div ref={bannerRef} role="status" tabIndex={-1} className={BANNER}>
              <WarningMark className="text-[12.5px] leading-[1.5]" />
              <span>
                <b className="font-semibold text-[color:var(--fg)]">{c.staleTitle}</b>{" "}
                {notice === "staleRemoved"
                  ? null
                  : need > 0 ? (staleLine?.owed ?? c.staleBody)(need) : staleLine?.done ?? c.staleBodyDone}
              </span>
            </div>
          ) : null}
          {notice === "failed" || loadFailed ? (
            <div role="alert" className={BANNER}>
              <WarningMark className="text-[12.5px] leading-[1.5]" />
              <span>
                <b className="font-semibold text-[color:var(--fg)]">{loadFailed ? c.loadFailedTitle : c.failedTitle}</b> {loadFailed ? c.loadFailedBody : c.failedBody}
              </span>
            </div>
          ) : null}
        </div>

        <div className="mt-[2px] flex flex-none gap-[10px] md:mt-0 md:justify-end md:border-0 md:border-t md:border-solid md:border-[color:var(--border)] md:pt-[16px]">
          <button
            type="button"
            // Waits: Cancel stays live. Closed before the answer, a refusal is the line under the row (error placement W3).
            onClick={onClose}
            className="inline-flex h-[46px] flex-1 cursor-pointer items-center justify-center rounded-[10px] border border-solid border-[color:var(--border-strong)] bg-transparent text-[14px] text-[color:var(--fg)] disabled:cursor-default disabled:text-[color:var(--fg-locked)] disabled:opacity-50 md:h-[40px] md:flex-none md:rounded-[8px] md:px-[18px]"
          >
            {c.cancel}
          </button>
          <button
            ref={primaryRef}
            type="button"
            onClick={() => void submit()}
            // aria-disabled, not native: the button keeps its focus (and is announced) while a
            // press does nothing; `submit` refuses without a printing and while pending, which
            // reads as `aria-busy`, never as disabled (Waits).
            aria-disabled={!ready || undefined}
            aria-busy={pending || undefined}
            className={`${BUSY_HOST} inline-flex h-[46px] flex-1 items-center justify-center whitespace-nowrap rounded-[10px] text-[14px] font-semibold md:h-[40px] md:flex-none md:rounded-[8px] md:px-[20px] ${
              ready
                ? `bg-[color:var(--accent)] text-[color:var(--bg)] cursor-pointer`
                : "cursor-default bg-[color:var(--elevated)] text-[color:var(--fg-locked)]"
            }`}
          >
            <SteadyLabel hold={[c.add(qty), c.choosePrinting]}>{ready ? c.add(qty) : c.choosePrinting}</SteadyLabel>
            <BusyEdge busy={pending} />
          </button>
        </div>
      </div>
    </div>
  );
}

/** B4: a card with one printing names it, with no picker; it is already the selection. */
function SinglePrinting({ choice }: { choice: PrintingChoice }) {
  // The ground; the art fades in over it (`ArtLayer`).
  const art = { background: identityGradient([]) };
  return (
    <div className="flex items-center gap-[12px] rounded-[9px] border border-solid border-[color:var(--border)] bg-[color:var(--surface-sunken)] px-[10px] py-[8px]">
      <span aria-hidden className="relative h-[56px] w-[40px] flex-none overflow-hidden rounded-[5px] shadow-[inset_0_0_0_1px_rgba(0,0,0,0.35)]" style={art}>
        {choice.imageUri ? <ArtLayer src={choice.imageUri} className="shadow-[inset_0_0_0_1px_rgba(0,0,0,0.35)]" /> : null}
      </span>
      <span className="flex min-w-0 flex-col gap-[2px]">
        <span className="text-[13px] text-[color:var(--fg)]">{choice.setName ?? choice.setCode.toUpperCase()}</span>
        <span className="font-mono text-[10.5px] text-[color:var(--fg-faint)]">
          {`${choice.setCode.toUpperCase()} #${choice.collectorNumber}`}
        </span>
      </span>
    </div>
  );
}
