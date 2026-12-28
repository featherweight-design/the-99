"use client";

/**
 * The stand-ins sheet's rows (three-picks round, Dec 27, 2026): the card being replaced, a pick, a one-line row, and
 * the row a take leaves. Each takes its data and its Take press as props and reads no session, action or per-user
 * module, so a public page can draw the same rows from sample data (`check:public-reads`).
 */
import type { ReactNode, Ref } from "react";

import { swapToolsCopy } from "../../lib/copy/swap-tools";
import type { PriceFact } from "../../lib/decks/price";
import type { StandInMore, StandInPick, StandInRow } from "../../lib/swaps/sheet-model";
import { CardDetailTrigger, type Sibling } from "../cards/card-detail-context";
import { ManaText } from "../cards/mana-text";
import { ArtLayer } from "../ui/art-layer";
import { AvailabilityMarker } from "../ui/availability-marker";
import { MutationError } from "../ui/mutation-error";
import { BUSY_HOST, PendingLabel, waiting } from "../ui/pending-mark";
import { BuyTag } from "./buy-tag";
import { usePreviewRow } from "./hover-preview";

const copy = swapToolsCopy.sheet;

/**
 * The card's art, or the design table's placeholder hatch when the catalog has none. The two thumbs hatch
 * differently, as suggestion-card.tsx's cut and add do: the head's (the card leaving) in --border over
 * --surface-raised, a row's (a card arriving) in --elevated over --border.
 */
const HATCH = {
  head: "repeating-linear-gradient(135deg, var(--border) 0 3px, var(--surface-raised) 3px 6px)",
  row: "repeating-linear-gradient(135deg, var(--elevated) 0 3px, var(--border) 3px 6px)",
} as const;

export function Thumb({ imageUri, side }: { imageUri: string | null; side: keyof typeof HATCH }) {
  const border = side === "head" ? "var(--border-strong)" : "var(--border-dashed)";
  return (
    <span
      aria-hidden="true"
      className="relative flex-none w-[22px] h-[31px] overflow-hidden rounded-[3px]"
      style={{
        border: `1px solid ${border}`,
        // The hatch where there is no art; with art, a plain ground it fades in over (`ArtLayer`).
        background: imageUri ? "var(--surface-raised)" : HATCH[side],
      }}
    >
      {imageUri ? <ArtLayer src={imageUri} /> : null}
    </span>
  );
}

/** A price as the fact BuyTag reads, so the tag draws it exactly as it does on the row. */
const factOf = (cents: number, foilOnly: boolean, asOf: Date): PriceFact =>
  ({ cents: foilOnly ? null : cents, foilCents: foilOnly ? cents : null, etchedCents: null, asOf });

export const APPLY =
  "inline-flex items-center justify-center h-[44px] w-[72px] rounded-[8px] text-[13px] font-semibold md:h-[32px] md:w-[64px] md:rounded-[7px] md:text-[12.5px] leading-none bg-transparent cursor-pointer disabled:opacity-50 text-[color:var(--accent-text)] [border:1px_solid_var(--accent)] hover:bg-[color:color-mix(in_oklab,var(--accent)_10%,transparent)] transition-colors";
const QUIET =
  "ml-auto min-h-[44px] rounded-[8px] px-[14px] text-[13px] md:min-h-[32px] md:rounded-[7px] md:px-[11px] md:py-[6px] md:text-[12px] leading-none font-medium bg-transparent cursor-pointer aria-disabled:cursor-default text-[color:var(--fg-muted)] [border:1px_solid_var(--border-strong)] hover:text-[color:var(--fg)] transition-colors";

/** What the sheet knows about one row's Take: the press in flight, a refusal, or a throw. */
export type RowTake = {
  /** Null once a take has landed on another row: Take is removed, not disabled (R2). */
  onTake: (() => void) | null;
  taking: boolean;
  /** A take is in flight on some row: every Take waits for it, so one sheet makes one swap. */
  busy: boolean;
  refused: { body: string; onReread: () => void; onClose: () => void } | null;
  error: string | null;
  cut: string;
};

