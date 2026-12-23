import { aimDrops, type BracketAim } from "./bracket-aim";

/**
 * A Keep run's picked set that leaves the bracket the player asked to keep (`design_handoff_the99_keep_bracket_warning`):
 * where it takes the deck, the picked line that does it, and the open lines that would hold it. Pure and client-safe.
 */
export type SetMove = {
  /** The bracket the set takes the deck to: the permitted one nearest the bracket kept. */
  to: number;
  /** The picked line that moves it: without it the rest hold. Null when no single line does. */
  causeId: string | null;
  /** Open lines, in the run's order, that hold the bracket in the place of any pick on their side; empty with no `causeId`.
   *  The bar names the first the player can still pick. */
  holdIds: string[];
};

export type MoveLine = { id: string; side: "add" | "cut"; oracleId: string };

/**
 * Null when the set holds, or when the deck was already outside the bracket kept before any pick (it changed since the run),
 * so no warning blames a pick for it. `after` is the real profile's permits for the whole set; `permitsWith` is the same
 * rules' arithmetic (`permitsOf`) over the deck with a given set of lines made. Where the two disagree, no card is named.
 */
export function setMove(args: {
  aim: BracketAim; after: readonly number[]; picked: readonly MoveLine[]; open: readonly MoveLine[];
  permitsWith: (lines: readonly MoveLine[]) => readonly number[];
}): SetMove | null {
  const { aim, after, picked, open, permitsWith } = args;
  if (aim.choice !== "keep" || after.length === 0) return null;
  // Keep's rule is the same for both sides (`aimDrops`), so the side passed does not matter.
  const holds = (permits: readonly number[]) => permits.length > 0 && !aimDrops(aim, "add", permits);
  if (holds(after) || !holds(permitsWith([]))) return null;
  const under = Math.max(...after) < (aim.low ?? aim.target);
  const to = under ? Math.max(...after) : Math.min(...after);
  if ([...permitsWith(picked)].sort().join() !== [...after].sort().join()) return { to, causeId: null, holdIds: [] };

  // Under the bracket a cut did it and an addition makes up for it; over it, the other way around.
  const [causeSide, holdSide] = under ? (["cut", "add"] as const) : (["add", "cut"] as const);
  const cause = picked.find((l) => l.side === causeSide && holds(permitsWith(picked.filter((p) => p !== l))));
  if (!cause) return { to, causeId: null, holdIds: [] };
  const swappable = picked.filter((l) => l.side === holdSide);
  const pickedIds = new Set(picked.map((l) => l.id));
  const holdIds = swappable.length === 0 ? [] : open
    .filter((l) => l.side === holdSide && !pickedIds.has(l.id)
      && swappable.every((out) => holds(permitsWith([...picked.filter((p) => p !== out), l]))))
    .map((l) => l.id);
  return { to, causeId: cause.id, holdIds };
}
