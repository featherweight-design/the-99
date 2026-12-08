export type { HandRow } from "./hand";
import { effectivePrintings, effectiveTotals, handZeroPrintings, readAfterUnmark, setHandRows, type HandRow, type HandSet } from "./hand";
import type { db } from "../../db";

/**
 * The edit path of the player's token counts (task 8.12, PR 3): what the Edit copies sheet and the Add cards sheet say
 * about a token becomes HAND rows (`hand.ts`), and the rows an entry changed ride its History entry as `token_rows`, so
 * a revert puts the hand layer back. `write.ts` calls only these two functions, inside its own transaction and under the
 * player's lock; an upload, a Sync and a precon revert never reach this file (`hand-guard.test.ts`).
 */

type Exec = Pick<typeof db, "execute">;

/** The largest count a token can hold: the integer column's ceiling, which an edit's own bound matches. */
export const MAX_TOKEN_COUNT = 2_147_483_647;

/** One token the sheet changes. `quantity` is the new total on an edit and the amount added on an add. */
export type TokenLine = {
  tokenOracleId: string;
  quantity: number;
  /** The total the sheet showed: a different effective total today refuses with `stale`. Edit only. */
  expected?: number;
  /** Counts the sheet set for named printings of this token. */
  printings?: { tokenPrintingId: string; quantity: number }[];
};

export type TokenStale = { tokenOracleId: string; current: number };

/**
 * Applies token lines as hand rows and returns the rows that changed, or the tokens whose total moved since the sheet
 * showed it (nothing is written then). A line that leaves the effective total as it is and names no printing writes
 * nothing, so an edit that only touches a card never plants a hand row beside an upload's count.
 *
 * - A total of 0 is an unmark: it zeroes every printing of the token the player effectively holds, from any layer, and a
 *   token an ownership row held with no read marker writes the marker too, so it reads "not owned", not "unknown".
 * - A raise from 0 is a re-mark: the token's hand printing zeros go, so it reads owned with the normal printing choice.
 */
export async function applyTokenLines(
  runner: Exec,
  userId: string,
  mode: "edit" | "add",
  lines: readonly TokenLine[],
): Promise<{ rows: HandRow[]; stale: TokenStale[] }> {
  const ids = [...new Set(lines.map((l) => l.tokenOracleId))];
  const current = await effectiveTotals(runner, userId, ids);
  const stale: TokenStale[] = [];
  if (mode === "edit") {
    for (const l of lines) {
      const now = current.get(l.tokenOracleId) ?? 0;
      if (l.expected !== undefined && l.expected !== now) stale.push({ tokenOracleId: l.tokenOracleId, current: now });
    }
    if (stale.length > 0) return { rows: [], stale };
  }
  const sets: HandSet[] = [];
  // The sheet's own printing counts go after the derived zeros and deletes, so they win a collision.
  const named: HandSet[] = [];
  const unmarked: string[] = [];
  const raised: string[] = [];
  for (const l of lines) {
    const now = current.get(l.tokenOracleId) ?? 0;
    const next = mode === "add" ? Math.min(now + l.quantity, MAX_TOKEN_COUNT) : l.quantity;
    if (next !== now) {
      sets.push({ tokenOracleId: l.tokenOracleId, tokenPrintingId: null, quantity: next });
      if (next === 0) unmarked.push(l.tokenOracleId);
      else if (now === 0) raised.push(l.tokenOracleId);
    }
    for (const p of l.printings ?? []) {
      named.push({ tokenOracleId: l.tokenOracleId, tokenPrintingId: p.tokenPrintingId, quantity: p.quantity });
    }
  }
  if (unmarked.length > 0) {
    await readAfterUnmark(runner, userId, unmarked);
    for (const p of await effectivePrintings(runner, userId, { tokenIds: unmarked })) {
      sets.push({ tokenOracleId: p.tokenOracleId, tokenPrintingId: p.tokenPrintingId, quantity: 0 });
    }
  }
  if (raised.length > 0) {
    for (const z of await handZeroPrintings(runner, userId, raised)) {
      sets.push({ tokenOracleId: z.tokenOracleId, tokenPrintingId: z.tokenPrintingId, quantity: null });
    }
  }
  return { rows: await setHandRows(runner, userId, dedupe([...sets, ...named])), stale: [] };
}

/** The last set of a row wins, so a printing the sheet named after an unmark's zero keeps the sheet's count. */
function dedupe(sets: HandSet[]): HandSet[] {
  const by = new Map<string, HandSet>();
  for (const s of sets) by.set(`${s.tokenOracleId}|${s.tokenPrintingId ?? ""}`, s);
  return [...by.values()];
}

/** Puts the hand layer back as an entry found it: each row's `before` (null deletes it), last change first.
 * Returns the rows it applied, which are the entry's inverse (a row a later edit changed is skipped, so it is not in it). */
export async function revertTokenRows(runner: Exec, userId: string, rows: readonly HandRow[]): Promise<HandRow[]> {
  return setHandRows(runner, userId, [...rows].reverse().map((r) => ({ tokenOracleId: r.tokenOracleId, tokenPrintingId: r.tokenPrintingId, quantity: r.before, onlyIfCurrent: r.after })));
}
