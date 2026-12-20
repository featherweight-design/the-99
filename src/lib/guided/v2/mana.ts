import { addPips, splitByWeight } from "../../decks/fill";
import type { DraftPoolCard } from "./pool";

/**
 * Guided build v2's mana base (plan phase 2b): code, never the model. PURE. The land count is the draft's (`landCountFor`), so this
 * only fills it: nonbasic lands from the pool that this commander's index lists first (a spare copy before a buy, then by how
 * often decks of this commander play it, at most a third of ALL the lands, the drafted utility lands counted, and only what a budget's remainder pays for), then basics split by the drafted cards' pips,
 * as the free fill splits them. A colourless deck takes Wastes.
 */

export type ManaRow = { oracleId: string; name: string; quantity: number; cents: number };
export type Basic = { oracleId: string; name: string; color: string };

/** Nonbasic lands at most, as a share of the lands: past this a deck's colours read as luck. */
export const NONBASIC_SHARE = 1 / 3;

export function planManaBase(args: {
  landsToAdd: number;
  /** Utility lands the draft already took: they count toward the nonbasic share. */
  draftedLands: number;
  /** Pool lands the draft did not take. */
  lands: readonly DraftPoolCard[];
  /** The drafted cards' costs, and the commanders': their pips weigh the basics. */
  costs: readonly (string | null)[];
  /** The commanders' colour identity. */
  identity: readonly string[];
  basics: readonly Basic[];
  /** A budget's remainder after the draft; null when no budget binds. */
  budgetLeftCents: number | null;
}): { rows: ManaRow[]; spentCents: number } {
  const rows: ManaRow[] = [];
  let left = args.budgetLeftCents;
  let spent = 0;
  const cap = Math.max(0, Math.floor((args.landsToAdd + args.draftedLands) * NONBASIC_SHARE) - args.draftedLands);
  // Only lands this commander's decks play: a land the index does not list (an owned card read past it) is the draft's to take as
  // a utility land, never code's to put in for colour, where a basic does the job.
  const ranked = args.lands.filter((l) => l.inclusion !== null)
    .sort((a, b) => Number(a.cents > 0) - Number(b.cents > 0) || (b.inclusion ?? -1) - (a.inclusion ?? -1) || a.name.localeCompare(b.name));
  for (const l of ranked) {
    if (rows.length >= cap) break;
    // A free land always fits, even when protected buys took a budget past its total.
    if (left !== null && l.cents > 0 && l.cents > left) continue;
    rows.push({ oracleId: l.oracleId, name: l.name, quantity: 1, cents: l.cents });
    spent += l.cents;
    if (left !== null) left -= l.cents;
  }
  const basicsWanted = args.landsToAdd - rows.length;
  const colors = args.identity.length === 0 ? ["C"] : args.identity.filter((c) => args.basics.some((b) => b.color === c));
  const pips = new Map<string, number>();
  for (const cost of args.costs) addPips(pips, cost);
  for (const [color, n] of splitByWeight(colors, pips, basicsWanted)) {
    const basic = args.basics.find((b) => b.color === color);
    if (basic && n > 0) rows.push({ oracleId: basic.oracleId, name: basic.name, quantity: n, cents: 0 });
  }
  return { rows, spentCents: spent };
}
