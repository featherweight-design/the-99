import { commanderDisplayName } from "../cards/printed-name";
import type { LaneDates } from "./added-lane";

/**
 * The owned lane's Date added order, in `/collection`'s own direction and tie rules (`SORT_COMPARATORS.added`,
 * `noFigureLast`): Newest first lists the exact arrivals by stamp, then the commanders only known to be there
 * "since" a day, which tie; Oldest first reverses that. A commander nothing could date goes last in BOTH
 * directions, and every tie falls to the name drawn, A to Z in both. With no dates read, the list keeps its order.
 */
export function orderedByAdded<T extends { name: string; printedName?: string | null; oracleId?: string }>(
  rows: T[],
  order: "added" | "added-asc",
  dates: LaneDates | undefined,
): T[] {
  if (!dates) return rows;
  const sign = order === "added-asc" ? 1 : -1;
  const dateOf = (r: T) => (r.oracleId === undefined ? undefined : dates[r.oracleId]);
  return [...rows].sort((a, b) => {
    const da = dateOf(a);
    const db = dateOf(b);
    const undated = Number(da === undefined) - Number(db === undefined);
    if (undated !== 0) return undated;
    // Only dated commanders reach here. Exact arrivals rank above the inexact block when newest-first.
    const exact = (da?.added === undefined ? 0 : 1) - (db?.added === undefined ? 0 : 1);
    return (
      sign * exact ||
      sign * ((da?.added ?? 0) - (db?.added ?? 0)) ||
      commanderDisplayName(a).localeCompare(commanderDisplayName(b), "en")
    );
  });
}