/**
 * The card being replaced, previewed on hover like every stand-in below it (Hugh's staging walk,
 * 2026-10-03). Its own component because `usePreviewRow` reads the provider's context, and the sheet
 * renders that provider itself. A press puts the box away, as a stand-in row's does: the card it opens
 * stacks under the preview, and a pointer held still fires no leave.
 */
export function ReplacingLine({ imageUri, children }: { imageUri: string | null; children: React.ReactNode }) {
  const preview = usePreviewRow(imageUri);
  return (
    <div
      data-testid="stand-ins-replacing"
      {...preview}
      onPointerDown={preview.onMouseLeave}
      className="flex flex-wrap items-center gap-x-[9px] gap-y-[6px]"
    >
      {children}
    </div>
  );
}

/** Rules text clamped to a few lines, its symbols drawn; the card itself opens on a press. */
function Rules({ text, lines }: { text: string; lines: 3 | 4 }) {
  return (
    <p className={`m-0 text-[12.5px] leading-[1.5] ${lines === 3 ? "line-clamp-3" : "line-clamp-4"}`} style={{ color: "var(--fg-body)" }}>
      <ManaText text={text} />
    </p>
  );
}

/** A card's picture at reading size: it opens the card and previews it on hover, as its name does. */
function CardFace({ card, side, siblings, className }: {
  card: { oracleId: string; name: string; imageUri: string | null }; side: keyof typeof HATCH; siblings?: readonly Sibling[]; className: string;
}) {
  return (
    <CardDetailTrigger
      oracleId={card.oracleId} name={card.name} siblings={siblings} imageUri={card.imageUri} preview
      className={`relative flex-none self-start aspect-[63/88] cursor-pointer overflow-hidden p-0 ${className}`}
      style={{ background: card.imageUri ? "var(--surface-raised)" : HATCH[side] }}
    >
      {card.imageUri ? <ArtLayer src={card.imageUri} /> : null}
    </CardDetailTrigger>
  );
}

const NAME = "min-w-0 max-w-full truncate bg-transparent border-0 p-0 text-left font-semibold cursor-pointer";

/** The card being replaced: its picture, name, price and what it does, so a pick reads against it. */
export function ReplacedCard({ card, label, rules, price, children }: {
  card: { oracleId: string; name: string; imageUri: string | null };
  label: string;
  /** Its rules text, or null until the list has been read: the lines are held open. */
  rules: string | null;
  price: ReactNode;
  children?: ReactNode;
}) {
  const preview = usePreviewRow(card.imageUri);
  return (
    <section
      data-testid="stand-ins-replacing"
      className="flex gap-[12px] md:gap-[14px] p-[12px] rounded-[10px] border border-[color:var(--border)]"
      style={{ background: "var(--bg)" }}
    >
      <CardFace card={card} side="head" className="w-[72px] md:w-[92px] rounded-[5px]" />
      <div className="flex min-w-0 flex-1 flex-col gap-[6px]">
        <span className="truncate font-mono text-[9.5px] tracking-[0.12em] uppercase" style={{ color: "var(--fg-faint)" }}>{label}</span>
        <span className="flex items-start justify-between gap-[10px]">
          {/* A press puts the preview away: the card it opens stacks under it, and a pointer held still fires no leave. */}
          <span className="flex min-w-0" {...preview} onPointerDown={preview.onMouseLeave}>
            <CardDetailTrigger oracleId={card.oracleId} name={card.name} imageUri={card.imageUri} className={`${NAME} text-[14.5px]`} style={{ color: "var(--fg)" }}>
              {card.name}
            </CardDetailTrigger>
          </span>
          <span className="flex flex-none flex-col items-end gap-[3px]">{price}</span>
        </span>
        {rules === null ? (
          <span aria-hidden="true" data-testid="replacing-rules-loading" className="flex h-[75px] flex-col gap-[9px] pt-[4px]">
            {["w-full", "w-[92%]", "w-[96%]", "w-[60%]"].map((w) => (
              <span key={w} className={`block h-[10px] rounded-[3px] ${w}`} style={{ background: "var(--surface-raised)" }} />
            ))}
          </span>
        ) : rules ? <Rules text={rules} lines={4} /> : null}
        {children}
      </div>
    </section>
  );
}

