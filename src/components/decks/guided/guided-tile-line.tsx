"use client";

// The guided build's mark on a deck's tile (G6, STATES "Deck tile / page"): `Sharpening toward X · 0:05` (a drafted v2 run: `Building toward X`) in the /decks tile's detail row
// while the run is going, and a short or failed run's sentence for the day after it. Home's resume row has one slot a line can hold (its
// stamp), so it carries the clock alone. The clock starts blank and fills after mount: the server's `now` is not the reader's.
import { useEffect, useState } from "react";
import { guidedBuildCopy } from "../../../lib/copy/guided-build";
import type { GuidedTile } from "../../../lib/guided/tile";
import { UPGRADE_REAP_MS } from "../../../lib/precons/upgrade/constants";
import { clockOf } from "../precons/upgrade/wait-view";

const copy = guidedBuildCopy.line;
/** A drafted v2 run's words (R3), else v1's. */
const linesOf = (g: { draft?: boolean }) => (g.draft ? copy.v2 : copy);

/** The words a screen reader gets for the tile: the line without its ticking clock, so the tile's name does not change each second. */
export function guidedTileSpoken(g: GuidedTile): string {
  const c = linesOf(g);
  return g.status === "running" ? c.runningSpoken(g.strategyLabel) : g.status === "failed" ? c.failed(g.strategyLabel) : c.short(g.strategyLabel);
}

/** Null before mount, and once the run is past the reaper's limit: a cached payload must not keep a dead run ticking. */
function useRunClock(startedAt: Date): string | null {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0);
    const t = setInterval(tick, 1000);
    return () => { clearTimeout(first); clearInterval(t); };
  }, []);
  if (now === null || now - startedAt.getTime() >= UPGRADE_REAP_MS) return null;
  return clockOf(now - startedAt.getTime());
}

function Clock({ startedAt, render, fallback = "" }: { startedAt: Date; render: (clock: string) => string; fallback?: string }) {
  const clock = useRunClock(startedAt);
  return <>{clock === null ? fallback : render(clock)}</>;
}

/** The /decks tile's detail text. */
export function GuidedTileText({ guided }: { guided: GuidedTile }) {
  const c = linesOf(guided);
  if (guided.status === "running") return <Clock startedAt={guided.startedAt} render={(clock) => c.running(guided.strategyLabel, clock)} />;
  return <>{guided.status === "failed" ? c.failed(guided.strategyLabel) : c.short(guided.strategyLabel)}</>;
}

/** Home's resume row stamp, while the run is going. */
export function GuidedStamp({ startedAt, stamp, draft }: { startedAt: Date; stamp: string; draft?: boolean }) {
  return <Clock startedAt={startedAt} render={linesOf({ draft }).runningStamp} fallback={stamp} />;
}
