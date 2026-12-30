// The cards the Rules page's "Brackets and bans" tab names (`RULES_CHANGES_LOG` holds names alone), as the catalog knows
// them, so a press on one can open its card details.

import { inArray } from "drizzle-orm";
import { db } from "../../db";
import { cards } from "../../db/schema";
import { chainArt, withChainArt } from "../cards/chain-art";
import type { Store } from "../stores/rows";
import { RULES_CHANGES_LOG } from "../copy/rules-history";

export type RulesCard = { oracleId: string; name: string; imageUri: string | null };
/** By the name the page draws. A name the catalog does not hold is absent, and stays plain text. */
export type RulesCards = Readonly<Record<string, RulesCard>>;

/** Every card the log names, once each. */
export const RULES_CARD_NAMES: readonly string[] = [
  ...new Set(RULES_CHANGES_LOG.flatMap((c) => (c.moved?.cards ?? []).flatMap((g) => g.names))),
];

/** Pure: the rows by name. Two catalog rows can share a name, so the lowest oracle id is the one kept, every time. */
export function byName(rows: readonly RulesCard[]): RulesCards {
  const out: Record<string, RulesCard> = {};
  for (const r of rows) if (!out[r.name] || r.oracleId < out[r.name].oracleId) out[r.name] = r;
  return out;
}

/** Each on the printing card details opens for this reader (`chainArt`), so the hover preview and the press show one card.
 *  A failed catalog read throws; the page then draws the names without their press. */
export async function readRulesCards(userId: string, store: Promise<Store>): Promise<RulesCards> {
  const rows = Object.values(byName(await db
    .select({ oracleId: cards.oracleId, name: cards.name, imageUri: cards.imageUri })
    .from(cards)
    .where(inArray(cards.name, [...RULES_CARD_NAMES]))));
  return byName(withChainArt(rows, await chainArt(userId, null, rows.map((r) => r.oracleId), store)));
}
