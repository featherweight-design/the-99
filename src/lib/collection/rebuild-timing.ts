// Timing for one rebuild of `/collection`'s cached list, logged on the existing `[collection] list rebuilt` line.
//
// Why it exists: on 2026-12-03 one rebuild took 69s in production while every other that night took 0.8 to 5s, and
// nothing in the logs named the phase or the pool state behind it. This records, per rebuild, how long each read
// took and how busy the database pool was at the start and the end. It carries milliseconds and pool counts only:
// no user id, no card, no count of cards.
import { captureServerWarning } from "../sentry/capture";

export type Phases = Record<string, number>;

/** Where a rebuild came from: the write's own `after()` warm, or a reader's visit. */
export type RebuildSource = "warm" | "visit";

/** A rebuild slower than this also raises a Sentry warning, carrying the same fields. */
export const SLOW_REBUILD_MS = 10_000;

type PoolShape = { totalCount?: number; idleCount?: number; waitingCount?: number };

/** The shared pool's counts now: connections open, idle, and queries waiting for one. */
export function poolSnapshot(): string {
  const pool = (globalThis as { __the99Pool?: PoolShape }).__the99Pool;
  if (!pool) return "none";
  return `${pool.totalCount ?? "?"}/${pool.idleCount ?? "?"}/${pool.waitingCount ?? "?"}`;
}

/** Runs `fn`, records its milliseconds under `label` when a recorder is given, a throw included (then rethrown). */
export async function timePhase<T>(phases: Phases | undefined, label: string, fn: () => Promise<T>): Promise<T> {
  if (!phases) return fn();
  const t = performance.now();
  try {
    return await fn();
  } finally {
    phases[label] = Math.round(performance.now() - t);
  }
}

/** `rows=12 prices=40 ...`, in the order the phases finished. */
function phaseText(phases: Phases): string {
  return Object.entries(phases).map(([label, ms]) => `${label}=${ms}`).join(" ");
}

/**
 * The one line a rebuild logs: `[collection] list rebuilt 812ms source=visit pool=3/2/0>3/3/0 rows=40 ...`.
 * `pool` is open/idle/waiting at the start, then at the end. A rebuild over `SLOW_REBUILD_MS` also warns Sentry.
 */
export function logRebuild(ms: number, source: RebuildSource, phases: Phases, poolStart: string): void {
  const pool = `${poolStart}>${poolSnapshot()}`;
  console.log(`[collection] list rebuilt ${ms}ms source=${source} pool=${pool} ${phaseText(phases)}`.trimEnd());
  if (ms > SLOW_REBUILD_MS) {
    captureServerWarning("collection-rebuild-slow", "Collection list rebuild was slow", {
      ms: String(ms),
      source,
      pool,
      ...Object.fromEntries(Object.entries(phases).map(([label, v]) => [`phase_${label}`, String(v)])),
    });
  }
}
