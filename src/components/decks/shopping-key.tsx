"use client";

/**
 * The Shopping head's key with I got it on (R2 review, A10; one grid since the foil addendum R3): `⇄ cheaper stand-ins`,
 * the friend-spare item's position, `[buy] press to add` and the outlined `over $N`, as `MarkKey` entries: one wrapping
 * row from md and three columns on the phone, the mark key's grid. The spare item names the other-ways press's
 * glyph while a friend holds a spare (Social R2 PR A), and is the key's only item with I got it off. Its own
 * host, because `StandInLimit` returns null without the swap tools, and the buy item draws then too: alone. With I got
 * it off this draws the spare item alone or nothing, and `StandInLimit` keeps main's ⇄ line (E1).
 */
import { addPanelCopy } from "../../lib/copy/decks-builder";
import { gotItCopy } from "../../lib/copy/i-got-it";
import { useSwapTools } from "../../lib/swaps/context";
import { swapToolsCopy } from "../../lib/copy/swap-tools";
import { formatLimit } from "../../lib/swaps/limit";
import { OVER_LIMIT_RING } from "./buy-tag";
import { useGotIt } from "./got-it-context";
import { SpareKeyItem, useSpareKeyEntries } from "../social/spare-key-item";
import { MarkKey, type MarkKeyEntry } from "./mark-key";

const ITEM = "flex items-center gap-[7px] font-mono text-[10.5px] leading-[1.5] text-[color:var(--fg-faint)]";

/** `⇄ cheaper stand-ins`, the swap tools' item. */
export function swapEntry(): MarkKeyEntry {
  return {
    id: "swap",
    sample: <span className="w-[18px] text-center text-[15px] leading-none text-[color:var(--warning)]">⇄</span>,
    word: gotItCopy.row.keySwap,
  };
}

/** `[buy] press to add`: the filled buy plate. */
export function buyEntry(): MarkKeyEntry {
  return {
    id: "buy",
    sample: (
      <span className="rounded-[3px] px-[4px] text-[color:var(--warning)] bg-[color-mix(in_oklab,var(--warning)_13%,transparent)]">
        {addPanelCopy.unowned.tag}
      </span>
    ),
    word: gotItCopy.row.keyBuy,
  };
}

/** `[buy] over $N`: the outlined plate. Only with the swap tools, which are what mark a row over a limit. */
export function overEntry(limitCents: number): MarkKeyEntry {
  return {
    id: "over",
    testId: "shopping-key-over",
    sample: <OverPlate />,
    word: swapToolsCopy.row.over(formatLimit(limitCents)),
  };
}

function OverPlate() {
  return (
    <span className="rounded-[3px] px-[4px] text-[color:var(--warning)]" style={{ boxShadow: OVER_LIMIT_RING }}>
      {addPanelCopy.unowned.tag}
    </span>
  );
}

export function ShoppingKey({ shoppingCount }: { shoppingCount: number }) {
  const gotIt = useGotIt();
  const tools = useSwapTools();
  // A friend's spare names its glyph with I got it off too (Social R2 PR A): the press draws it either way.
  const spares = useSpareKeyEntries({});
  if ((!gotIt && spares.length === 0) || shoppingCount === 0) return null;
  // Keys addendum K3: three columns below md, lined up with the mark key under it in the same keys box, and one wrapping
  // line from md. The items keep the shipped order: stand-ins, the spare items, buy, over.
  const entries: MarkKeyEntry[] = [];
  if (gotIt && tools) entries.push(swapEntry());
  entries.push(...spares);
  if (gotIt) {
    entries.push(buyEntry());
    if (tools) entries.push(overEntry(tools.limitCents));
  }
  return (
    <div data-testid="shopping-key">
      <MarkKey marks={entries} regionAria={gotItCopy.row.keyRegionAria} phoneColumns={3} />
    </div>
  );
}

/**
 * The key's `over $N` item (Social R2 PR 7, every width since the foil addendum R3): an outlined buy plate and `over $N`,
 * the one place the limit is drawn now that it no longer stacks on the tag (below `md` and from `lg`; the md-to-lg band
 * still stacks it). Only with the swap tools, which are what mark a row over a limit.
 */
export function ShoppingKeyOver() {
  const tools = useSwapTools();
  if (!tools) return null;
  return (
    <span className={ITEM} data-testid="shopping-key-over">
      <OverPlate />
      {swapToolsCopy.row.over(formatLimit(tools.limitCents))}
    </span>
  );
}

/**
 * The key's spare item on its own, for the all-decks cart: drawn while a friend has a spare of a line (S5), and while
 * friends' spares are still being read (v2 Loading A), ahead of the glyphs they bring.
 */
export function ShoppingKeySpare({ among, reading = false }: { among?: ReadonlySet<string>; reading?: boolean }) {
  return <SpareKeyItem className={ITEM} among={among} reading={reading} />;
}

/** The key's buy item on its own: the all-decks cart draws it alone beside its view switch. */
export function ShoppingKeyBuy() {
  return (
    <span className={ITEM}>
      <span className="rounded-[3px] px-[4px] text-[color:var(--warning)] bg-[color-mix(in_oklab,var(--warning)_13%,transparent)]">
        {addPanelCopy.unowned.tag}
      </span>
      {gotItCopy.row.keyBuy}
    </span>
  );
}