const Soft = ({ row }: { row: StandInRow }) =>
  // A free copy a draft holds: the shipped marker, read as `soft` (free, owned, held).
  row.free && row.soft > 0 ? (
    <span className="flex-none font-mono text-[10.5px]">
      <AvailabilityMarker bareOne availability={{ owned: 1, hard: 0, soft: row.soft, free: 1, claims: [] }} seam="var(--surface-raised)" />
    </span>
  ) : null;

function TakeButton({ row, take }: { row: StandInRow; take: RowTake }) {
  if (!take.onTake) return null;
  return (
    <button
      type="button"
      onClick={take.onTake}
      disabled={take.busy}
      aria-busy={take.taking || undefined}
      aria-label={copy.takeAria(row.name, take.cut)}
      className={`${APPLY} flex-none ${BUSY_HOST}`}
    >
      {/* The busy edge under the label, not a longer word: `Taking…` grew the button into the price beside it
          (Hugh, 2026-10-03). The label keeps its box, so the button is as wide busy as resting. */}
      <PendingLabel pending={take.taking}>{copy.take}</PendingLabel>
    </button>
  );
}

/** One line of what a pick keeps, costs or is known for, after its mark. */
function Fact({ mark, tone, children }: { mark: string; tone: "keeps" | "costs"; children: ReactNode }) {
  return (
    <span data-fact={tone} className="flex gap-[6px]" style={{ color: tone === "keeps" ? "var(--fg)" : "var(--fg-muted)" }}>
      <span aria-hidden="true" className="flex-none" style={tone === "keeps" ? { color: "var(--success)" } : undefined}>{mark}</span>
      <span className="min-w-0 [overflow-wrap:anywhere] [text-wrap:pretty]">{children}</span>
    </span>
  );
}

/** A pick: a card close enough to stand behind, with its text, what it saves, what it keeps and what it costs. */
export function StandInPickRow({ row, best, newestAsOf, take, siblings }: {
  row: StandInPick;
  /** The first pick, marked as the closest match. */
  best: boolean;
  newestAsOf: Date | null;
  take: RowTake;
  siblings: readonly Sibling[];
}) {
  return (
    <li className="border-b border-b-[color:var(--border)] border-[color:var(--border)]">
      <div data-testid="stand-in-pick" className="flex gap-[12px] md:gap-[14px] py-[14px]">
        <CardFace card={row} side="row" siblings={siblings} className="w-[84px] md:w-[104px] rounded-[5px] md:rounded-[6px]" />
        <div className="flex min-w-0 flex-1 flex-col gap-[6px]">
          <div className="flex items-start justify-between gap-[10px]">
            <span className="flex min-w-0 flex-col gap-[3px]">
              {best ? (
                <span className="font-mono text-[9.5px] tracking-[0.12em] uppercase" style={{ color: "var(--accent-text)" }}>{copy.closestMatch}</span>
              ) : null}
              <CardDetailTrigger oracleId={row.oracleId} name={row.name} siblings={siblings} imageUri={row.imageUri} preview className={`${NAME} text-[14.5px]`} style={{ color: "var(--fg)" }}>
                {row.name}
              </CardDetailTrigger>
            </span>
            <span className="flex flex-none flex-col items-end gap-[3px]">
              <PricePlate row={row} newestAsOf={newestAsOf} />
              {row.saves ? <span className="font-mono text-[10.5px]" style={{ color: "var(--success)" }}>{row.saves}</span> : null}
              <Soft row={row} />
            </span>
          </div>
          {row.rules ? <Rules text={row.rules} lines={3} /> : null}
          <div className="flex items-end justify-between gap-[10px]">
            <span className="flex min-w-0 flex-col gap-[2px] text-[12.5px] leading-[1.45]">
              {row.keeps.map((line) => <Fact key={line} mark="✓" tone="keeps">{line}</Fact>)}
              {row.costs.map((line) => <Fact key={line} mark="–" tone="costs">{line}</Fact>)}
              {row.played ? <Fact mark="·" tone="costs">{row.played}</Fact> : null}
            </span>
            <TakeButton row={row} take={take} />
          </div>
        </div>
      </div>
      <TakeAnswer take={take} />
    </li>
  );
}

