import { after } from "next/server";

/**
 * Per-request server timing, for `pnpm measure:load` (the performance lane, PR 1).
 *
 * A `Server-Timing` HEADER cannot carry this: an App Router page streams, so its headers are
 * sent before its reads finish, and a server action sets no headers at all. So the spans are
 * gathered per request and LOGGED, one line per request, once the response has finished:
 *
 *   [perf] /decks/[id] total=1154 busy=310 nth=2 getDeckDetail=325 candidateFacts=459 availability=306 ...
 *
 * `busy` is how long the process's one thread was running code, for ANY request, while this one was open; the rest of
 * `total` it sat waiting on the database or the network. `nth` counts this route's requests on this server. Reads that all
 * settle at once a second in, with `busy` near that second and `nth=1`, waited on code and not on a query.
 *
 * Off unless `PERF_TIMING=1`, and then only on the server that set it: the harness runs its own
 * `next start` with it and reads the line off that server's output. Off, `perfRoute` hands back
 * one shared, frozen tracker whose `timed` is a bare pass-through (no clock read, nothing allocated
 * per span), which is what makes leaving the spans in the page code free.
 *
 * The line carries the ROUTE PATTERN, the span labels, milliseconds and that count, and nothing else: no user
 * id, no deck or card name, no URL with an id in it. Labels are string literals at each call site.
 */

export type Perf = { timed<T>(label: string, fn: () => Promise<T>): Promise<T> };

const enabled = () => process.env.PERF_TIMING === "1";

/** Milliseconds the event loop has spent running code since the process started, or null where Node does not say. */
function busyMs(): number | null {
  // Node's `performance` has it; the browser's, which is the one TypeScript knows here, does not.
  return (performance as { eventLoopUtilization?: () => { active: number } }).eventLoopUtilization?.().active ?? null;
}

/** ` busy=<ms>` since `before`, or nothing where it cannot be read. */
function busySince(before: number | null): string {
  const now = busyMs();
  return before === null || now === null ? "" : ` busy=${Math.round(now - before)}`;
}

/** How many requests each route has had on this server. On `globalThis`, since every server bundle has its own copy of this module. */
const served = globalThis as typeof globalThis & { __the99PerfServed?: Map<string, number> };
function countServed(route: string): number {
  const counts = (served.__the99PerfServed ??= new Map());
  const nth = (counts.get(route) ?? 0) + 1;
  counts.set(route, nth);
  return nth;
}

/** Off: one shared object whose `timed` returns `fn()`'s own promise and does nothing else. */
const OFF: Perf = Object.freeze({ timed: <T,>(_label: string, fn: () => Promise<T>) => fn() });

/**
 * Starts timing one request and returns its tracker: `perf.timed("label", () => read())`. Call once,
 * at the top of a page or an action, with the route PATTERN (`/decks/[id]`), never the concrete
 * path; the line is logged once the response has finished.
 *
 * An explicit tracker rather than a request-scoped store: React's `cache` is scoped to a render,
 * and inside a server action it is not, so a store keyed on it logged the action's total with none
 * of its spans (measured on the first run of `measure:load`).
 */
export function perfRoute(route: string): Perf {
  if (!enabled()) return OFF;
  const started = performance.now();
  const busy = busyMs();
  const nth = countServed(route);
  const spans: [label: string, ms: number][] = [];
  after(() => {
    const total = Math.round(performance.now() - started);
    const line = spans.map(([label, ms]) => `${label}=${ms}`).join(" ");
    console.log(`[perf] ${route} total=${total}${busySince(busy)} nth=${nth}${line ? ` ${line}` : ""}`);
  });
  return {
    timed(label, fn) {
      const t = performance.now();
      return fn().finally(() => {
        spans.push([label, Math.round(performance.now() - t)]);
      });
    },
  };
}

/**
 * One read, timed on its own: `[perf] read <label>=<ms> opened=<n> busy=<ms>`, logged when it settles. For
 * reads no page's tracker reaches (the shell, a layout, a cache key), whose cost is paid before or
 * beside the page's own spans. `opened` counts the connections the shared database pool opened
 * WHILE this read ran (its `connect` events), the cost a cold instance pays as a websocket setup. It
 * is a window, not an attribution: a sibling read in the same `Promise.all` that opened one is
 * counted too, so read it beside the milliseconds (a read that opened its own connection is also the
 * slow one), never alone. `busy` is a window in the same way: code any request ran meanwhile. Off, it is `fn()` and nothing else.
 */
type CountedPool = { on(e: "connect", f: () => void): void; __the99Connects?: number };

/** The pool's running count of connections opened, from ONE listener however many reads are in flight. */
function connectsSoFar(pool: CountedPool): number {
  if (pool.__the99Connects === undefined) {
    pool.__the99Connects = 0;
    pool.on("connect", () => { pool.__the99Connects! += 1; });
  }
  return pool.__the99Connects;
}

export function perfRead<T>(label: string, fn: () => Promise<T>): Promise<T> {
  if (!enabled()) return fn();
  const pool = (globalThis as { __the99Pool?: CountedPool }).__the99Pool;
  const before = pool ? connectsSoFar(pool) : 0;
  const t = performance.now();
  const busy = busyMs();
  return fn().finally(() => {
    const opened = pool ? connectsSoFar(pool) - before : "none";
    console.log(`[perf] read ${label}=${Math.round(performance.now() - t)} opened=${opened}${busySince(busy)}`);
  });
}
