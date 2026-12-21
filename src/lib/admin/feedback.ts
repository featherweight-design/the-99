import { sql, type SQL } from "drizzle-orm";
import { db } from "../../db";
import { requireAdmin } from "./access";
import { listAccounts } from "./accounts";
import { sentryIssueUrl } from "./elsewhere";
import { coerceAnswers, parseFeedbackAccount, parseFeedbackFilter, type FeedbackFilter, type FeedbackKind, type FeedbackRow } from "./feedback-rule";
import { unlistedAccount } from "./mask";
import { namesFor } from "./names";
import { utc } from "./invites";

/**
 * The Feedback tab's read (flyer trial, admin Feedback PR A). SERVER-ONLY. The first statement is the admin check (a
 * loader re-checks even though the page does); then ONE statement returns the page, the counts, the unread count and
 * the average rating. A row carries the masked name, never an email; the account id leaves only inside the link to its
 * admin account page (`accountHref`, admin redesign A6), which the admin pages already take by that id.
 */
export type FeedbackRead = {
  rows: FeedbackRow[];
  /** Open rows (all, and by kind) and the rows marked done (A6), for the account when the read is filtered to one. */
  counts: { all: number; problem: number; check_in: number; done: number };
  /** Rows no admin has opened yet. */
  fresh: number;
  /** Average of the check-ins' valid 1..5 ratings; null with none. */
  avg: number | null;
  hasMore: boolean;
};

type RawRow = {
  id: string;
  userId: string | null;
  kind: FeedbackKind;
  groupName: string | null;
  createdAt: string;
  readAt: string | null;
  doneAt: string | null;
  sentryEventId: string | null;
  page: string | null;
  device: string | null;
  digest: string | null;
  source: string | null;
  answers: unknown;
};

/**
 * The statement. `f`, `fm` and `g` are aliased and every column is qualified; the filter, limit and offset are
 * parameters. A rating counts toward the average only when it is a JSON number equal to 1, 2, 3, 4 or 5 (what `coerceAnswers` shows), so a malformed answer
 * cannot throw the cast. One group per account at most (`flag_group_members` is keyed on `user_id`), so the join
 * cannot repeat a row.
 */
export function feedbackQuery(filter: FeedbackFilter, limit: number, offset: number, account: string | null = null): SQL {
  return sql`with page as (
      select f.id, f.user_id, f.kind, f.answers, f.page, f.device, f.digest, f.sentry_event_id, f.source, f.created_at, f.read_at,
        f.done_at, g.name as group_name
      from feedback f
      left join flag_group_members fm on fm.user_id = f.user_id
      left join flag_groups g on g.id = fm.group_id
      where (case when ${filter}::text = 'done' then f.done_at is not null
                  else f.done_at is null and (${filter}::text = 'all' or f.kind = ${filter}::text) end)
        and (${account}::text is null or f.user_id = ${account}::text)
      order by f.created_at desc, f.id desc
      limit ${limit + 1} offset ${offset}
    )
    select
      coalesce((select json_agg(json_build_object(
        'id', p.id, 'userId', p.user_id, 'kind', p.kind, 'groupName', p.group_name, 'createdAt', p.created_at,
        'readAt', p.read_at, 'doneAt', p.done_at, 'page', p.page, 'device', p.device, 'digest', p.digest,
        'sentryEventId', p.sentry_event_id, 'source', p.source, 'answers', p.answers
      ) order by p.created_at desc, p.id desc) from page p), '[]'::json) as rows,
      t.total, t.problems, t.check_ins, t.done, t.fresh, t.avg
    from (select
        (count(*) filter (where c.done_at is null))::int as total,
        (count(*) filter (where c.done_at is null and c.kind = 'problem'))::int as problems,
        (count(*) filter (where c.done_at is null and c.kind = 'check_in'))::int as check_ins,
        (count(*) filter (where c.done_at is not null))::int as done,
        (count(*) filter (where c.read_at is null))::int as fresh,
        (avg((c.answers->>'rating')::numeric) filter (
          where c.kind = 'check_in'
            and (case when jsonb_typeof(c.answers->'rating') = 'number' then (c.answers->>'rating')::numeric end) in (1, 2, 3, 4, 5)
        ))::float8 as avg
      from feedback c
      where (${account}::text is null or c.user_id = ${account}::text)) t`;
}

/**
 * Mark done and Reopen (A6): `done_at` set to now, or cleared. Marking done also reads the row (a handled report is not
 * new). Each touches one row and only when the state changes, so a repeat press changes nothing.
 */
export const markDoneQuery = (id: string): SQL =>
  sql`update feedback set done_at = now(), read_at = coalesce(read_at, now()) where id = ${id} and done_at is null`;
export const reopenQuery = (id: string): SQL => sql`update feedback set done_at = null where id = ${id} and done_at is not null`;

