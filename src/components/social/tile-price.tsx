// A picker tile's price (friend-trades addendum P1 to P4): the PriceTag's look on a bare figure in cents. `PriceTag`
// takes a feed row and draws its own dashed "no stock" state; a trade tile has only `TradePrices.cents`, and a card
// with no figure draws nothing (P3): a dash or a reserved slot would claim something the feed never said.
import { formatCents } from "../../lib/cards/price-fact";

/** The BuyTag tile plate: the canvas at 92%, so the figure reads on any art. */
const PLATE = "color-mix(in oklab, var(--bg) 92%, transparent)";

export function TilePrice({ cents }: { cents: number | null | undefined }) {
  if (cents == null) return null;
  return (
    <span
      aria-hidden
      data-testid="trade-pick-price"
      className="pointer-events-none absolute bottom-[5px] left-[5px] z-10 inline-flex h-[17px] items-center rounded-[4px] px-[5px] font-mono text-[10px] font-medium tabular-nums leading-none text-[color:var(--accent-text)] [border:1px_solid_var(--accent-dim)]"
      style={{ background: PLATE }}
    >
      {formatCents(cents)}
    </span>
  );
}
