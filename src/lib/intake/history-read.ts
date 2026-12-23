import { and, desc, eq, inArray, or, sql, type SQL } from "drizzle-orm";

import { db } from "../../db";
import { cards, intakeReads } from "../../db/schema";
import {
  CHOOSE_HISTORY_PAGE, decodeKey, encodeKey, shapeRun,
  type ChooseHistoryPage, type ChooseHistoryRow, type HistoryKey,
} from "./history";
import { loadHiddenIds } from "../commanders/hidden";
import { loadCommanderPrintings } from "../sets/printed-in-read";
import { loadIntakeThemes } from "./search";
import { parseChooseParams } from "./params";
import type { Labels } from "./present";
import { loadTheRead, reapAbandonedReads, type TheReadState } from "./run-store";
import { reportSurvived } from "../sentry/survived";

/**
 * The player's own Help me choose runs, for History. SERVER-ONLY. Stored reads: no model call, no
 * credit reserved. The one write is the reaper, which returns the credit of an abandoned pending
 * read exactly as `loadTheRead` does, so a dead read never sits in the list as `reading`.
 */

const createdAt = sql`date_trunc('milliseconds', ${intakeReads.createdAt})`;

/** The keyset predicate, exported so the emitted SQL is pinned by a test. */
export function afterKey(key: HistoryKey | null): SQL | undefined {
  if (!key) return undefined;
  return sql`(${createdAt}, ${intakeReads.id}) < (${key.at}::timestamp, ${key.id}::uuid)`;
}

/** The page query, built apart from running it so a test can render it. */
export function runsPageQuery(userId: string, key: HistoryKey | null, limit: number) {
  return db.select({
    id: intakeReads.id,
    createdAt: intakeReads.createdAt,
    status: intakeReads.status,
    errorClass: intakeReads.errorClass,
    ask: intakeReads.ask,
    result: intakeReads.result,
  }).from(intakeReads)
    .where(and(
      eq(intakeReads.userId, userId),
      // A run without its ask cannot be named or reopened: a row from before the column, or the retired engine's.
      sql`${intakeReads.ask} is not null`,
      or(
        eq(intakeReads.status, "ok"),
        eq(intakeReads.status, "pending"),
        and(eq(intakeReads.status, "failed"), eq(intakeReads.errorClass, "nothing_valid")),
      ),
      afterKey(key),
    ))
    .orderBy(desc(createdAt), desc(intakeReads.id))
    .limit(limit + 1);
}

export async function loadChooseHistory(
  userId: string,
  /** `path` is where Help me choose lives for the reader (`choosePath`), which the caller resolves from its own env: this read needs no request. */
  opts: { path: string; cursor?: string | null; limit?: number; now?: Date },
): Promise<ChooseHistoryPage> {
  const limit = opts.limit ?? CHOOSE_HISTORY_PAGE;
  const key = decodeKey(opts.cursor);
  await reapAbandonedReads(userId, opts.now);
  const { path } = opts;
  const found = await runsPageQuery(userId, key, limit);
  const more = found.length > limit;
  const page = found.slice(0, limit);
  // Read once per page, not per row, and only when some row has picks to filter: a hidden pick is neither drawn
  // nor counted in any row.
  const hidden = new Set(page.some(hasPicks) ? await loadHiddenIds(userId) : []);
  const labels = await freeRunLabels(page);
  const rows = page.flatMap((r) => {
    const row = r.ask === null ? null : shapeRun({ ...r, ask: r.ask }, path, hidden, labels);
    return row ? [row] : [];
  });
  const last = page[page.length - 1];
  return {
    rows: await withArt(rows),
    nextCursor: more && last ? encodeKey({ at: last.createdAt.toISOString(), id: last.id }) : null,
  };
}

/**
 * The names a free run's title draws its themes and sets by: read only when a free run on the page
 * has some, and a decoration, so a failed read names them by their slugs and codes.
 */
async function freeRunLabels(page: readonly { ask: string | null }[]): Promise<Labels> {
  const asks = page.flatMap((r) => (r.ask !== null ? [parseChooseParams(new URLSearchParams(r.ask))] : []))
    .filter((p) => !p.words.trim());
  const [themes, sets] = await Promise.all([
    asks.some((p) => p.themes.length > 0) ? loadIntakeThemes().catch((error) => {
      reportSurvived("choose.themes", error);
      return [];
    }) : [],
    asks.some((p) => p.sets.length > 0) ? loadCommanderPrintings().then((x) => x.sets).catch((error) => {
      reportSurvived("choose.sets", error);
      return [];
    }) : [],
  ]);
  const theme = new Map(themes.map((t) => [t.slug, t.label]));
  const set = new Map(sets.map((s) => [s.code, s.name]));
  return { theme: (slug) => theme.get(slug) ?? slug, card: null, set: (code) => set.get(code) ?? code.toUpperCase() };
}

/** Whether a run carries any stored pick the hidden set could filter: only a finished run draws or counts them. */
function hasPicks(r: { status: string; result: unknown }): boolean {
  const picks = (r.result as { picks?: unknown } | null)?.picks;
  return r.status === "ok" && Array.isArray(picks) && picks.length > 0;
}

/**
 * The art behind each row's thumbs: the catalog's crop, or its image where it has no crop. A
 * decoration, so a failed read draws the thumbs bare rather than taking the list down.
 */
async function withArt(rows: ChooseHistoryRow[]): Promise<ChooseHistoryRow[]> {
  const ids = [...new Set(rows.flatMap((r) => r.thumbs))];
  if (ids.length === 0) return rows;
  const art = await db.select({ id: cards.oracleId, crop: cards.artCropUri, image: cards.imageUri }).from(cards)
    .where(inArray(cards.oracleId, ids)).catch((error) => {
      reportSurvived("choose.history-art", error);
      return [];
    });
  const byId = new Map(art.map((a) => [a.id, a.crop ?? a.image ?? null]));
  return rows.map((r) => ({ ...r, thumbArt: r.thumbs.map((id) => byId.get(id) ?? null) }));
}

/**
 * Whether the player has a run History lists, for the New deck door's link: one indexed read. A hint
 * rather than the list itself: it does not reap an abandoned read, so a player whose only run died
 * unreaped sees the link and an empty list until the list's own read reaps it.
 */
export async function hasListableRun(userId: string): Promise<boolean> {
  const [row] = await db.select({ id: intakeReads.id }).from(intakeReads)
    .where(and(
      eq(intakeReads.userId, userId),
      sql`${intakeReads.ask} is not null`,
      or(
        eq(intakeReads.status, "ok"),
        eq(intakeReads.status, "pending"),
        and(eq(intakeReads.status, "failed"), eq(intakeReads.errorClass, "nothing_valid")),
      ),
    ))
    .limit(1);
  return row !== undefined;
}

/** A run opened from History: where it stands, and when it was made. Null for a run that is not the player's. */
export async function loadPastRead(
  readId: string,
  userId: string,
  now: Date = new Date(),
): Promise<{ state: TheReadState; at: string } | null> {
  const [row] = await db.select({ createdAt: intakeReads.createdAt }).from(intakeReads)
    .where(and(eq(intakeReads.id, readId), eq(intakeReads.userId, userId)));
  if (!row) return null;
  return { state: await loadTheRead(readId, userId, now), at: row.createdAt.toISOString() };
}

export type { ChooseHistoryRow };