/**
 * The account page's Feedback section (admin redesign C8): this account's rows as counts only (never what it wrote), the
 * open ones, and when it last sent any. One row, every count zero and `newest` null when it sent none.
 */
export const accountFeedbackQuery = (userId: string): SQL => sql`select
    (count(*) filter (where f.kind = 'problem'))::int as problems,
    (count(*) filter (where f.kind = 'check_in'))::int as check_ins,
    (count(*) filter (where f.done_at is null))::int as open,
    max(f.created_at) as newest
  from feedback f where f.user_id = ${userId}`;

export type AccountFeedback = { problems: number; checkIns: number; open: number; newest: string; href: string } | null;

/** C8's counts, or null when the account sent nothing. No admin gate of its own: the account page that calls it has one. */
export async function readAccountFeedback(userId: string): Promise<AccountFeedback> {
  const { rows } = await db.execute<{ problems: number; check_ins: number; open: number; newest: string | null }>(accountFeedbackQuery(userId));
  const r = rows[0];
  if (!r || r.newest === null) return null;
  return {
    problems: r.problems,
    checkIns: r.check_ins,
    open: r.open,
    newest: utc(r.newest)!.toISOString(),
    href: `/admin/feedback?account=${encodeURIComponent(userId)}`,
  };
}

/** The statement that opens a row: sets `read_at` and nothing else, and only while it is still null. */
export const markReadQuery = (id: string): SQL => sql`update feedback set read_at = now() where id = ${id} and read_at is null`;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function readFeedback(opts: { filter?: unknown; account?: unknown; limit?: number; offset?: number } = {}): Promise<FeedbackRead> {
  await requireAdmin();
  const filter = parseFeedbackFilter(opts.filter);
  const account = parseFeedbackAccount(opts.account);
  const limit = Number.isInteger(opts.limit) && opts.limit! > 0 ? Math.min(opts.limit!, 200) : 50;
  const offset = Number.isInteger(opts.offset) && opts.offset! > 0 ? Math.min(opts.offset!, 100_000) : 0;
  const { rows: out } = await db.execute<{
    rows: RawRow[];
    total: number;
    problems: number;
    check_ins: number;
    done: number;
    fresh: number;
    avg: number | null;
  }>(feedbackQuery(filter, limit, offset, account));
  const [r] = out;
  const raw = r.rows;
  const ids = raw.flatMap((x) => (x.userId ? [x.userId] : []));
  // Clerk down falls back to stored ids (`listAccounts`), which `namesFor` names as `Account ·xxxx`; never throws here.
  const names = ids.length ? namesFor(ids, (await listAccounts()).accounts) : {};
  const rows: FeedbackRow[] = raw.slice(0, limit).map((x) => ({
    id: x.id,
    kind: x.kind,
    name: x.userId ? (names[x.userId] ?? unlistedAccount(x.userId).name) : null,
    group: x.groupName,
    at: utc(x.createdAt)!.toISOString(),
    unread: x.readAt === null,
    page: x.page,
    device: x.device,
    digest: x.digest ? x.digest.slice(0, 8) : null,
    source: x.source,
    answers: coerceAnswers(x.kind, x.answers),
    doneAt: x.doneAt ? utc(x.doneAt)!.toISOString() : null,
    accountHref: x.userId ? `/admin/accounts/${encodeURIComponent(x.userId)}` : null,
    sentryHref: x.kind === "problem" ? sentryIssueUrl({ eventId: x.sentryEventId, digest: x.digest }) : null,
  }));
  return {
    rows,
    counts: { all: r.total, problem: r.problems, check_in: r.check_ins, done: r.done },
    fresh: r.fresh,
    avg: r.avg === null ? null : Number(r.avg),
    hasMore: raw.length > limit,
  };
}

/** Opens a row: admin only, a uuid only, idempotent. `changed` is false when it was already read or does not exist. */
export async function markFeedbackRead(id: unknown): Promise<{ ok: true; changed: boolean } | { ok: false }> {
  await requireAdmin();
  if (typeof id !== "string" || !UUID.test(id)) return { ok: false };
  const res = await db.execute(markReadQuery(id));
  return { ok: true, changed: (res.rowCount ?? 0) > 0 };
}

const setDone = async (id: unknown, query: (id: string) => SQL): Promise<{ ok: true; changed: boolean } | { ok: false }> => {
  await requireAdmin();
  if (typeof id !== "string" || !UUID.test(id)) return { ok: false };
  const res = await db.execute(query(id));
  return { ok: true, changed: (res.rowCount ?? 0) > 0 };
};

/** Mark done (A6): admin only, a uuid only, idempotent. */
export const markFeedbackDone = (id: unknown) => setDone(id, markDoneQuery);

/** Reopen (A6), and Mark done's Undo: admin only, a uuid only, idempotent. */
export const reopenFeedback = (id: unknown) => setDone(id, reopenQuery);
