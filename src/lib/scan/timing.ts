/**
 * The scanner's timing row (card-scan speed work, 2026-10-16): one per scan session, what the scanner made the player
 * wait for, posted when the scanner closes and logged by `POST /api/card-scan/timing` as one `[scan-timing]` line,
 * behind the scan lab's plumbing switch `SCAN_LAB_ENABLED` (staging only) or for an account trying the scanner release. Shared by the recorder that builds it and the route
 * that checks it, field by field: a closed enum, bounded integers and bounded lists of them. No id and no card name.
 *
 * - `guess`: from the first frame that held a card to the scanner's answer for it (the frame's own read included).
 * - `add`: from an add starting (by itself, or a press) to the card being on the list.
 * - `mode`: from an Auto/Normal press to the next frame the scanner read.
 * - `review`: from the Review press to the frame after the sheet's list was drawn.
 * - `read`: one frame's detector and embedder, the median of the session's frames.
 * - `load`: from the scanner opening to both models loaded and warmed (lane 58, 2026-11-13), null when they never were.
 * - `firstRead`: from the scanner opening to its first answer drawn, null when it drew none: the first scan's whole wait.
 */

/** The largest body the route reads. A full row is about 1KB. */
export const MAX_TIMING_BYTES = 4_096;
/** Samples kept per list: a session longer than this keeps its first ones. */
export const MAX_SAMPLES = 40;
/** The longest wait recorded; anything past it is a scanner left open, not a wait. */
export const MAX_MS = 60_000;
const MAX_FRAMES = 100_000;

/** `mixed`: the scanner was turned across the 768px line while open, so its figures span both layouts. */
export const LAYOUTS = ["phone", "desk", "mixed"] as const;

export type ScanTimingRow = {
  layout: (typeof LAYOUTS)[number];
  frames: number;
  read: number | null;
  guess: number[];
  add: number[];
  mode: number[];
  review: number | null;
  load: number | null;
  firstRead: number | null;
};

const isMs = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) <= MAX_MS;
const isList = (v: unknown): v is number[] => Array.isArray(v) && v.length <= MAX_SAMPLES && v.every(isMs);

/** The row the route logs, or null when any field is not what the recorder writes. Pure. */
export function parseScanTiming(raw: unknown): ScanTimingRow | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  // A row from a client built before `load` and `firstRead` (a tab open across the deploy) has 7 keys and reads as
  // both null; any other count is not what a recorder writes.
  const keys = Object.keys(r).length;
  const startUp = "load" in r || "firstRead" in r;
  if (startUp ? keys !== 9 || !("load" in r && "firstRead" in r) : keys !== 7) return null;
  const load = startUp ? r.load : null;
  const firstRead = startUp ? r.firstRead : null;
  if (!LAYOUTS.includes(r.layout as ScanTimingRow["layout"])) return null;
  if (!Number.isInteger(r.frames) || (r.frames as number) < 0 || (r.frames as number) > MAX_FRAMES) return null;
  if (r.read !== null && !isMs(r.read)) return null;
  if (r.review !== null && !isMs(r.review)) return null;
  if (load !== null && !isMs(load)) return null;
  if (firstRead !== null && !isMs(firstRead)) return null;
  if (!isList(r.guess) || !isList(r.add) || !isList(r.mode)) return null;
  return {
    layout: r.layout as ScanTimingRow["layout"], frames: r.frames as number, read: r.read as number | null,
    guess: r.guess, add: r.add, mode: r.mode, review: r.review as number | null,
    load: load as number | null, firstRead: firstRead as number | null,
  };
}

const list = (v: number[]) => (v.length ? v.join(",") : "-");

/** `[scan-timing] layout=phone frames=84 read=410 guess=2900,3100 add=1900 mode=- review=950 load=2400 firstRead=4100`. Pure. */
export function scanTimingLine(r: ScanTimingRow): string {
  return `[scan-timing] layout=${r.layout} frames=${r.frames} read=${r.read ?? "-"} guess=${list(r.guess)} add=${list(r.add)} mode=${list(r.mode)} review=${r.review ?? "-"} load=${r.load ?? "-"} firstRead=${r.firstRead ?? "-"}`;
}