/** A one-line row behind `See N more`: a small picture, the name, the price and Take. */
export function StandInMoreRow({ row, newestAsOf, take, siblings }: { row: StandInMore; newestAsOf: Date | null; take: RowTake; siblings: readonly Sibling[] }) {
  const preview = usePreviewRow(row.imageUri);
  return (
    <li className="border-b border-b-[color:var(--border)] border-[color:var(--border)]">
      <div
        data-testid="stand-in-row"
        {...preview}
        // A press stacks the card over the sheet at z-50, under this box (z-60 over a sheet), and a
        // pointer held still fires no leave: so the press puts the box away itself.
        onPointerDown={preview.onMouseLeave}
        className="flex items-center gap-[10px] py-[8px]"
      >
        <CardDetailTrigger
          oracleId={row.oracleId} name={row.name} siblings={siblings}
          className="flex min-w-0 flex-1 items-center gap-[10px] p-0 text-left cursor-pointer min-h-[44px] md:min-h-[34px]"
        >
          <span
            aria-hidden="true"
            className="relative h-[34px] w-[25px] flex-none overflow-hidden rounded-[3px]"
            style={{ background: row.imageUri ? "var(--surface-raised)" : HATCH.row }}
          >
            {row.imageUri ? <ArtLayer src={row.imageUri} /> : null}
          </span>
          <span className="flex min-w-0 flex-col gap-[2px]">
            <span className="truncate text-[13px] font-semibold" style={{ color: "var(--fg)" }}>{row.name}</span>
            {row.note ? <span className="truncate text-[12px]" style={{ color: "var(--fg-muted)" }}>{row.note}</span> : null}
          </span>
        </CardDetailTrigger>
        <Soft row={row} />
        <span className="flex-none"><PricePlate row={row} newestAsOf={newestAsOf} /></span>
        <TakeButton row={row} take={take} />
      </div>
      <TakeAnswer take={take} />
    </li>
  );
}

