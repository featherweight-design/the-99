"use client";

/**
 * The Shopping head's key (R2 review, A10; one grid since the foil addendum R3; one key per list since keys addendum A6):
 * `⇄ cheaper stand-ins` and `over $N` with the swap tools, the friend-spare items, and `[buy] press to add` with I got it
 * on, as `MarkKey` entries: three columns on the phone and one wrapping row from md, the mark key's grid, in the same box.
 * With I got it off the buy item is the mark key's, and arrives in `rowMarks` (below). Its own host, because `StandInLimit` returns null without the swap
 * tools and the key draws then too.
 *
 * ONE KEY UNDER SHOPPING (Hugh, 2026-12-20): the marks the rows draw (combo, proxy, the facts, not legal) join this key's
 * entries after its own, in the one grid, instead of a second `MarkKey` stacked under it. Two grids each started a fresh row,
 * so a lone `Two-card combo` sat on a line of its own even beside two empty cells; in one grid it takes the next free cell
 * (a full row of this key's own items still puts it first on the next, as any fourth item). `rowMarks` is the decklist's mark key for
 * the view; its plain buy plate (I got it off) goes before `over $N`, which qualifies it, as `[buy] press to add` does.
 * While this key does not draw, `children` (the decklist's own key line) draws in its place.
 */
import { addPanelCopy } from "../../lib/copy/decks-builder";
import { gotItCopy } from "../../lib/copy/i-got-it";
import { useSwapTools } from "../../lib/swaps/context";
import { swapToolsCopy } from "../../lib/copy/swap-tools";
import { formatLimit } from "../../lib/swaps/limit";
import { OVER_LIMIT_RING } from "./buy-tag";
import { useGotIt } from "./got-it-context";
import { useSpareKeyEntries } from "../social/spare-key-item";
import type { ReactNode } from "react";
import { MarkKey, type MarkKeyEntry } from "./mark-key";
import { StandInGlyph } from "./stand-in-glyph";

/** `⇄ cheaper stand-ins`, the swap tools' item. */
export function swapEntry(): MarkKeyEntry {
  return {
    id: "swap",
    sample: <span className="flex w-[18px] justify-center text-[color:var(--warning)]"><StandInGlyph className="size-[14px]" /></span>,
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

export function ShoppingKey({ shoppingCount, rowMarks = [], children = null }: {
  shoppingCount: number;
  /** The decklist's mark key entries for the view, drawn after this key's own in the same grid. */
  rowMarks?: MarkKeyEntry[];
  /** Drawn instead while this key does not draw: the decklist's key line on its own. */
  children?: ReactNode;
}) {
  const gotIt = useGotIt();
  const tools = useSwapTools();
  // A friend's spare names its glyph with I got it off too (Social R2 PR A): the press draws it either way.
  const spares = useSpareKeyEntries({});
  if ((!gotIt && !tools && spares.length === 0) || shoppingCount === 0) return <>{children}</>;
  // Keys addendum K3: three columns below md and one wrapping line from md. The items keep the shipped order: stand-ins,
  // the spare items, buy, over, then the rows' marks in their own order (one key under Shopping, K2).
  const rowBuy = rowMarks.filter((m) => m.id === "buy");
  const entries: MarkKeyEntry[] = [];
  if (tools) entries.push(swapEntry());
  entries.push(...spares);
  if (gotIt) entries.push(buyEntry());
  entries.push(...rowBuy);
  if (tools) entries.push(overEntry(tools.limitCents));
  entries.push(...rowMarks.filter((m) => m.id !== "buy"));
  return (
    <div data-testid="shopping-key">
      <MarkKey marks={entries} regionAria={gotItCopy.row.keyRegionAria} phoneColumns={3} />
    </div>
  );
}
