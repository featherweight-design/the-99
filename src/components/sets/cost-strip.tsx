"use client";

// What finishing this set costs, and what the figure leaves out.
//
// THE FILTERS ARE THE SELECTOR. #330's one-selector rule is satisfied by having no
// per-cell control at all: the Send button follows the filters, so filtering to red rares
// makes it `Send 9` with the total recomputed. That is how a reader buys part of a set
// without a selection UI, and it is why there is no checkbox on 214 cells.
//
// ONE COUNT. The result line, this button's label and this sentence's denominator are
// three readings of the same filtered-cell computation, passed in rather than recomputed.

import { useState } from "react";
import { formatCents } from "../../lib/decks/price";
import { setPageCopy } from "../../lib/copy/set-collections";
import type { CostToComplete } from "../../lib/sets/cost";
import { Chevron } from "../ui/chevron";
import { useStoreInfo } from "../stores/store-provider";
import { storeCopy } from "../../lib/copy/store";
import { CopyLines } from "../copy-lines";
import { StoreDoor } from "../stores/store-door";
import { StorePasteRow } from "../stores/store-paste-row";

// Left-aligned on the phone (H15), where it wraps onto its own line and a right-pinned button
// sat apart from everything it acts on; right from `md`.
const SEND_CLASS = `inline-flex min-h-[44px] md:min-h-[32px] items-center rounded-[8px]
                   px-[14px] text-[13px] bg-[color:var(--fg)] text-[color:var(--bg)]
                   hover:opacity-90 transition-opacity`;

