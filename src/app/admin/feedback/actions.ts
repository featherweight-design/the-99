"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "../../../lib/admin/access";
import { markFeedbackDone, markFeedbackRead, readFeedback, reopenFeedback } from "../../../lib/admin/feedback";
import type { FeedbackRow } from "../../../lib/admin/feedback-rule";
import { feedbackEnabled } from "../../../lib/feedback/flag";
import { requestFlags } from "../../../lib/flags/request";
import { reportSurvived } from "../../../lib/sentry/survived";

// The Feedback tab's actions (flyer trial, admin Feedback PR B). Every export calls `requireAdmin()` on its first line
// (`actions.test.ts` reads every action module under src/app/admin). Arguments are untrusted: the library parses the
// id, the filter and the offset. Nothing here logs an answer.

/** Opens a row: sets `read_at` once. `{ ok: false }` leaves the row as it was (a bad id, or the write failed). */
export async function markRead(id: unknown): Promise<{ ok: boolean }> {
  const { userId } = await requireAdmin();
  try {
    if (!feedbackEnabled(await requestFlags(userId))) return { ok: false };
    const res = await markFeedbackRead(id);
    // The admin layout draws Feedback's unread count and Today's ◆; a shared layout is not refetched on a tab move.
    if (res.ok) revalidatePath("/admin", "layout");
    return { ok: res.ok };
  } catch (error) {
    reportSurvived("admin.feedback", error);
    return { ok: false };
  }
}

/**
 * Mark done (admin redesign A6): sets `done_at` (and reads the row). Instant on the page, which takes the row away and
 * offers Undo; `{ ok: false }` puts it back. The layout's unread count and Today's lines move with it.
 */
export async function markDone(id: unknown): Promise<{ ok: boolean }> {
  const { userId } = await requireAdmin();
  try {
    if (!feedbackEnabled(await requestFlags(userId))) return { ok: false };
    const res = await markFeedbackDone(id);
    if (res.ok) revalidatePath("/admin", "layout");
    return { ok: res.ok };
  } catch (error) {
    reportSurvived("admin.feedback", error);
    return { ok: false };
  }
}

/** Reopen, and Mark done's Undo (A6): clears `done_at`. */
export async function reopen(id: unknown): Promise<{ ok: boolean }> {
  const { userId } = await requireAdmin();
  try {
    if (!feedbackEnabled(await requestFlags(userId))) return { ok: false };
    const res = await reopenFeedback(id);
    if (res.ok) revalidatePath("/admin", "layout");
    return { ok: res.ok };
  } catch (error) {
    reportSurvived("admin.feedback", error);
    return { ok: false };
  }
}

/** The next page of rows for a filter (and an account, when the page is filtered to one), `offset` rows in. Off, or any failure, reads as `{ ok: false }`. */
export async function loadMore(filter: unknown, offset: unknown, account: unknown = null): Promise<{ ok: true; rows: FeedbackRow[]; hasMore: boolean } | { ok: false }> {
  const { userId } = await requireAdmin();
  try {
    if (!feedbackEnabled(await requestFlags(userId))) return { ok: false };
    const read = await readFeedback({ filter, account, offset: typeof offset === "number" ? offset : 0 });
    return { ok: true, rows: read.rows, hasMore: read.hasMore };
  } catch (error) {
    reportSurvived("admin.feedback", error);
    return { ok: false };
  }
}
