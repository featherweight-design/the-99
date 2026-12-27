"use client";

/**
 * The stand-ins sheet's rows, drawn from what they are handed: the card thumb, the group with its heading, the stand-in row, its
 * comparison and price, and the row a take leaves. Split from `stand-ins-sheet.tsx`, which holds the read, the take and the undo,
 * so a surface that may reach no server action (the landing demo) draws the very rows the sheet does.
 */
import { Fragment, useState, type Ref } from "react";

import { swapToolsCopy } from "../../lib/copy/swap-tools";
import type { PriceFact } from "../../lib/decks/price";
import { COMMA_CLASS, COMPARE_CLASS, GROUP_GAP_CLASS, ITEM_CLASS, TAG_CLASS, TYPE_CLASS, type Compare } from "../../lib/swaps/compare";
import type { SheetGroup, SheetRow } from "../../lib/swaps/sheet-model";
import { STAND_IN_GROUP_SHOWN } from "../../lib/swaps/stand-in-shown";
import { CardDetailTrigger, type Sibling } from "../cards/card-detail-context";
import { CopyLines } from "../copy-lines";
import { ArtLayer } from "../ui/art-layer";
import { AvailabilityMarker } from "../ui/availability-marker";
import { MutationError } from "../ui/mutation-error";
import { BUSY_HOST, PendingLabel, waiting } from "../ui/pending-mark";
import { SheetGroupHeading, SheetGroupToggle } from "../ui/sheet-group";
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
  "inline-flex items-center justify-center h-[44px] w-[72px] rounded-[8px] text-[13px] font-semibold md:h-auto md:w-auto md:rounded-[7px] md:px-[13px] md:py-[6px] md:text-[12.5px] leading-none bg-transparent cursor-pointer disabled:opacity-50 text-[color:var(--accent-text)] [border:1px_solid_var(--accent)] hover:bg-[color:color-mix(in_oklab,var(--accent)_10%,transparent)] transition-colors";
const QUIET =
  "ml-auto min-h-[44px] rounded-[8px] px-[14px] text-[13px] md:min-h-[32px] md:rounded-[7px] md:px-[11px] md:py-[6px] md:text-[12px] leading-none font-medium bg-transparent cursor-pointer aria-disabled:cursor-default text-[color:var(--fg-muted)] [border:1px_solid_var(--border-strong)] hover:text-[color:var(--fg)] transition-colors";

/**
 * The rows a group draws: all of them once expanded, else the first `STAND_IN_GROUP_SHOWN` plus a taken
 * row wherever it ranks. The stacked card's Prev/Next walks exactly these, so it never pages to a row the
 * sheet is not showing (d9, close-out ruling 8).
 */
export function shownRows(group: SheetGroup, expanded: boolean, keep: string | null): SheetRow[] {
  if (expanded || groupTotal(group) <= STAND_IN_GROUP_SHOWN) return group.rows;
  return group.rows.filter((r, i) => i < STAND_IN_GROUP_SHOWN || r.oracleId === keep);
}

/** The group's true size: `total` when the read was capped, else the rows it carries (the About figure). */
export const groupTotal = (group: SheetGroup) => group.total ?? group.rows.length;

/**
 * One type group (addendum §1b): its heading with the order note at the right, the rows `shownRows`
 * picks, and a `Show all {total}` text button that expands the group in place. The count is the group's
 * true size, never the capped read's: when the first read carried less than the whole group, the press
 * fetches the rest first and the button waits on it. A group no longer than it shows draws no toggle.
 *
 * The sheet CONTROLS it (`expanded`, `onToggle`), because the stacked card's Prev/Next pages the rows it
 * shows. Exported for the About page's stand-ins figure (E3), which draws one group without the sheet's
 * read and passes none of that: the group then holds its own open state, as it always did.
 */
export function StandInGroup({
  group, keep = null, expanded, fetching = false, onToggle, children,
}: {
  group: SheetGroup;
  keep?: string | null;
  expanded?: boolean;
  fetching?: boolean;
  onToggle?: () => void;
  children: (row: SheetRow) => React.ReactNode;
}) {
  const [own, setOwn] = useState(false);
  const all = expanded ?? own;
  const shown = shownRows(group, all, keep);
  const more = groupTotal(group) > STAND_IN_GROUP_SHOWN;
  return (
    <section className="flex flex-col" aria-label={group.heading}>
      <SheetGroupHeading label={group.heading} note={group.order} />
      <ul className="m-0 p-0 list-none">{shown.map(children)}</ul>
      {more ? (
        <SheetGroupToggle
          all={all}
          busy={fetching}
          onToggle={onToggle ?? (() => setOwn((v) => !v))}
          label={copy.showAll(groupTotal(group), group.noun)}
          fewer={copy.showFewer}
        />
      ) : null}
    </section>
  );
}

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

