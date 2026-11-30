"use client";

import { BusyEdge } from "../ui/pending-mark";
import { usePendingReport } from "./pending-report";

/**
 * The in-page link's pending mark (navigation-pending handoff, P2): a strip along the bottom edge
 * of the link's border box with a 40% `--fg-muted` segment sweeping through it. Indeterminate: it
 * loops and never fills. The host needs only `relative` (the edge clips itself), and takes its pending fill
 * through `:has([data-pending])`. The strip is `BusyEdge`, the same drawing a busy button wears.
 */
export function PendingTrack({ href }: { href: string }) {
  return <BusyEdge busy={usePendingReport(href)} />;
}
