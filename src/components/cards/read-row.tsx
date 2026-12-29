"use client";

// FIND A DECK READ'S RESULT ROW (handoff R2 §4, P3 to P3i; the art and the included cut, addendum-one-cut): the deck over
// its commander's art, the read's one sentence with the deck's own cards as marks, and the row's actions. The read includes one
// cut, for the deck the player picks: Find a cut puts both cards of the swap over the art, and Swap in takes its place. Swap in
// and Add only are select/unselect, never a tick: pressing one turns the other off on that row, and pressing it again undoes it.
import { useState } from "react";
import Link from "next/link";

import { swapToolsCopy } from "../../lib/copy/swap-tools";
import type { FitsSentencePart } from "../../lib/swaps/fits-read";
import { CUT_STEPS, type CutStep } from "../../lib/swaps/fits-read-state";
import { MutationError } from "../ui/mutation-error";
import { held, waiting } from "../ui/pending-mark";
import { PreviewButton } from "../ui/preview-button";
import { ArtLayer } from "../ui/art-layer";
import { ART_CROP_TRIM } from "../ui/art-crop-trim";
import { LineShape } from "../ui/loading-shapes";
import { maybeCopy } from "../../lib/copy/maybe";
import { MaybeMark } from "../decks/maybe-mark";
import { useClock } from "../decks/precons/upgrade/wait-view";

const copy = swapToolsCopy.fits.read;

/** What the reader did on this row, this visit. */
export type RowAct = { kind: "swapped"; swapId: string } | { kind: "added"; toBuy: boolean } | { kind: "maybe" } | null;

/** The included cut on this row. `none`: used on another deck, or the deck has room for the card. */
export type RowCut = { state: "none" | "offer" | "failed" } | { state: "finding"; step: CutStep; waitedMs?: number } | { state: "found"; oracleId: string; reason: string };

const markClass =
  "inline bg-transparent border-0 p-0 cursor-pointer text-left font-[inherit] text-[length:inherit] leading-[inherit] text-[color:var(--fg)] [border-bottom:1px_dotted_var(--accent)]";

/**
 * A card the read names, drawn as the app's own name: it previews on hover (the surrounding
 * `HoverPreviewProvider`, the view's) and opens that card over the dialog on a press. Every inline name has
 * both (Hugh, 2026-10-12), except the card the read is for, whose art is already on screen: the caller hands
 * it no `imageUri`, so it keeps the press alone. `hover-art.test.ts` holds the rule.
 */
export function Mark({ id, name, imageUri, onOpenCard, className = markClass }: {
  id: string; name: string; imageUri: string | null; onOpenCard: (oracleId: string) => void; className?: string;
}) {
  return (
    <PreviewButton type="button" imageUri={imageUri} onClick={() => onOpenCard(id)} className={className}>
      {name}
    </PreviewButton>
  );
}

/** The usual share of the wait each step takes, and how long its own part of the bar takes to slow down. */
const STEP_SHARE: Record<CutStep, { flex: number; seconds: number }> = {
  reading: { flex: 2, seconds: 12 }, weighing: { flex: 6, seconds: 60 }, checking: { flex: 3, seconds: 30 },
};

/**
 * What finding a cut is doing now (Hugh, 2026-12-29: a still wait read as a broken one): the step in words, a clock, and a bar with a part
 * for each step, as a guided build draws its own. The run writes each step as it begins; the part it is on creeps and never fills. It stands
 * where the cut and its reason land, at their height, so a long deck name is cut short rather than wrapped.
 */
