// The figure that leads a row's type line or a tile's sub-line while `/collection` is sorted by
// price (design table `collection-price.md`). One component for both, so the four cases (a
// figure, a figure with its suffix, `no stock`, silence) are drawn by one definition.
//
// `--fg`, not `--accent`: the handoff's accent ink measured 4.25 to 4.46:1 in two themes at this
// size (README open item 1, ruled `--fg`). It sits in a line that truncates, so it never shrinks
// (`flex:none`) and the text after it gives way instead.

import { readCardPrice } from "../../lib/cards/copy-price";
import { collectionPriceCopy } from "../../lib/copy/collection-price";
import { priceCopy } from "../../lib/copy/price";
import { setPageCopy } from "../../lib/copy/set-collections";
import { storeCopy } from "../../lib/copy/store";
import { STORE_INFO, type StoreInfo } from "../../lib/stores/info";
import { formatCents } from "../../lib/cards/price-fact";

/** Null for silence: the caller draws its line exactly as it would on any other sort. */
// `noStockClassName` is the tile's: its figure is 600 while `no stock` draws at the row's 500
// (design table: "as the row"). The row passes one class for both.
export function PriceFigure({
  code,
  className,
  noStockClassName = className,
  suffixClassName = "",
}: {
  code: number | undefined;
  className: string;
  noStockClassName?: string;
  /** A tile hides the suffix on the phone, where it has no room; it is still spoken. */
  suffixClassName?: string;
}) {
  const price = readCardPrice(code);
  if (price === null) return null;
  if ("none" in price) {
    return (
      <span aria-hidden className={`flex-none tabular-nums ${noStockClassName}`} style={{ color: "var(--fg-muted)" }}>
        {setPageCopy.cell.noStock}
      </span>
    );
  }
  // `max` takes the one suffix slot when a cheaper copy exists; the finish is then spoken only.
  const suffix = price.mixed ? collectionPriceCopy.maxSuffix : price.finish ? priceCopy.tag[price.finish] : null;
  return (
    <span aria-hidden className={`flex-none tabular-nums ${className}`} style={{ color: "var(--fg)" }}>
      {formatCents(price.cents)}
      {suffix ? <span className={`font-normal ${suffixClassName}`} style={{ color: "var(--fg-muted)" }}>{` ${suffix}`}</span> : null}
    </span>
  );
}

/** The clause the row or tile name gains, last, wherever the price is drawn. Null for silence. */
export function priceSpoken(code: number | undefined, store: StoreInfo = STORE_INFO.manapool): string | null {
  const price = readCardPrice(code);
  if (price === null) return null;
  // The store the figure is from (store preference) names it, and names the no-figure states as the tag does.
  if ("none" in price) return storeCopy.noStockAria(store, price.none);
  const figure = price.finish ? `${formatCents(price.cents)} ${priceCopy.tag[price.finish]}` : formatCents(price.cents);
  return price.mixed ? collectionPriceCopy.aria.mixed(figure, store.name) : collectionPriceCopy.aria.priced(figure, store.name);
}
