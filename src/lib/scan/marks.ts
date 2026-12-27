// The scanner's start-up marks (lane 58, 2026-11-13): `performance.mark`s from the scanner opening to its first answer
// drawn, so a DevTools performance trace or `performance.getEntriesByType("mark")` shows where the first scan's wait
// goes. Each is marked once per load of the scanner's models, or scan lab start (an "open" below); `resetScanMarks`
// clears them as one begins. A scanner reopened on models the sheet still holds (Review and back) is the same open.

export const SCAN_MARKS = [
  "scan:open",
  "scan:camera",
  "scan:ort",
  "scan:detector-model",
  "scan:embedder-model",
  "scan:detector-session",
  "scan:embedder-session",
  "scan:ready",
  // The WebGPU embedder (`webgpu.ts`): its runtime's bytes in, the embedder switched over, or WebGPU let go (`stage`).
  // `webgpu-none` is a device with no adapter, so `webgpu-off` only ever marks a real fallback.
  "scan:webgpu-runtime",
  "scan:webgpu-embedder",
  "scan:webgpu-none",
  "scan:webgpu-off",
  // Where reads run (`read-worker-client.ts`): `reader` once per open (`path` worker or main, and why main), and
  // `reader-off` when the worker was let go mid-session (`stage`) and reads went back to the main thread.
  "scan:reader",
  "scan:reader-off",
  "scan:first-detect",
  "scan:lookup-sent",
  "scan:lookup-answered",
  "scan:answer-drawn",
] as const;

export type ScanMark = (typeof SCAN_MARKS)[number];

function perf(): Performance | null {
  return typeof performance !== "undefined" && typeof performance.mark === "function" ? performance : null;
}

// What this open already marked, so a mark called on every frame costs a Set lookup, not a timeline query.
const marked = new Set<ScanMark>();
// Who waits on a mark (`whenScanMarked`), answered as it is made.
const waiting = new Map<ScanMark, (() => void)[]>();

export function resetScanMarks(): void {
  marked.clear();
  // A wait left by the last open (its scanner closed before the mark) is dropped, never answered by this open's mark.
  waiting.clear();
  const p = perf();
  if (!p) return;
  for (const m of SCAN_MARKS) p.clearMarks(m);
}

/** Where this thread's marks also go: the read worker hands each to the page (`read-worker.ts`). */
let relay: ((name: ScanMark, detail?: Record<string, unknown>) => void) | null = null;

/** Sends each mark made from now on to `to` as well (null stops it). */
export function relayScanMarks(to: typeof relay): void {
  relay = to;
}

/** The page's one listener for marks as they are first made (`fallback-events.ts`); the scan lab sets none. */
let sink: ((name: ScanMark, detail?: Record<string, unknown>) => void) | null = null;

/** Hands each mark's first making in an open to `to` from now on (null stops it). */
export function setScanMarkSink(to: typeof sink): void {
  sink = to;
}

/** Marks `name` unless this scanner open already did; `detail` rides on the mark (a model's source and size). */
export function scanMark(name: ScanMark, detail?: Record<string, unknown>): void {
  if (marked.has(name)) return;
  marked.add(name);
  relay?.(name, detail);
  try {
    sink?.(name, detail);
  } catch {
    // a listener never breaks the scanner
  }
  const waiters = waiting.get(name);
  waiting.delete(name);
  waiters?.forEach((w) => w());
  const p = perf();
  if (!p) return;
  try {
    p.mark(name, detail ? { detail } : undefined);
  } catch {
    // a test DOM without user timing
  }
}

/** Whether this scanner open already marked `name`. */
export function isScanMarked(name: ScanMark): boolean {
  return marked.has(name);
}

/** Settles once `name` is marked in this scanner open, at once when it already is. */
export function whenScanMarked(name: ScanMark): Promise<void> {
  if (marked.has(name)) return Promise.resolve();
  return new Promise((resolve) => waiting.set(name, [...(waiting.get(name) ?? []), resolve]));
}

/**
 * One read's main-thread steps (scan client wins, 2026-11-14), as `performance.measure`s the scan lab records (its
 * pipeline is built with `measure`; the scanner's is not): `capture` draws the frame, letterboxes it and reads the
 * detector's square back into its input, `readback` reads the card's box back off the frame (its `detail` carries the
 * bytes read and the whole frame's, for the box's saving), `warp` warps it to the embedder's crop. `main` is what the
 * read held the page's thread for, recorded only when measuring, on either path (`detail.path`). On the main thread it
 * is the whole read (a WebGPU embed's wait for the GPU included, so a little over). In a worker
 * (`read-worker-client.ts`) it is the capture as awaited (an upper bound), the hand-off, and the answer's handling from
 * its arrival, each in `detail`; the answer's copy into the page happens before it arrives and is not counted. Each name keeps only
 * its latest entry, so a long lab run never grows the timeline; a DevTools performance recording keeps every one.
 */
export const SCAN_MEASURES = ["scan:read-capture", "scan:read-readback", "scan:read-warp", "scan:read-main"] as const;

export type ScanMeasure = (typeof SCAN_MEASURES)[number];

export function scanMeasure(name: ScanMeasure, start: number, end: number, detail?: Record<string, unknown>): void {
  const p = perf();
  if (!p || typeof p.measure !== "function") return;
  try {
    p.clearMeasures(name);
    p.measure(name, { start, end, ...(detail ? { detail } : {}) });
  } catch {
    // a test DOM without user timing
  }
}