function CutProgress({ step, waitedMs, deckName }: { step: CutStep; waitedMs: number; deckName: string }) {
  // A view opened mid-way joins the clock where it is.
  const [startedAt] = useState(() => Date.now() - waitedMs);
  const clock = useClock(startedAt);
  const at = CUT_STEPS.indexOf(step);
  return (
    <div data-testid="read-row-progress" className="flex flex-col">
      <span aria-hidden className="flex items-center gap-[8px]">
        <span className="font-mono text-[9.5px] tracking-[0.12em] uppercase text-[color:var(--fg-locked)]">{copy.cutLabel}</span>
        <span className="anim-skeleton"><LineShape w={96} line={22} /></span>
        <span className="ml-auto font-mono text-[11px] text-[color:var(--fg-muted)]">{clock}</span>
      </span>
      <p role="status" className="m-0 truncate text-[12.5px] leading-[1.5] text-[color:var(--fg)]">{copy.cutSteps[step](deckName)}</p>
      <span aria-hidden className="mt-[10px] flex h-[3px] w-full gap-[3px]">
        {CUT_STEPS.map((k, i) => (
          <span key={k} className="h-full overflow-hidden rounded-full bg-[color:var(--border-strong)]" style={{ flex: `${STEP_SHARE[k].flex} 1 0` }}>
            {i <= at ? <span className={`block h-full rounded-full bg-[color:var(--accent)] ${i === at ? "anim-creep" : ""}`} style={i === at ? { animationDuration: `${STEP_SHARE[k].seconds}s` } : undefined} /> : null}
          </span>
        ))}
      </span>
    </div>
  );
}

