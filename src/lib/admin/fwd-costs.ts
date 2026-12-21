import { GITHUB_TIMEOUT_MS, type GithubDeps } from "./github-variables";

/**
 * Today's "Every app cost" tile (admin redesign A3): The 99's line in fwd-costs, the private repository whose weekly job
 * commits `data/<YYYY-MM>.json` (every vendor's month, split by app) and keeps the budgets in `config.json`. SERVER-ONLY:
 * it reads `ADMIN_GITHUB_TOKEN` (which needs Contents read on fwd-costs), exactly as `readJobValues` does, and the token
 * never leaves the request header. A failed read is `null` with one fixed log line, and never breaks Today.
 */

export const FWD_COSTS_API = "https://api.github.com/repos/featherweight-design/fwd-costs/contents";
export const FWD_COSTS_APP = "the-99";
export const FWD_COSTS_UNREAD_LOG = "[admin] fwd-costs month unread";

export type AppCost = { usd: number; budgetUsd: number | null; at: string };

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);

/** Pure: The 99's month out of a month file (its fixed lines plus every source's share), or null off-shape. */
export function appCostOf(month: unknown, config: unknown, app = FWD_COSTS_APP): AppCost | null {
  if (typeof month !== "object" || month === null) return null;
  const { fixed, sources, at } = month as { fixed?: unknown; sources?: unknown; at?: unknown };
  if (!Array.isArray(fixed) || typeof sources !== "object" || sources === null || typeof at !== "string" || Number.isNaN(Date.parse(at))) return null;
  let usd = 0;
  for (const line of fixed) {
    if (typeof line === "object" && line !== null && (line as { app?: unknown }).app === app) usd += num((line as { usd?: unknown }).usd);
  }
  for (const source of Object.values(sources as Record<string, unknown>)) {
    if (typeof source !== "object" || source === null) continue;
    const byApp = (source as { byApp?: unknown }).byApp;
    if (typeof byApp === "object" && byApp !== null) usd += num((byApp as Record<string, unknown>)[app]);
  }
  const budgets = typeof config === "object" && config !== null ? (config as { budgets?: unknown }).budgets : null;
  const budget = typeof budgets === "object" && budgets !== null ? (budgets as Record<string, unknown>)[app] : null;
  return { usd, budgetUsd: typeof budget === "number" && budget > 0 ? budget : null, at };
}

const defaultDeps = (): GithubDeps => ({
  token: process.env.ADMIN_GITHUB_TOKEN,
  fetch: globalThis.fetch,
  log: (line) => console.warn(line),
});

/** The month's file and the config, read as raw JSON through the contents API. `month` is `YYYY-MM`. */
export async function readAppCost(month: string, deps: GithubDeps = defaultDeps()): Promise<AppCost | null> {
  const token = deps.token?.trim();
  if (!token || !/^\d{4}-\d{2}$/.test(month)) return null;
  const get = async (path: string) => {
    const res = await deps.fetch(`${FWD_COSTS_API}/${path}`, {
      headers: { Authorization: `Bearer ${token}`, Accept: "application/vnd.github.raw+json", "X-GitHub-Api-Version": "2022-11-28" },
      // The file changes once a week; an hour's cache keeps Today from asking GitHub on every load.
      next: { revalidate: 3600 },
      signal: AbortSignal.timeout(GITHUB_TIMEOUT_MS),
    });
    if (!res.ok) throw new Error("unread");
    return res.json() as Promise<unknown>;
  };
  try {
    const [data, config] = await Promise.all([get(`data/${month}.json`), get("config.json").catch(() => null)]);
    const cost = appCostOf(data, config);
    if (!cost) deps.log(FWD_COSTS_UNREAD_LOG);
    return cost;
  } catch {
    deps.log(FWD_COSTS_UNREAD_LOG);
    return null;
  }
}
