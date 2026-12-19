/**
 * The top-off list in groups (top-off refresh R1, 2026-12-19).
 *
 * The list used to be one flat ranking of the commander's whole EDHREC pool (262 rows on average), opened most
 * often for one to five slots now that a create fills to 99. It is drawn in Consider's shelves instead, in
 * Consider's order: the player's own Maybeboard first, then the roles the deck is short of (most short first),
 * then Threats & synergy, then the roles at or over their target. Within a group the pool's own ranking holds,
 * except that the rows the list opened with selected lead their group, so the picks are the first rows read.
 */
import type { MixRole } from "./mix";

export type TopOffRole = MixRole | "other";
export type TopOffGroupKey = "maybe" | TopOffRole;

export type TopOffGroup = {
  key: TopOffGroupKey;
  ids: string[];
  /** Null for the Maybeboard and Threats & synergy, which have no target to stand against. */
  coverage: { have: number; target: number } | null;
};

const ROLE_ORDER: TopOffRole[] = ["ramp", "draw", "removal", "wipes", "land", "other"];

export function groupTopOff(args: {
  /** The pool in its ranking order. */
  pool: readonly { oracleId: string; role?: TopOffRole | null }[];
  /** The deck's Maybeboard, by oracle id. */
  maybeIds: ReadonlySet<string>;
  /** Each role's have and target (`runFiguresOf`). */
  figures: readonly { role: MixRole; have: number; target: number }[];
  /** The rows the list opened with selected: they lead their group. */
  pinned: ReadonlySet<string>;
}): TopOffGroup[] {
  const byKey = new Map<TopOffGroupKey, string[]>();
  const push = (k: TopOffGroupKey, id: string) => byKey.set(k, [...(byKey.get(k) ?? []), id]);
  for (const c of args.pool) push(args.maybeIds.has(c.oracleId) ? "maybe" : (c.role ?? "other"), c.oracleId);
  const fig = new Map(args.figures.map((f) => [f.role, f]));
  const groups: TopOffGroup[] = [];
  const pinFirst = (ids: string[]) => [...ids.filter((id) => args.pinned.has(id)), ...ids.filter((id) => !args.pinned.has(id))];
  for (const key of ["maybe" as const, ...ROLE_ORDER]) {
    const ids = byKey.get(key);
    if (!ids?.length) continue;
    const f = key === "maybe" || key === "other" ? undefined : fig.get(key);
    groups.push({ key, ids: pinFirst(ids), coverage: f ? { have: f.have, target: f.target } : null });
  }
  const rank = (g: TopOffGroup): number => {
    if (g.key === "maybe") return -1;
    if (!g.coverage) return 1;
    return g.coverage.have < g.coverage.target ? 0 : 2;
  };
  const within = (g: TopOffGroup) => (g.coverage ? g.coverage.have - g.coverage.target : 0);
  return groups
    .map((g, i) => ({ g, i }))
    .sort((a, b) => rank(a.g) - rank(b.g) || within(a.g) - within(b.g) || a.i - b.i)
    .map(({ g }) => g);
}

/** Rows a group shows before its `Show all N`: Consider's shelf cap. */
export { SHELF_CAP as TOP_OFF_GROUP_CAP } from "./shelf-cap";