export function ReadRow({
  deckId, deckName, commanders, commanderIds = [], parts, cut, names, images = {}, readCard = null, cardName, freeNow, act, settled = false, changed = null, busy, refused, refusedMessage = null, onSwap, onAdd, onMaybe, onOpenCard, onFindCut, inert = false, art = null, cardImage = null,
}: {
  /** The deck's commander, as an art crop. */
  art?: string | null;
  /** The incoming card's face. */
  cardImage?: string | null;
  deckId: string;
  deckName: string;
  commanders: string[];
  /** The commanders' oracle ids, in `commanders`' order: present, the line names them as cards. */
  commanderIds?: string[];
  parts: FitsSentencePart[];
  cut: RowCut;
  names: Record<string, string>;
  /** Each named card's hover art (`FitsReadPanel.images`). */
  images?: Record<string, string | null>;
  /** The card the read is for: its marks open it but never preview it, since its art is on screen. */
  readCard?: string | null;
  cardName: string;
  /** Free copies of the card now, from the list's re-read: none left, both actions are `to buy`. */
  freeNow: number;
  act: RowAct;
  /** The deck has taken the card since the read, not through this visit's press: both actions off. */
  settled?: boolean;
  /** The deck's inputs moved since the read (lock 6): a new Overview (P3g) or anything else (P10).
   *  The row is dimmed and tagged, and its actions are off: its cut may be gone. */
  changed?: "deck" | "overview" | null;
  /** An action on any row is in flight: every action waits for it. */
  busy: boolean;
  /** This row's last press was refused, and how. */
  refused: "swap" | "add" | "undo" | "maybe" | null;
  /** A Maybeboard refusal's own words (the action's message), shown as the row's line. */
  refusedMessage?: string | null;
  onSwap: () => void;
  onAdd: () => void;
  /** Send to Maybeboard (or its undo): parks the card on this deck's Maybeboard, claims no copy. */
  onMaybe?: () => void;
  onFindCut: () => void;
  onOpenCard: (oracleId: string) => void;
  /** The landing demo: the deck's name is text, so nothing leaves the page. */
  inert?: boolean;
}) {
  const swapped = act?.kind === "swapped";
  const added = act?.kind === "added";
  const parked = act?.kind === "maybe";
  const found = cut.state === "found" ? { ...cut, name: names[cut.oracleId] ?? "" } : null;
  const finding = cut.state === "finding";
  const toBuy = freeNow === 0;
  const artOf = (id: string) => (id === readCard ? null : images[id] ?? null);
  const named = commanderIds.length === commanders.length && commanders.length > 0;
  const commanderLine = named ? (
    <>
      {commanders.map((c, i) => (
        <span key={commanderIds[i]}>
          {i > 0 ? " & " : null}
          <Mark id={commanderIds[i]} name={c} imageUri={artOf(commanderIds[i])} onOpenCard={onOpenCard} className="inline bg-transparent border-0 p-0 cursor-pointer text-left font-[inherit] text-[length:inherit] leading-[inherit] text-[color:inherit] [border-bottom:1px_dotted_var(--border-strong)]" />
        </span>
      ))}
    </>
  ) : commanders.join(" & ");
  const actionBase =
    "inline-flex items-center justify-center h-[44px] rounded-[8px] px-[12px] text-[13px] leading-none whitespace-nowrap cursor-pointer border border-solid disabled:cursor-default aria-disabled:cursor-default md:h-[32px] md:rounded-[7px] md:px-[10px] md:text-[12.5px]";
  const swapOff = added || parked || settled || changed !== null;
  const addOff = swapped || parked || settled || changed !== null;
  const swapClass = swapped
    ? "bg-[color:var(--accent)] border-[color:var(--accent)] text-[color:var(--bg)] font-semibold"
    : swapOff
      ? "bg-transparent border-[color:var(--border-strong)] text-[color:var(--fg-locked)] opacity-50 font-medium"
      : toBuy
        ? "bg-transparent border-[color:var(--border-strong)] text-[color:var(--fg-muted)] font-medium"
        : "bg-transparent border-[color:var(--accent)] text-[color:var(--accent-text)] font-semibold";
  const addClass = added
    ? "bg-[color:var(--fg-body)] border-[color:var(--fg-body)] text-[color:var(--bg)] font-semibold"
    : addOff
      ? "bg-transparent border-[color:var(--border-strong)] text-[color:var(--fg-locked)] opacity-50 font-medium"
      : "bg-transparent border-[color:var(--border-strong)] text-[color:var(--fg-body)] font-medium";

  const staged = finding || found !== null;
  const findOff = added || parked || settled || changed !== null;
  const slot = "relative block w-[116px] max-[340px]:w-[104px] md:w-[136px] aspect-[63/88] flex-none overflow-hidden rounded-[7px]";
  const face = (id: string, label: string, src: string | null, extra: string) => (
    <button type="button" onClick={() => onOpenCard(id)} aria-label={label} className={`${slot} cursor-pointer border-0 bg-[color:var(--elevated)] p-0 shadow-[0_8px_22px_rgba(0,0,0,.55)] ${extra}`}>
      {src ? <ArtLayer src={src} /> : null}
    </button>
  );
  const tag = "font-mono text-[9.5px] uppercase tracking-[0.12em] text-[color:var(--fg)]";
  const primary = "col-span-2 md:col-span-1";
  return (
    <article
      data-testid="read-row"
      className={`flex flex-col overflow-hidden rounded-[10px] ${changed ? "opacity-[0.72]" : ""}`}
      style={{ background: "var(--surface-sunken)", border: `1px solid ${swapped ? "var(--accent)" : "var(--border)"}` }}
    >
      {/* The deck's commander, and over it the two cards of the swap once a cut is asked for. */}
      <div className="relative flex flex-col justify-end">
        <span aria-hidden className={`absolute inset-0 overflow-hidden bg-[color:var(--elevated)] ${ART_CROP_TRIM.box}`}>
          {art ? <ArtLayer src={art} style={{ backgroundPosition: "50% 3%", ...ART_CROP_TRIM.layer }} /> : null}
        </span>
        <span aria-hidden className="absolute inset-0" style={{ background: staged
          ? "linear-gradient(to bottom, color-mix(in srgb, var(--surface-sunken) 38%, transparent), color-mix(in srgb, var(--surface-sunken) 62%, transparent) 62%, var(--surface-sunken) 97%)"
          : "linear-gradient(to bottom, transparent 12%, color-mix(in srgb, var(--surface-sunken) 72%, transparent) 58%, var(--surface-sunken) 98%)" }} />
        {staged ? (
          <div data-testid="read-row-swap" className="relative flex items-center justify-center gap-[14px] pt-[16px] pb-[4px] md:gap-[20px]">
            <span className="flex flex-col items-center gap-[7px]">
              {!found ? (
                <span className={`${slot} border border-solid border-[color:var(--border-strong)] bg-[color:var(--elevated)]`}>
                  <span aria-hidden className="anim-skeleton absolute inset-[7px] flex flex-col gap-[6px]">
                    <span className="h-[9%] rounded-[3px] bg-[color:var(--border-strong)]" />
                    <span className="h-[46%] rounded-[3px] bg-[color:var(--border-strong)]" />
                    <span className="h-[7%] w-[70%] rounded-[3px] bg-[color:var(--border-strong)]" />
                    <span className="flex-1 rounded-[3px] bg-[color:var(--border-strong)]" />
                  </span>
                </span>
              ) : face(found.oracleId, `${copy.goesOut}: ${found.name}`, artOf(found.oracleId), swapped ? "grayscale outline-dashed outline-1 outline-[color:var(--border-dashed)]" : "")}
              <span className={tag}>{copy.goesOut}</span>
            </span>
            <span aria-hidden className="mb-[20px] flex size-[34px] flex-none items-center justify-center rounded-full border border-solid border-[color:var(--border-strong)] bg-[color:var(--surface-sunken)] font-mono text-[15px] text-[color:var(--fg)]">{"→"}</span>
            <span className="flex flex-col items-center gap-[7px]">
              {face(readCard ?? "", `${copy.comesIn}: ${cardName}`, cardImage, swapped ? "outline-solid outline-2 outline-[color:var(--accent)]" : "")}
              <span className={tag}>{copy.comesIn}</span>
            </span>
          </div>
        ) : <span aria-hidden className="block h-[78px] md:h-[84px]" />}
        <div className="relative flex min-w-0 flex-col gap-[3px] px-[12px] pt-[6px] pb-[8px] md:px-[14px]">
          {changed ? (
            <span data-testid="read-row-changed" className="self-start rounded-full px-[8px] py-[2px] font-mono text-[9.5px] uppercase tracking-[0.1em] text-[color:var(--fg-muted)] border border-dashed border-[color:var(--border-dashed)]">
              {changed === "overview" ? copy.changedTagOverview : copy.changedTag}
            </span>
          ) : null}
          {inert ? (
            <span className="self-start max-w-full truncate text-[15px] font-semibold text-[color:var(--fg)]">{deckName}</span>
          ) : (
            <Link href={`/decks/${deckId}`} aria-label={swapToolsCopy.fits.deckLinkAria(deckName)} className="self-start max-w-full truncate text-[15px] font-semibold text-[color:var(--fg)] underline underline-offset-2 decoration-[color:var(--border-strong)]">
              {deckName}
            </Link>
          )}
          <span data-testid="read-row-source" className="font-mono text-[10.5px] text-[color:var(--fg-muted)]">{commanderLine}</span>
        </div>
      </div>

      <div className="flex flex-col gap-[10px] px-[12px] pb-[12px] md:px-[14px] md:pb-[14px]">
      <p data-testid="read-row-sentence" className="m-0 text-[13px] leading-[1.6] text-[color:var(--fg-body)] [text-wrap:pretty]">
        {parts.map((p, i) =>
          "card" in p
            ? <Mark key={i} id={p.card} name={names[p.card] ?? cardName} imageUri={artOf(p.card)} onOpenCard={onOpenCard} />
            : "quote" in p
              ? <span key={i}>{`“${p.quote}”`}</span>
              : <span key={i}>{p.text}</span>,
        )}
      </p>

      {staged ? (
        <div className="min-h-[74px] border-t border-solid border-[color:var(--border)] pt-[9px]">
          {!found ? (
            <CutProgress step={cut.state === "finding" ? cut.step : "reading"} waitedMs={(cut.state === "finding" && cut.waitedMs) || 0} deckName={deckName} />
          ) : (
            <div className="flex flex-wrap items-baseline gap-x-[8px] gap-y-[2px]">
              <span className="font-mono text-[9.5px] tracking-[0.12em] uppercase text-[color:var(--fg-locked)]">{copy.cutLabel}</span>
              <span className={swapped ? "line-through decoration-[color:var(--fg-muted)]" : ""}>
                <Mark id={found.oracleId} name={found.name} imageUri={artOf(found.oracleId)} onOpenCard={onOpenCard} className="inline bg-transparent border-0 p-0 cursor-pointer text-left text-[13px] font-semibold text-[color:var(--fg)] [border-bottom:1px_dotted_var(--accent)]" />
              </span>
              {swapped ? <span className="font-mono text-[10.5px] text-[color:var(--fg-faint)] [text-wrap:balance]">{copy.cutNoteSwapped}</span> : null}
              {found.reason && !swapped ? <p data-testid="read-row-cut-reason" className="m-0 basis-full text-[12.5px] leading-[1.5] text-[color:var(--fg-body)] [text-wrap:pretty]">{found.reason}</p> : null}
            </div>
          )}
        </div>
      ) : null}

      <div className="grid grid-cols-[auto_1fr] gap-[8px] md:flex md:flex-wrap md:items-center">
        {/* One button through Find a cut, Finding… and Swap in, so focus stays on it. */}
        {cut.state === "none" ? null : (
          <button
            type="button"
            data-read-primary
            onClick={() => (finding || busy ? undefined : found ? onSwap() : onFindCut())}
            disabled={found ? swapOff && !swapped : !finding && findOff}
            {...(finding ? waiting(true) : held(busy))}
            aria-pressed={found ? swapped : undefined}
            aria-label={found ? (swapped ? copy.swappedAria(cardName, deckName, found.name) : copy.swapInAria(cardName, deckName, found.name)) : finding ? undefined : copy.findCutAria(cardName, deckName)}
            className={found || finding
              ? `${primary} ${actionBase} relative md:min-w-[146px] ${finding ? "border-[color:var(--accent)] bg-transparent font-semibold text-[color:var(--accent-text)]" : swapClass}`
              : `${primary} relative flex h-[44px] items-stretch rounded-[8px] border border-solid bg-transparent p-0 text-[13px] font-semibold cursor-pointer disabled:cursor-default aria-disabled:cursor-default md:h-[32px] md:rounded-[7px] md:text-[12.5px] ${findOff
                ? "border-[color:var(--border-strong)] text-[color:var(--fg-locked)] opacity-50"
                : "border-[color:var(--accent)] text-[color:var(--accent-text)]"}`}
          >
            {found ? (swapped ? copy.swapped : toBuy ? copy.swapInToBuy : copy.swapIn) : finding ? copy.finding : (
              <>
                <span className="flex flex-1 items-center justify-center px-[14px] md:px-[11px]">{copy.findCut}</span>
                <span className="flex items-center border-0 border-l border-solid border-current px-[11px] font-mono text-[10.5px] font-medium md:px-[8px]">{copy.included}</span>
              </>
            )}
          </button>
        )}
        <button type="button" onClick={() => (busy ? undefined : onAdd())} disabled={addOff && !added} {...held(busy)} aria-pressed={added}
          aria-label={added ? copy.addedAria(cardName, deckName) : copy.addOnlyAria(cardName, deckName)} className={`${actionBase} ${addClass}`}>
          {act?.kind === "added" ? (act.toBuy ? copy.addedToBuy : copy.added) : toBuy ? copy.addOnlyToBuy : copy.addOnly}
        </button>
        {onMaybe ? (
          <button type="button" data-read-maybe onClick={() => (busy ? undefined : onMaybe())} disabled={(swapped || added || settled || changed !== null) && !parked} {...held(busy)} aria-pressed={parked}
            aria-label={parked ? maybeCopy.onDeckBoardAria(cardName, deckName) : maybeCopy.sendToDeckAria(cardName, deckName)}
            className={`${actionBase} gap-[8px] ${parked
              ? "bg-[color-mix(in_oklab,var(--accent)_18%,transparent)] border-[color:var(--accent)] text-[color:var(--accent-text)] font-semibold"
              : swapped || added || settled || changed !== null
                ? "bg-transparent border-[color:var(--border)] text-[color:var(--fg-locked)] opacity-50 font-medium"
                : "bg-transparent border-[color:var(--border)] text-[color:var(--fg-muted)] font-medium"}`}>
            <MaybeMark size={15} />
            <span>{parked ? maybeCopy.onBoard : maybeCopy.send}</span>
          </button>
        ) : null}
        {added ? <p className="col-span-2 m-0 text-[12px] leading-[1.45] text-[color:var(--fg-muted)] [text-wrap:pretty] md:basis-full">{copy.addedNote(deckName)}</p> : null}
      </div>
      {cut.state === "failed" ? <MutationError message={copy.findCutFailed} /> : null}
      {refused ? <MutationError message={refused === "maybe" ? refusedMessage ?? maybeCopy.error.fallback : refused === "swap" ? copy.swapRefused : refused === "add" ? swapToolsCopy.fits.addRefused : copy.undoRefused} /> : null}
      </div>
    </article>
  );
}
