"use server";

// The release-day takeover's one call (Set release R13; readiness C28), from `ReleaseTakeoverHost` in the shell. The
// reader comes from the session. The host sends the browser's own date, because T1 is the reader's release day.

import { currentUserId } from "../../lib/auth";
import { requestFlags } from "../../lib/flags/request";
import { releaseEnabled } from "../../lib/releases/flag";
import { releaseOnDay } from "../../lib/releases/records";
import { claimTakeover, loadTakeoverView, plausibleLocalDate, releasesKindOn, type ReleaseTakeoverView } from "../../lib/releases/takeover";
import { captureServerError } from "../../lib/sentry/capture";

/**
 * The takeover this reader is owed today, or null: a release out on `localDate` (which must be today somewhere),
 * RELEASE_ENABLED on, the Releases kind on, and not yet seen on any device. Handing it out records it seen, in one
 * write that only one call can win. A failed read or write is null (no takeover), reported.
 */
export async function releaseTakeoverAction(localDate: unknown): Promise<ReleaseTakeoverView | null> {
  if (typeof localDate !== "string") return null;
  const record = releaseOnDay(localDate);
  if (!record || !plausibleLocalDate(localDate, new Date())) return null;
  // Read on mount, so it can run while a session token has lapsed: no reader is no takeover, not a thrown request.
  const userId = await currentUserId();
  if (userId === null) return null;
  try {
    if (!releaseEnabled(await requestFlags(userId))) return null;
    if (!(await releasesKindOn(userId))) return null;
    // The view is read first, so a read that fails leaves the takeover owed for the next open.
    const view = await loadTakeoverView(userId, record);
    return (await claimTakeover(userId, record)) ? view : null;
  } catch (error) {
    captureServerError("release-takeover", error);
    return null;
  }
}
