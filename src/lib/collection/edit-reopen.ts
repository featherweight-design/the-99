import type { BrowseCard, Finish } from "./browse";
import type { EditLineState } from "./edit-lines";

/** What a save leaves per printing (`SET|NUMBER`, upper case) and finish. "No printing recorded" keys as `|`. */
export type FinishSplit = Record<string, Partial<Record<Finish, number>>>;

const keyOf = (setCode: string, collectorNumber: string) => `${setCode}|${collectorNumber}`.toUpperCase();

/** Token foil: what the lines leave per printing and finish, for the optimistic reopen. */
export function finishesByPrinting(lines: readonly Pick<EditLineState, "printing" | "finish" | "quantity">[]): FinishSplit {
  const out: FinishSplit = {};
  for (const l of lines) {
    if (!l.printing) continue;
    const at = (out[keyOf(l.printing.setCode, l.printing.collectorNumber)] ??= {});
    at[l.finish] = (at[l.finish] ?? 0) + l.quantity;
  }
  return out;
}

/**
 * The card an optimistic save reopens from the cache: its owned count moved by what was saved and, when the save carried a
 * finish split (a token's), every printing rewritten from it. The split is every line the sheet saved, so a printing missing
 * from it was removed or emptied there and reopens holding none; the `|` line's foil copies are the unnamed foil. The read
 * that follows the write replaces this with the truth (and corrects a printing the sheet never listed).
 */
export function reopenedCard(hit: BrowseCard, ownedDelta: number, finishes?: FinishSplit): BrowseCard {
  const quantity = Math.max(0, hit.quantity + ownedDelta);
  if (!finishes) return { ...hit, quantity };
  const { unnamedFoil: _was, ...rest } = hit;
  void _was;
  const printings = hit.printings.map((p) => {
    const f = finishes[keyOf(p.setCode, p.collectorNumber)] ?? {};
    return { ...p, finishes: f, quantity: Object.values(f).reduce((n, q) => n + (q ?? 0), 0) };
  });
  const unnamed = finishes["|"]?.foil ?? 0;
  return { ...rest, quantity, printings, ...(unnamed > 0 ? { unnamedFoil: unnamed } : {}) };
}
