export type { HandRow } from "./hand";
import { effectivePrintings, effectiveTotals, handZeroPrintings, readAfterUnmark, setHandRows, unnamedFoils, type HandRow, type HandSet } from "./hand";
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
  /**
   * Named printings of this token, one row per finish (`finish` absent is nonfoil). On an edit, the count the sheet set;
   * on an add, how many of the added copies are that printing, on top of what is held.
   */
  printings?: { tokenPrintingId: string; finish?: "foil"; quantity: number }[];
  /**
   * The copies of the total held foil that name no printing. Absent leaves the stored count as it is (held to what the
   * total leaves room for). On an edit, present sets it; on an add, it is how many of the added copies are foil, on top
   * of the stored count, and never copies `printings` already names. One above the room refuses (`FoilOverflow`).
   */
  foil?: number;
};

/** A foil count the writer cannot hold: more foil copies than the total leaves room for after the named printings. */
export class FoilOverflow extends Error {
  constructor(readonly tokenOracleId: string, readonly allowed: number) {
    super(`foil copies of ${tokenOracleId} exceed the ${allowed} the total leaves room for`);
  }
}

export type TokenStale = { tokenOracleId: string; current: number };

/**
 * Applies token lines as hand rows and returns the rows that changed, or the tokens whose total moved since the sheet
 * showed it (nothing is written then). A line that leaves the effective total as it is and names no printing writes
 * nothing, so an edit that only touches a card never plants a hand row beside an upload's count.
 *
 * - A total of 0 is an unmark: it zeroes every printing of the token the player effectively holds, from any layer, and a
 *   token an ownership row held with no read marker writes the marker too, so it reads "not owned", not "unknown".
 * - A raise from 0 is a re-mark: the token's hand printing zeros go, so it reads owned with the normal printing choice.
 *   An add that names printings (a scan) keeps them: the player said which copies these are, and an old upload's printings
 *   coming back beside them would outnumber the total and be drawn instead.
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
  // An add's named copies land on what the player holds of that printing. A token held at 0 holds none (`effectivePrintings`).
  const naming = mode === "add" ? [...new Set(lines.filter((l) => l.printings?.length).map((l) => l.tokenOracleId))] : [];
  const heldNow = new Map(
    (naming.length > 0 ? await effectivePrintings(runner, userId, { tokenIds: naming }) : []).map((p) => [`${p.tokenPrintingId}|${p.finish}`, p.quantity]),
  );
  for (const l of lines) {
    const now = current.get(l.tokenOracleId) ?? 0;
    const next = mode === "add" ? Math.min(now + l.quantity, MAX_TOKEN_COUNT) : l.quantity;
    if (next !== now) {
      sets.push({ tokenOracleId: l.tokenOracleId, tokenPrintingId: null, quantity: next });
      if (next === 0) unmarked.push(l.tokenOracleId);
      else if (now === 0 && !(mode === "add" && l.printings?.length)) raised.push(l.tokenOracleId);
    }
    for (const p of l.printings ?? []) {
      const have = heldNow.get(`${p.tokenPrintingId}|${p.finish ?? "nonfoil"}`) ?? 0;
      named.push({ tokenOracleId: l.tokenOracleId, tokenPrintingId: p.tokenPrintingId, ...(p.finish ? { finish: p.finish } : {}), quantity: Math.min(have + p.quantity, MAX_TOKEN_COUNT) });
    }
  }
  if (unmarked.length > 0) {
    await readAfterUnmark(runner, userId, unmarked);
    for (const p of await effectivePrintings(runner, userId, { tokenIds: unmarked })) {
      sets.push({ tokenOracleId: p.tokenOracleId, tokenPrintingId: p.tokenPrintingId, ...(p.finish === "foil" ? { finish: "foil" as const } : {}), quantity: 0 });
    }
    const foils = await unnamedFoils(runner, userId, unmarked);
    for (const [id, n] of foils) if (n > 0) sets.push({ tokenOracleId: id, tokenPrintingId: null, finish: "foil", quantity: 0 });
  }
  if (raised.length > 0) {
    for (const z of await handZeroPrintings(runner, userId, raised)) {
      sets.push({ tokenOracleId: z.tokenOracleId, tokenPrintingId: z.tokenPrintingId, quantity: null });
    }
  }
  const rows = await setHandRows(runner, userId, dedupe([...sets, ...named]));
  rows.push(...await settleUnnamedFoil(runner, userId, mode, lines));
  return { rows, stale: [] };
}

/**
 * Writes each line's unnamed foil count, after the total and the printing rows are in: the room is the total less the
 * effective printing rows (every finish). A line naming `foil` above it throws `FoilOverflow` (the write's transaction rolls back, as a malformed line does; a sheet built from the read never exceeds it); one that does not name it keeps the
 * stored count, held down to the room (a lowered total or a raised printing never leaves foil over it). A token holding
 * only an ownership row gets its hand count row first, at its total, so the foil count has a row to live on.
 */
async function settleUnnamedFoil(runner: Exec, userId: string, mode: "edit" | "add", lines: readonly TokenLine[]): Promise<HandRow[]> {
  const ids = [...new Set(lines.map((l) => l.tokenOracleId))];
  const totals = await effectiveTotals(runner, userId, ids);
  const held = await effectivePrintings(runner, userId, { tokenIds: ids });
  const stored = await unnamedFoils(runner, userId, ids);
  const sets: HandSet[] = [];
  for (const l of lines) {
    const total = totals.get(l.tokenOracleId) ?? 0;
    const named = held.filter((p) => p.tokenOracleId === l.tokenOracleId).reduce((n, p) => n + p.quantity, 0);
    const room = Math.max(0, total - named);
    if (l.foil !== undefined && l.foil > room) throw new FoilOverflow(l.tokenOracleId, room);
    const kept = stored.get(l.tokenOracleId) ?? 0;
    // An add's foil copies are added whole: the stored count yields to them where both do not fit.
    const want = l.foil === undefined ? Math.min(kept, room) : mode === "add" ? Math.min(kept, room - l.foil) + l.foil : l.foil;
    if (want === (stored.get(l.tokenOracleId) ?? 0)) continue;
    if (!stored.has(l.tokenOracleId)) sets.push({ tokenOracleId: l.tokenOracleId, tokenPrintingId: null, quantity: total });
    sets.push({ tokenOracleId: l.tokenOracleId, tokenPrintingId: null, finish: "foil", quantity: want });
  }
  return setHandRows(runner, userId, sets);
}

/** The last set of a row wins, so a printing the sheet named after an unmark's zero keeps the sheet's count. */
function dedupe(sets: HandSet[]): HandSet[] {
  const by = new Map<string, HandSet>();
  for (const s of sets) by.set(`${s.tokenOracleId}|${s.tokenPrintingId ?? ""}|${s.finish ?? ""}`, s);
  return [...by.values()];
}

/** Puts the hand layer back as an entry found it: each row's `before` (null deletes it), last change first.
 * Returns the rows it applied, which are the entry's inverse (a row a later edit changed is skipped, so it is not in it). */
export async function revertTokenRows(runner: Exec, userId: string, rows: readonly HandRow[]): Promise<HandRow[]> {
  return setHandRows(runner, userId, [...rows].reverse().map((r) => ({ tokenOracleId: r.tokenOracleId, tokenPrintingId: r.tokenPrintingId, quantity: r.before, ...(r.finish ? { finish: r.finish } : {}), onlyIfCurrent: r.after })));
}
