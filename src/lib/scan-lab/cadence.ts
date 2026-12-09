import { isUuid } from "../uuid";
import { INDEX_VERSION } from "./result";
import type { Reading } from "../scan/reading";
import type { Display } from "../scan/steady";

// The lab's cadence log: with "Log every frame" on, the lab records what each frame read, and what the screen showed,
// for `CADENCE_MS` without a tap, so low-light flicker and the dwell can be measured over time rather than at the one
// frame a player tapped (research report, Real photos, 2026-10-16). Readings only: no frame is ever kept in this mode.

/** How long one run logs. */
export const CADENCE_MS = 30_000;
/** A floor, not a sampling rate: every frame the loop reads is logged, since frame-to-frame flicker is what the log
 * measures, and a phone reads one every ~150-300ms. Only a loop faster than 20 a second would lose any. */
export const CADENCE_GAP_MS = 50;
/** The most frames one run may hold: 30s at the floor. */
export const MAX_CADENCE_FRAMES = CADENCE_MS / CADENCE_GAP_MS;
/** The request body cap: a frame is under 300 bytes of JSON. */
export const MAX_CADENCE_BODY = MAX_CADENCE_FRAMES * 300 + 4_000;

export type CadenceFrame = {
  /** ms since the run began. */
  t: number;
  /** The camera's own top 3 for this frame; empty when no card was in view. */
  top: { oracleId: string; score: number }[];
  /** Top-1 over the runner-up; null with no card. */
  margin: number | null;
  /** The card the screen showed at this frame (the steady display); null when it showed no card or was unsure. */
  shown: string | null;
  /** The screen said it was unsure. */
  unsure: boolean;
  /** A card was in view and its answer had not come (matching on the server); absent otherwise. */
  pending?: true;
};

/** `index`: the index that served the run's readings, from the first one that names it. */
export type CadenceRun = { startedAt: number; lastAt: number; frames: CadenceFrame[]; index?: string };

export function startCadence(now: number): CadenceRun {
  return { startedAt: now, lastAt: -Infinity, frames: [] };
}

/** Whether the run's time is up. */
export function cadenceDone(run: CadenceRun, now: number): boolean {
  return now - run.startedAt >= CADENCE_MS || run.frames.length >= MAX_CADENCE_FRAMES;
}

/** The run with this frame logged, or unchanged when it came sooner than `CADENCE_GAP_MS` after the last or the run is
 * done. Pure. */
export function logFrame(run: CadenceRun, r: Reading | "pending", d: Display, now: number): CadenceRun {
  if (cadenceDone(run, now) || now - run.lastAt < CADENCE_GAP_MS) return run;
  const card = r !== "pending" && r.kind === "card" ? r : null;
  const shown = d.reading?.kind === "card" ? (d.reading.guesses[0]?.oracleId ?? null) : null;
  const frame: CadenceFrame = {
    t: Math.round(now - run.startedAt),
    top: card ? card.guesses.slice(0, 3).map((g) => ({ oracleId: g.oracleId, score: round(g.score) })) : [],
    margin: card ? round(card.margin) : null,
    shown,
    unsure: d.reading === null,
    ...(r === "pending" ? { pending: true as const } : {}),
  };
  return { ...run, lastAt: now, frames: [...run.frames, frame], index: run.index ?? card?.index };
}

/** Whether a tap pressed at `pressedAt` fell inside a log run: the one running now, or the last one, which ended at
 * `last.end`. Such a tap keeps no frame, even when its save lands after the run ended. */
export function pressedDuringRun(
  pressedAt: number, running: CadenceRun | null, last: { start: number; end: number } | null,
): boolean {
  if (running && pressedAt >= running.startedAt) return true;
  return last !== null && pressedAt >= last.start && pressedAt <= last.end;
}

const round = (v: number) => Math.round(v * 10_000) / 10_000;

export type CadenceLog = { indexVersion: string; frames: CadenceFrame[] };

const num = (v: unknown, lo: number, hi: number): v is number =>
  typeof v === "number" && Number.isFinite(v) && v >= lo && v <= hi;

/** One posted run, checked field by field; null when anything is off. */
export function parseCadence(raw: unknown): CadenceLog | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.indexVersion !== "string" || !INDEX_VERSION.test(r.indexVersion)) return null;
  if (!Array.isArray(r.frames) || r.frames.length === 0 || r.frames.length > MAX_CADENCE_FRAMES) return null;
  const frames: CadenceFrame[] = [];
  for (const f of r.frames as unknown[]) {
    if (!f || typeof f !== "object") return null;
    const x = f as Record<string, unknown>;
    if (!num(x.t, 0, CADENCE_MS + 60_000) || !Number.isInteger(x.t)) return null;
    if (!Array.isArray(x.top) || x.top.length > 3) return null;
    const top: CadenceFrame["top"] = [];
    for (const g of x.top as unknown[]) {
      const y = (g ?? {}) as Record<string, unknown>;
      if (typeof y.oracleId !== "string" || !isUuid(y.oracleId) || !num(y.score, -1, 1)) return null;
      top.push({ oracleId: y.oracleId, score: y.score });
    }
    if (x.margin !== null && !num(x.margin, -2, 2)) return null;
    if (x.shown !== null && !(typeof x.shown === "string" && isUuid(x.shown))) return null;
    if (typeof x.unsure !== "boolean") return null;
    if (x.pending !== undefined && x.pending !== true) return null;
    frames.push({
      t: x.t, top, margin: x.margin as number | null, shown: x.shown as string | null, unsure: x.unsure,
      ...(x.pending === true ? { pending: true as const } : {}),
    });
  }
  return { indexVersion: r.indexVersion, frames };
}
