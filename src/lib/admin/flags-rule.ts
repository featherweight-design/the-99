import type { AccountSwitches } from "../flags/explain";
import { envStops, KILLED, type OverrideRow, type RowValue } from "../flags/resolve";
import { FLAGS, switchParent, type SwitchKind, type SwitchName } from "../flags/registry";

/**
 * The Switches list (admin STATES L1 to L6; design table, Switches list), pure. One row per
 * registry switch: its environment value, the app-wide override, how many group and account
 * overrides it carries, and how it resolves across every account, counted through each switch's own
 * flag function (`explain.ts`), so a child whose parent is off counts as off.
 */
export type ResolvedState = "on" | "off" | "mixed";
export type ResolvedReason = { kind: "kill" } | { kind: "parent"; parent: SwitchName } | null;

export type SwitchRow = {
  name: SwitchName;
  kind: SwitchKind;
  parent: SwitchName | null;
  /** The variable as set on this deployment, or null when unset. */
  env: string | null;
  /** The app-wide row's value; `killed` is the kill (small items 9, item 4). */
  app: RowValue | null;
  groups: number;
  accounts: number;
  /** Killed for everyone (`isKilled`): the app-wide row is `killed`, or the model-call switch's env var stops it. */
  killed: boolean;
  /** The model-call switch's env var stops it (`envStops`): a kill no app-wide value lifts. */
  stopped: boolean;
  /** Killed, so every override this switch carries is refused (L4); under the env stop, the app-wide one too. */
  refused: boolean;
  /** The app-wide override in particular is refused: set, under the env stop. */
  appRefused: boolean;
  /** Group or account rows on a plumbing switch, which the resolver never applies. */
  ignored: number;
  on: number;
  total: number;
  state: ResolvedState;
  /** Why every account is off, when one rule decides it for all (L4, L5). */
  reason: ResolvedReason;
};

export type SwitchesInput = {
  env: Readonly<Record<SwitchName, string | null>>;
  overrides: readonly OverrideRow[];
  /** Every account's switches, from `explainForAccounts`. */
  verdicts: ReadonlyMap<string, AccountSwitches>;
};

export function switchRows({ env, overrides, verdicts }: SwitchesInput): SwitchRow[] {
  const accounts = [...verdicts.values()];
  return FLAGS.map(({ name, kind }) => {
    const rows = overrides.filter((o) => o.switchName === name);
    const groups = rows.filter((o) => o.scope === "group").length;
    const users = rows.filter((o) => o.scope === "user").length;
    // `isKilled`, unrolled: the env stop is kept apart, since no app-wide value lifts it and the row says so.
    const stopped = envStops(name, env);
    const app = rows.find((o) => o.scope === "app")?.value ?? null;
    const killed = stopped || app === KILLED;
    const on = accounts.filter((a) => a[name].on).length;
    const total = accounts.length;
    const state: ResolvedState = total > 0 && on === total ? "on" : on === 0 ? "off" : "mixed";
    let reason: ResolvedReason = null;
    if (killed) reason = { kind: "kill" };
    else if (state === "off" && total > 0) {
      const first = accounts[0][name].source;
      if (first.kind === "parent" && accounts.every((a) => a[name].source.kind === "parent")) reason = { kind: "parent", parent: first.parent };
    }
    return {
      name,
      kind,
      parent: switchParent(name),
      env: env[name],
      app,
      groups,
      accounts: users,
      killed,
      stopped,
      refused: killed && (groups + users > 0 || (stopped && app !== null)),
      appRefused: stopped && app !== null && app !== KILLED,
      ignored: kind === "plumbing" ? groups + users : 0,
      on,
      total,
      state,
      reason,
    };
  });
}

export type SwitchFilter = "all" | "launch" | "overridden" | "offForAnyone" | "model";
export const SWITCH_FILTERS: readonly SwitchFilter[] = ["all", "launch", "offForAnyone", "model"];
/** R3: the switches the poster launch leans on, the first ones reached for when something breaks. */
export const LAUNCH_SWITCHES: readonly SwitchName[] = ["MODEL_CALLS_ENABLED", "PAYMENTS_ENABLED", "WELCOME_CREDITS_ENABLED", "FLYER_TRIAL_ENABLED", "FEEDBACK_ENABLED", "PUSH_ENABLED"];

export function matchesFilter(row: SwitchRow, filter: SwitchFilter): boolean {
  switch (filter) {
    case "all":
      return true;
    case "launch":
      return (LAUNCH_SWITCHES as readonly string[]).includes(row.name);
    case "overridden":
      return row.app !== null || row.groups + row.accounts > 0;
    case "offForAnyone":
      return row.state !== "on";
    case "model":
      return row.kind === "model";
  }
}

/** The search box: the switch's name or its variable, case-insensitive. */
export function matchesSearch(row: SwitchRow, label: string, query: string): boolean {
  const q = query.trim().toLocaleLowerCase("en-US");
  return q === "" || label.toLocaleLowerCase("en-US").includes(q) || row.name.toLocaleLowerCase("en-US").includes(q);
}

/** Features A to Z by name, then Plumbing (L1). */
export function sections<T extends { kind: SwitchKind }>(rows: readonly T[], labelOf: (row: T) => string): { features: T[]; plumbing: T[] } {
  const byLabel = (a: T, b: T) => labelOf(a).localeCompare(labelOf(b), "en-US");
  return {
    features: rows.filter((r) => r.kind !== "plumbing").sort(byLabel),
    plumbing: rows.filter((r) => r.kind === "plumbing").sort(byLabel),
  };
}