/** What a take that did not land says, under its row: the refusal panel, or the line for one that threw. */
function TakeAnswer({ take }: { take: RowTake }) {
  return (
    <>
      {take.refused ? (
        <div
          role="alert"
          className="flex flex-col gap-[7px] mb-[10px] px-[14px] py-[12px] rounded-[9px] border border-[color:var(--avail-over-border)]"
          style={{ background: "var(--surface)" }}
        >
          <span className="flex items-center gap-[8px]">
            <span
              aria-hidden="true"
              className="flex items-center justify-center w-[15px] h-[15px] rounded-[4px] font-mono text-[10px] border border-[color:var(--danger)] text-[color:var(--critical-fg)]"
            >
              !
            </span>
            <span className="font-mono text-[9.5px] tracking-[0.12em] uppercase" style={{ color: "var(--critical-fg)" }}>{copy.refused.tag}</span>
          </span>
          <b className="text-[13.5px] font-semibold leading-[1.35]" style={{ color: "var(--fg)" }}>{copy.refused.heading}</b>
          <p className="m-0 text-[12.5px] leading-[1.55] [text-wrap:pretty]" style={{ color: "var(--fg-body)" }}>{take.refused.body}</p>
          <span className="flex flex-wrap gap-[8px] mt-[4px]">
            <button
              type="button"
              onClick={take.refused.onReread}
              className="inline-flex items-center justify-center h-[44px] px-[14px] rounded-[8px] text-[13px] md:h-auto md:px-[13px] md:py-[6px] md:rounded-[7px] md:text-[12.5px] leading-none font-semibold bg-transparent cursor-pointer text-[color:var(--accent-text)] [border:1px_solid_var(--accent)]"
            >
              {copy.refused.reread}
            </button>
            <button
              type="button"
              onClick={take.refused.onClose}
              className="min-h-[44px] px-[10px] rounded-[8px] text-[13px] md:min-h-[30px] md:px-[6px] md:py-[4px] md:rounded-[7px] md:text-[12px] leading-none font-medium bg-transparent border-0 cursor-pointer text-[color:var(--fg-muted)] hover:text-[color:var(--fg)] transition-colors"
            >
              {copy.refused.close}
            </button>
          </span>
        </div>
      ) : null}
      {take.error ? <MutationError message={take.error} /> : null}
    </>
  );
}

/** The row's price: `free`, or the shipped buy tag. Shared with the stacked card's footer. */
export function PricePlate({ row, newestAsOf }: { row: Pick<StandInRow, "free" | "cents" | "foilOnly">; newestAsOf: Date | null }) {
  if (row.free) {
    return (
      <span
        className="font-mono text-[9.5px] rounded-[4px] px-[6px] py-[1px]"
        style={{ color: "var(--success)", background: "color-mix(in oklab, var(--success) 13%, transparent)" }}
      >
        {copy.free}
      </span>
    );
  }
  return row.cents !== null && newestAsOf
    ? <BuyTag variant="row" price={factOf(row.cents, row.foilOnly, newestAsOf)} newestAsOf={newestAsOf} />
    : null;
}

/** The pressed row once its take has landed (suggestion-card's applied row, stamped `taken`). */
export function TakenRow({ cut, add, busy, error, onUndo, rowRef }: { cut: string; add: string; busy: boolean; error: string | null; onUndo: () => void; rowRef?: Ref<HTMLDivElement> }) {
  return (
    <li className="border-b border-b-[color:var(--border)] border-[color:var(--border)]">
      <div
        ref={rowRef}
        // Where focus lands once a take replaces the row it was on (see `StandInsSheet`).
        tabIndex={-1}
        data-testid="stand-in-taken"
        className="flex flex-wrap items-center gap-[9px] my-[8px] px-[12px] py-[10px] rounded-[9px] border border-[color:var(--success)]"
        style={{ background: "var(--surface)" }}
      >
        <span className="flex flex-none items-center gap-[6px]">
          <span
            aria-hidden="true"
            className="flex items-center justify-center w-[15px] h-[15px] rounded-[4px] text-[9px] border border-[color:var(--success)] text-[color:var(--success)]"
          >
            ✓
          </span>
          <span className="font-mono text-[9.5px] tracking-[0.1em] uppercase" style={{ color: "var(--success)" }}>{copy.taken}</span>
        </span>
        <span className="min-w-0 text-[13px]" style={{ color: "var(--fg-body)" }}>
          {cut} <span className="font-mono" style={{ color: "var(--success)" }}>→</span>{" "}
          <b className="font-semibold" style={{ color: "var(--fg)" }}>{add}</b>
        </span>
        <button type="button" onClick={busy ? undefined : onUndo} {...waiting(busy)} aria-label={swapToolsCopy.row.undoSwapAria(cut, add)} className={QUIET}>
          {swapToolsCopy.row.undoSwap}
        </button>
      </div>
      {error ? <MutationError message={error} /> : null}
    </li>
  );
}