export function CostStrip({
  cost,
  href,
  sendCount,
  carts = [],
  scope = "base",
  staleAsOf = null,
  pasteLines = [],
  onCopyFailed,
}: {
  cost: CostToComplete;
  /**
   * The Mass Entry link over exactly the cells the filters left, or null when the filters
   * left none. The strip still renders in that case — the handoff draws a zero figure
   * rather than a strip that disappears — and the send action is what drops out.
   */
  href: string | null;
  /** How many cards the link actually carries, which the URL's size can cap below the total. */
  sendCount?: number;
  /** One link per cart when the list passes one cart's 99 cards; fewer than two draws the single button. */
  carts?: { href: string; cardCount: number }[];
  /** At 100% the same strip re-scopes to the extras rather than becoming a new control. */
  scope?: "base" | "extras";
  /** Set only when the feed itself trails. Staleness is a page fact, not a cell fact. */
  staleAsOf?: string | null;
  /** A store with no cart (store choice sets addendum, V3): the shown missing cards as `1 Name` lines for Copy the list. */
  pasteLines?: readonly { name: string; quantity: number }[];
  /** The page raises its toast when Copy the list is refused (W4). */
  onCopyFailed?: () => void;
}) {
  // R3 finding 6, move 3. The phone form is ONE 44px row that expands in place; the
  // desktop form is the card below, unchanged and always open.
  //
  // The caveat count is why truncating was not enough. This strip's height is the number
  // of pricing facts that happen to be true — up to four lines of them — so a head
  // containing it has a height nobody can predict, which is the ghost-Clear defect §28
  // already ruled out on the row below.
  const [expanded, setExpanded] = useState(false);
  // The store the figure is from (store preference). Only Mana Pool's feed keeps a history, so only there can a card be
  // known as never stocked; at another store a printing with no row has simply no price from it, the same words
  // `storeCopy.noStockAria` gives the cell, and the two counts read as one line.
  const store = useStoreInfo();
  const history = store.id === "manapool";
  const absent = history ? cost.absentCount : 0;
  // V4: with nothing priced, the store line already says "no prices from {store} for these", so no count repeats it.
  const noFigure = cost.pricedCount === 0 ? 0 : history ? cost.inconclusiveCount : cost.absentCount + cost.inconclusiveCount;
  // Three cases, and only the middle one is "no price". Nothing missing is a real zero.
  // Missing cards that cannot be costed is unavailable pricing, and $0.00 there would read
  // as a set that costs nothing to finish.
  const sending = sendCount ?? cost.missingCount;
  const total = cost.missingCount === 0
    ? formatCents(0)
    : cost.pricedCount === 0
      ? setPageCopy.cost.noneCostable
      : formatCents(cost.totalCents);

  const caveats = [
    absent > 0,
    noFigure > 0,
    cost.soldOutCount > 0,
    staleAsOf !== null,
  ].filter(Boolean).length;

  return (
    <div
      data-set-cost
      className="relative rounded-[10px]"
      style={{ background: "var(--surface-sunken)", border: "1px solid var(--border)" }}
    >
      {/* The phone's disclosure head. `md:hidden`: at desktop it is display:none, so it is out of the
          tab order as well as out of sight (a hidden BUTTON that stayed focusable would be a second control with the same job).
          3.6: the row stays as the head and the full form unfolds under it (grid rows 0fr to 1fr, 220ms ease-out, the
          chevron turning with it), rather than the row being swapped out in one frame. One button for both
          directions, so a keyboard reader never loses their place. */}
      <button
        type="button"
        data-set-cost-toggle
        onClick={() => setExpanded((e) => !e)}
        aria-expanded={expanded}
        aria-label={expanded
          ? setPageCopy.cost.collapseAria
          : setPageCopy.cost.expandAria(
              store.name,
              `${total} ${(scope === "extras"
                ? setPageCopy.cost.collapsedTailExtras
                : setPageCopy.cost.collapsedTail)(cost.pricedCount, cost.missingCount)}`,
              caveats,
              href !== null,
            )}
          className="flex h-[44px] w-full items-center gap-[8px] px-[12px] text-left md:hidden"
        >
          <span className="flex min-w-0 flex-1 items-baseline gap-[6px] font-mono text-[12px]">
            <span className="shrink-0" style={{ color: "var(--accent-text)" }}>{total}</span>
            <span className="min-w-0 truncate" style={{ color: "var(--fg-body)" }}>
              {(scope === "extras"
                ? setPageCopy.cost.collapsedTailExtras
                : setPageCopy.cost.collapsedTail)(cost.pricedCount, cost.missingCount)}
            </span>
          </span>
          {/* The caveats are not dropped, they are counted. A row that silently omitted
              "3 have never been stocked" would be a figure the reader cannot audit. */}
          {caveats > 0 ? (
            <span className="shrink-0 font-mono text-[10px]" style={{ color: "var(--fg-muted)" }}>
              {caveats}
            </span>
          ) : null}
          {/* The app's chevron size (H15 raised it from 11px, where it read as punctuation; bug
              batch 2026-10-12 set every chevron to one size, 13px). */}
          <Chevron kind="disclosure" open={expanded} className="shrink-0 motion-safe:transition-transform motion-safe:duration-[220ms]" style={{ color: "var(--fg-muted)" }} />
        </button>

      {/* The full form. Always open at desktop; on the phone it unfolds under the row above. Collapsed it is
          `invisible` (after the fold finishes), so its link and buttons leave the tab order. */}
      <div data-cost-fold className={`grid motion-safe:transition-[grid-template-rows,opacity,visibility] motion-safe:duration-[220ms] motion-safe:ease-out ${expanded ? "grid-rows-[1fr] opacity-100" : "invisible grid-rows-[0fr] opacity-0"} md:visible md:grid-rows-[1fr] md:opacity-100`}>
      <div className="min-h-0 overflow-hidden">
      <div
        className={`flex flex-wrap items-center
                    gap-x-[14px] gap-y-[8px] py-[10px] pl-[12px] pr-[12px] max-md:[border-top:1px_solid_var(--border)]`}
      >
      <span className="flex min-w-0 flex-col">
        {/* 3.6: on the phone the head row already says the figure and its gap, so the fold holds only what it adds. */}
        <span className="font-mono text-[10px] tracking-[0.08em] max-md:hidden" style={{ color: "var(--fg-faint)" }}>
          {scope === "extras" ? setPageCopy.cost.labelExtras : setPageCopy.cost.label}
        </span>
        <span className="flex flex-wrap items-baseline gap-[8px] max-md:hidden">
          <span className="font-mono text-[19px]" style={{ color: "var(--accent-text)" }}>
            {total}
          </span>
          {/* The gap is in the same sentence as the figure, never a footnote. */}
          <span className="font-mono text-[11px]" style={{ color: "var(--fg-muted)" }}>
            {scope === "extras"
              ? setPageCopy.cost.lineExtras(cost.pricedCount, cost.missingCount)
              : setPageCopy.cost.line(cost.pricedCount, cost.missingCount)}
          </span>
        </span>
        {/* Store choice sets addendum, V1: the store named once, in the Shopping strip's own words and door. */}
        <span data-set-cost-store="" className="font-mono text-[10px]" style={{ color: "var(--fg-locked)" }}>
          <CopyLines
            lines={[
              cost.pricedCount > 0 ? storeCopy.provenance(store) : storeCopy.provenanceUnpriced(store),
              ...(cost.pricedCount > 0 && store.figure === "market" ? [storeCopy.marketNote] : []),
            ]}
            sep=" · "
          />
          <StoreDoor />
        </span>
        {absent > 0 ? (
          <span className="font-mono text-[10px]" style={{ color: "var(--fg-locked)" }}>
            {setPageCopy.cost.unpriced(absent)}
          </span>
        ) : null}
        {noFigure > 0 ? (
          <span className="font-mono text-[10px]" style={{ color: "var(--fg-locked)" }}>
            {setPageCopy.cost.noFigure(noFigure, store.name)}
          </span>
        ) : null}
        {cost.soldOutCount > 0 ? (
          <span className="font-mono text-[10px]" style={{ color: "var(--fg-locked)" }}>
            {setPageCopy.cost.soldOut(cost.soldOutCount)}
          </span>
        ) : null}
        {staleAsOf ? (
          <span className="font-mono text-[10px]" style={{ color: "var(--fg-locked)" }}>
            {setPageCopy.cost.stale(staleAsOf)}
          </span>
        ) : null}
      </span>

      {/* The page's one filled button, and it takes bone rather than accent: accent is
          already doing `to buy` on every price tag below. Absent when there is nothing to
          send, which is not the same as a strip with no figure. */}
      {href && carts.length > 1 ? (
        carts.map((cart, index) => (
          <a
            key={cart.href}
            href={cart.href}
            target="_blank"
            rel="noreferrer noopener"
            aria-label={setPageCopy.cost.cartAria(store.name, index + 1, carts.length, cart.cardCount)}
            className={`${SEND_CLASS} ${index === 0 ? "md:ml-auto" : ""}`}
          >
            {setPageCopy.cost.cart(index + 1, carts.length)}
          </a>
        ))
      ) : href ? (
      <a
        href={href}
        target="_blank"
        rel="noreferrer noopener"
        aria-label={setPageCopy.cost.sendAria(store.name, sending, total)}
        className={`${SEND_CLASS} md:ml-auto`}
      >
        {setPageCopy.cost.send(store.name, sending)}
      </a>
      ) : null}
      </div>
      {/* V3: no cart at this store. The Shopping strip's foot: the line, then Copy the list and the store's paste page. */}
      {!store.cart && pasteLines.length > 0 ? (
        <div data-no-cart="" className="flex flex-col gap-[2px] px-[12px] pb-[6px] pt-[8px] [border-top:1px_solid_var(--border)]">
          <p className="m-0 text-[12.5px] leading-[1.5]" style={{ color: "var(--fg-muted)" }}>{storeCopy.noCart(store)}</p>
          <StorePasteRow store={store} lines={pasteLines} onFailed={onCopyFailed} />
        </div>
      ) : null}
      </div>
      </div>
    </div>
  );
}
