// The Buy step's other ways to get a card: for each card on the under deck's Shopping list over the $10 limit, the cheaper cards of
// its own type that do its job, as the stand-ins sheet lists them (`sheetModel`). The first rows alone, and that group alone, so the
// demo ships what it draws and no press to show more.
import type { StandInsRead } from "../swaps/gather";
import { sheetModel, type SheetGroup } from "../swaps/sheet-model";
import { STAND_IN_GROUP_SHOWN } from "../swaps/stand-in-shown";

export type DemoBuyWay = { job: readonly string[]; lead: readonly string[] | null; group: SheetGroup };
export type DemoBuyWays = {
  /** The newest price run the sheet's prices are read against. */
  newestAsOf: Date | null;
  /** By the card's oracle id, dearest first. */
  cards: Record<string, DemoBuyWay>;
};

export function projectBuyWays(reads: readonly StandInsRead[]): DemoBuyWays {
  const cards: Record<string, DemoBuyWay> = {};
  for (const read of reads) {
    const same = read.groups.filter((g) => g.same).map((g) => ({ ...g, rows: g.rows.slice(0, STAND_IN_GROUP_SHOWN), total: Math.min(g.total, STAND_IN_GROUP_SHOWN) }));
    // The lead is written over the group that is drawn, so it never speaks of one that is not.
    const model = sheetModel({ ...read, groups: same });
    const [group] = model.groups;
    if (!group) throw new Error(`projectBuyWays: ${read.original.name} has no cheaper card of its own type`);
    cards[read.original.oracleId] = { job: model.job, lead: model.lead, group };
  }
  return { newestAsOf: reads[0]?.newestAsOf ?? null, cards };
}