export function median(v: number[]): number | null {
  if (!v.length) return null;
  const s = [...v].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2);
}

/**
 * One session's recorder. The scanner calls it as things happen; `row` is the session so far, null when the scanner
 * read no frame (it never got a camera). Each mark is a `performance.now()` time from the caller's own clock.
 */
/** The read median is kept as a histogram of `READ_BUCKET_MS` buckets, the last one taking every slower read, so a
 * session of any length is counted whole in fixed memory. */
export const READ_BUCKET_MS = 10;
const READ_BUCKETS = 500;

export function scanTimer(opened: "phone" | "desk", openedAt = 0) {
  let layout: ScanTimingRow["layout"] = opened;
  const reads = new Array<number>(READ_BUCKETS).fill(0);
  const guess: number[] = [];
  const add: number[] = [];
  const mode: number[] = [];
  let frames = 0;
  let review: number | null = null;
  let load: number | null = null;
  let firstRead: number | null = null;
  const since = (at: number) => Math.min(MAX_MS, Math.max(0, Math.round(at - openedAt)));
  let cardSince: number | null = null;
  let guessed = false;
  let modeAt: number | null = null;
  const keep = (into: number[], ms: number) => {
    if (into.length < MAX_SAMPLES) into.push(Math.min(MAX_MS, Math.max(0, Math.round(ms))));
  };
  return {
    /** A frame was read: it began at `start`, ended at `end`, and held a card or did not. */
    frame(start: number, end: number, card: boolean) {
      frames++;
      reads[Math.min(READ_BUCKETS - 1, Math.max(0, Math.floor((end - start) / READ_BUCKET_MS)))]++;
      if (modeAt !== null) {
        keep(mode, end - modeAt);
        modeAt = null;
      }
      if (card && cardSince === null && !guessed) cardSince = start;
    },
    /** The scanner settled on an empty frame (its own tracker's empty event, never one missed frame): the next card in
     * is a new wait. */
    emptied() {
      cardSince = null;
      guessed = false;
    },
    /** The scanner's answer for the card in view is on screen. Counted once per card in view: a card that replaces
     * another without the frame emptying is not timed, since nothing marks when it came in. */
    answered(at: number) {
      if (firstRead === null) firstRead = since(at);
      if (cardSince === null || guessed) return;
      guessed = true;
      keep(guess, at - cardSince);
    },
    added(startedAt: number, at: number) {
      keep(add, at - startedAt);
    },
    modePressed(at: number) {
      modeAt = at;
    },
    /** The scanner is now drawn in `now`'s layout; a session that has been drawn in both is `mixed`. */
    relayout(now: "phone" | "desk") {
      if (now !== layout) layout = "mixed";
    },
    /** Both models are loaded and warmed; only the first counts. */
    loaded(at: number) {
      if (load === null) load = since(at);
    },
    reviewed(ms: number) {
      review = Math.min(MAX_MS, Math.max(0, Math.round(ms)));
    },
    row(): ScanTimingRow | null {
      if (frames === 0) return null;
      return { layout, frames, read: histogramMedian(reads), guess: [...guess], add: [...add], mode: [...mode], review, load, firstRead };
    },
  };
}

export type ScanTimer = ReturnType<typeof scanTimer>;

/** The median of a read histogram, each read taken at its bucket's middle; an even count averages the two middle reads. */
function histogramMedian(counts: number[]): number | null {
  const total = counts.reduce((a, b) => a + b, 0);
  if (!total) return null;
  const at = (rank: number) => {
    let seen = 0;
    for (let i = 0; i < counts.length; i++) {
      seen += counts[i];
      if (seen > rank) return i * READ_BUCKET_MS + READ_BUCKET_MS / 2;
    }
    return (counts.length - 1) * READ_BUCKET_MS + READ_BUCKET_MS / 2;
  };
  return Math.min(MAX_MS, Math.round((at((total - 1) >> 1) + at(total >> 1)) / 2));
}