// Exported with StandInGroup (E3). A pure export: the sheet draws both unchanged.
export function StandInRow({ row, newestAsOf, take, siblings }: { row: SheetRow; newestAsOf: Date | null; take: RowTake; siblings: readonly Sibling[] }) {
  const preview = usePreviewRow(row.imageUri);
  return (
    <li className="border-b border-b-[color:var(--border)] border-[color:var(--border)]">
      <div
        data-testid="stand-in-row"
        {...preview}
        // A press stacks the card over the sheet at z-50, under this box (z-60 over a sheet), and a
        // pointer held still fires no leave: so the press puts the box away itself.
        onPointerDown={preview.onMouseLeave}
        className="grid grid-cols-[minmax(0,max-content)_auto_minmax(0,1fr)_72px] md:grid-cols-[minmax(0,1fr)_96px_64px] gap-x-[7px] gap-y-0 md:gap-x-[12px] items-center py-[10px] md:py-[9px]">
        <div className="flex flex-col gap-[3px] min-w-0">
          <div className="flex items-center gap-[7px] min-w-0">
            <Thumb imageUri={row.imageUri} side="row" />
            <span
              aria-hidden="true"
              className="flex-none w-[7px] h-[7px] rounded-full"
              style={row.free ? { background: "var(--success)" } : { border: "1px dashed var(--fg-faint)" }}
            />
            <CardDetailTrigger
              oracleId={row.oracleId}
              name={row.name}
              siblings={siblings}
              className="min-w-0 overflow-hidden text-ellipsis whitespace-nowrap text-left text-[13px] font-semibold bg-transparent border-0 p-0 cursor-pointer"
              style={{ color: "var(--fg)", borderBottom: "1px dotted var(--accent)" }}
            >
              {row.name}
            </CardDetailTrigger>
            {/* A free copy a draft holds: the shipped marker, read as `soft` (free, owned, held). */}
            {row.free && row.soft > 0 ? (
              // The row sets no meta type for the marker to inherit, so it is given its own: mono 10.5.
              <span className="flex-none font-mono text-[10.5px]">
                <AvailabilityMarker bareOne availability={{ owned: 1, hard: 0, soft: row.soft, free: 1, claims: [] }} seam="var(--surface-raised)" />
              </span>
            ) : null}
          </div>

        </div>
        {/* Addendum 3a: the price sits on the name line at every width. At 390 it follows the name at the name
          line's 7px (the name's column grows to its text and no further, and an empty column takes the rest), so
          a long name ellipsizes beside it; from md it has its own right-aligned column. */}
        <div className="col-start-2 row-start-1 flex md:justify-end">
          <PricePlate row={row} newestAsOf={newestAsOf} />
        </div>
        <div className="col-start-4 md:col-start-3 row-start-1 flex justify-end">
          {take.onTake ? (
            <button
              type="button"
              onClick={take.onTake}
              disabled={take.busy}
              aria-busy={take.taking || undefined}
              aria-label={copy.takeAria(row.name, take.cut)}
              className={`${APPLY} ${BUSY_HOST}`}
            >
              {/* The busy edge under the label, not a longer word: `Taking…` grew the button into the
                  price beside it (Hugh, 2026-10-03). The label keeps its box, so the button is as wide
                  busy as resting, and the accessible name is the aria-label's. */}
              <PendingLabel pending={take.taking}>{copy.take}</PendingLabel>
            </button>
          ) : null}
        </div>
        {/* Addendum 3a: the land facts line takes the row's full width under the name line, as a comparison does.
          A row left with nothing to say (its give-up said once in the lead) draws no second line. */}
        {row.body.length || row.muted.length ? (
          // Addendum §1a: what the row does in --fg-body, then what it costs or loses in --fg-muted. Hugh
          // (2026-09-26): the drawback starts its own line at every width, so the boundary between the mana
          // line and its cost is clear, as a spell row's LOSES starts its own group.
          <p className="col-span-full m-0 mt-[3px] pl-[43px] font-mono text-[10.5px] leading-[1.45] [text-wrap:pretty] text-[color:var(--fg-muted)]">
            {row.body.length ? <span className="text-[color:var(--fg-body)]"><CopyLines lines={row.body} sep=" · " /></span> : null}
            {row.muted.length ? <span data-drawback className="block"><CopyLines lines={row.muted} sep=" · " /></span> : null}
          </p>
        ) : null}
        {row.compare ? <Comparison compare={row.compare} /> : null}
      </div>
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
    </li>
  );
}

/**
 * A spell row's comparison (stand-in row addendum 3a): what it keeps, gains and loses, on its own grid row
 * across every column, indented to the name. Inline flow, so the line breaks only between items: a group
 * that fits a line stays whole, and a longer one continues on the next (READINESS E3). `fitCompare` wrote it
 * to 1 line at `md` and 2 below; the height cap is a backstop that `measure:swap-lines` proves never engages.
 */
function Comparison({ compare }: { compare: Compare }) {
  const groups = (["keeps", "gains", "loses"] as const).filter((k) => compare[k].length > 0);
  return (
    <p data-compare className={COMPARE_CLASS}>
      {compare.type ? (
        <>
          <span className={TYPE_CLASS}>{compare.type}</span>{" "}
        </>
      ) : null}
      {groups.map((k, gi) => (
        <Fragment key={k}>
          <span className={gi < groups.length - 1 ? GROUP_GAP_CLASS : undefined}>
            <span className="sr-only">{copy.compare[k]} </span>
            {compare[k].map((item, i) => (
              <Fragment key={item}>
                {i > 0 ? " " : null}
                <span className={ITEM_CLASS[k]}>
                  {i === 0 ? <span aria-hidden="true" className={TAG_CLASS[k]}>{copy.compare[k]}</span> : null}
                  {item}
                  {i < compare[k].length - 1 ? <span className={COMMA_CLASS}>,</span> : null}
                </span>
              </Fragment>
            ))}
          </span>
          {gi < groups.length - 1 ? " " : null}
        </Fragment>
      ))}
    </p>
  );
}

/** The row's price: `free`, or the shipped buy tag. Shared with the stacked card's footer. */
export function PricePlate({ row, newestAsOf }: { row: Pick<SheetRow, "free" | "cents" | "foilOnly">; newestAsOf: Date | null }) {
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
