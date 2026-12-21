import { PgDialect } from "drizzle-orm/pg-core";
import type { SQL } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";

const execute = vi.fn();
const requireAdmin = vi.fn();
const listAccounts = vi.fn();
vi.mock("../../db", () => ({ db: { execute: (q: unknown) => execute(q) } }));
vi.mock("./access", () => ({ requireAdmin: () => requireAdmin() }));
vi.mock("./accounts", async (orig) => ({ ...(await orig<typeof import("./accounts")>()), listAccounts: () => listAccounts() }));

const { readFeedback, markFeedbackRead, markFeedbackDone, reopenFeedback, feedbackQuery, markReadQuery, markDoneQuery, reopenQuery, accountFeedbackQuery, readAccountFeedback } = await import("./feedback");

const text = (q: SQL) => new PgDialect().sqlToQuery(q);
const U = "user_2abcdefghijk";
const ID = "11111111-1111-4111-8111-111111111111";
const notFound = () => {
  throw new Error("NEXT_HTTP_ERROR_FALLBACK;404");
};

function stat(rows: unknown[], extra: Record<string, unknown> = {}) {
  return { rows: [{ rows, total: 3, problems: 2, check_ins: 1, done: 5, fresh: 2, avg: 4, ...extra }] };
}

beforeEach(() => {
  execute.mockReset();
  requireAdmin.mockReset().mockResolvedValue({ userId: "user_admin", env: "production" });
  listAccounts.mockReset().mockResolvedValue({ accounts: [{ id: U, name: "Colin R.", email: "c•••@g•••.com", named: true }], clerk: "ok" });
});

describe("a non-admin", () => {
  it("gets nothing: both functions reject and the db is never touched", async () => {
    requireAdmin.mockImplementation(notFound);
    await expect(readFeedback({ filter: "all" })).rejects.toThrow("404");
    await expect(markFeedbackRead(ID)).rejects.toThrow("404");
    await expect(markFeedbackDone(ID)).rejects.toThrow("404");
    await expect(reopenFeedback(ID)).rejects.toThrow("404");
    expect(execute).not.toHaveBeenCalled();
    expect(listAccounts).not.toHaveBeenCalled();
  });
});

describe("feedbackQuery", () => {
  it("aliases and qualifies every column, and parameterizes filter, limit and offset", () => {
    const q = text(feedbackQuery("problem", 50, 100));
    expect(q.sql).toContain("from feedback f");
    expect(q.sql).toContain("left join flag_group_members fm on fm.user_id = f.user_id");
    expect(q.sql).toContain("left join flag_groups g on g.id = fm.group_id");
    expect(q.sql).toContain("order by f.created_at desc, f.id desc");
    // The counts are one pass, and the average counts only what coerceAnswers would show: a JSON number 1..5.
    expect(q.sql).toContain("from feedback c) t");
    expect(q.sql).toContain("case when jsonb_typeof(c.answers->'rating') = 'number' then (c.answers->>'rating')::numeric end) in (1, 2, 3, 4, 5)");
    expect(q.params).toEqual(["problem", "problem", "problem", null, null, 51, 100, null, null]);
    // No bare `feedback.` qualification dropped and no unaliased column in the subqueries.
    expect(q.sql).not.toMatch(/\bfrom feedback where\b/);
  });
});

describe("feedbackQuery triage (A6)", () => {
  it("splits open from done: open pills read done_at is null, Done reads done_at is not null, counts by both", () => {
    const q = text(feedbackQuery("done", 50, 0));
    expect(q.sql).toContain("when $1::text = 'done' then f.done_at is not null");
    expect(q.sql).toContain("else f.done_at is null and ($2::text = 'all' or f.kind = $3::text) end");
    expect(q.sql).toContain("(count(*) filter (where c.done_at is null))::int as total");
    expect(q.sql).toContain("(count(*) filter (where c.done_at is not null))::int as done");
    expect(q.params.slice(0, 3)).toEqual(["done", "done", "done"]);
  });

  it("narrows the rows and every count to one account, as a parameter", () => {
    const q = text(feedbackQuery("all", 50, 0, U));
    expect(q.sql).toContain("and ($4::text is null or f.user_id = $5::text)");
    expect(q.sql).toContain("where ($8::text is null or c.user_id = $9::text)) t");
    expect(q.params).toEqual(["all", "all", "all", U, U, 51, 0, U, U]);
  });
});

describe("readFeedback", () => {
  const row = (over: Record<string, unknown> = {}) => ({
    id: ID, userId: U, kind: "problem", groupName: "testers", createdAt: "2026-11-10T10:00:00", readAt: null,
    page: "/decks", device: "iPhone", digest: "abcdef1234567890", source: "error", answers: { what: "broke", doing: 5 },
    doneAt: null, sentryEventId: null, ...over,
  });

  it("returns masked names, coerced answers and counts; a user id only in the account link, never an email", async () => {
    execute.mockResolvedValue(stat([row(), row({ id: "22222222-2222-4222-8222-222222222222", userId: null, kind: "check_in", source: "report", answers: null })]));
    const out = await readFeedback({ filter: "all" });
    expect(out.rows[0]).toMatchObject({ name: "Colin R.", group: "testers", unread: true, digest: "abcdef12", at: "2026-11-10T10:00:00.000Z", answers: { what: "broke", doing: "" } });
    expect(out.rows[1].name).toBeNull();
    expect(out.rows[1].answers).toEqual({ rating: null, uses: [], pod: "", note: "" });
    expect(out.counts).toEqual({ all: 3, problem: 2, check_in: 1, done: 5 });
    expect(out.fresh).toBe(2);
    expect(out.avg).toBe(4);
    expect(out.rows[0].accountHref).toBe(`/admin/accounts/${U}`);
    expect(out.rows[1].accountHref).toBeNull();
    const json = JSON.stringify(out.rows.map(({ accountHref: _a, ...rest }) => rest));
    expect(json).not.toContain(U);
    expect(json).not.toMatch(/[^\s"@]+@[^\s"@]+\.[a-z]+/i);
    expect(json).not.toContain("userId");
  });

  it("names an id Clerk does not list as an unlisted account, still masked", async () => {
    listAccounts.mockResolvedValue({ accounts: [], clerk: "down" });
    execute.mockResolvedValue(stat([row()]));
    const out = await readFeedback({});
    expect(out.rows[0].name).toMatch(/^Account/);
    expect(JSON.stringify({ ...out.rows[0], accountHref: null })).not.toContain(U);
  });

  it("reports hasMore from the extra row and trims it; bad filter reads as all", async () => {
    execute.mockResolvedValue(stat([row(), row({ id: "33333333-3333-4333-8333-333333333333" })]));
    const out = await readFeedback({ filter: "'; drop", limit: 1 });
    expect(out.rows).toHaveLength(1);
    expect(out.hasMore).toBe(true);
    expect(text(execute.mock.calls[0][0]).params.slice(0, 2)).toEqual(["all", "all"]);
  });

  it("reads done_at, links a problem's error to Sentry by event id else digest, and a check-in to nothing", async () => {
    const ev = "0123456789abcdef0123456789abcdef";
    execute.mockResolvedValue(
      stat([
        row({ doneAt: "2026-11-09T08:00:00", sentryEventId: ev }),
        row({ id: "44444444-4444-4444-8444-444444444444", digest: null, sentryEventId: null }),
        row({ id: "55555555-5555-4555-8555-555555555555", kind: "check_in", sentryEventId: ev }),
      ]),
    );
    const out = await readFeedback({ filter: "done" });
    expect(out.rows[0].doneAt).toBe("2026-11-09T08:00:00.000Z");
    expect(out.rows[0].sentryHref).toContain(`query=${ev}`);
    expect(out.rows[1]).toMatchObject({ doneAt: null, sentryHref: null });
    expect(out.rows[2].sentryHref).toBeNull();
  });

  it("passes a valid account through and drops anything else", async () => {
    execute.mockResolvedValue(stat([]));
    await readFeedback({ account: U });
    expect(text(execute.mock.calls[0][0]).params[3]).toBe(U);
    await readFeedback({ account: "user_x' or 1=1" });
    expect(text(execute.mock.calls[1][0]).params[3]).toBeNull();
  });

  it("skips Clerk when no row has an account, and an empty average is null", async () => {
    execute.mockResolvedValue(stat([row({ userId: null })], { avg: null }));
    const out = await readFeedback();
    expect(listAccounts).not.toHaveBeenCalled();
    expect(out.avg).toBeNull();
  });
});

describe("markFeedbackRead", () => {
  it("rejects anything that is not a uuid without touching the db", async () => {
    for (const bad of ["x", null, undefined, 5, {}, [ID], { id: ID }, `${ID}'; drop table feedback; --`, "1 or 1=1", ""]) {
      expect(await markFeedbackRead(bad)).toEqual({ ok: false });
    }
    expect(execute).not.toHaveBeenCalled();
  });

  it("sets read_at only, while it is still null, with the id as a parameter", async () => {
    execute.mockResolvedValue({ rowCount: 1 });
    expect(await markFeedbackRead(ID)).toEqual({ ok: true, changed: true });
    const q = text(execute.mock.calls[0][0]);
    expect(q.sql).toBe("update feedback set read_at = now() where id = $1 and read_at is null");
    expect(q.params).toEqual([ID]);
    expect(text(markReadQuery(ID)).sql).not.toMatch(/answers|user_id|delete|select/);
  });

  it("is idempotent: a second call changes nothing", async () => {
    execute.mockResolvedValue({ rowCount: 0 });
    expect(await markFeedbackRead(ID)).toEqual({ ok: true, changed: false });
  });
});

describe("markFeedbackDone and reopenFeedback (A6)", () => {
  it("reject anything that is not a uuid without touching the db", async () => {
    for (const bad of ["x", null, 5, `${ID}'; drop table feedback; --`]) {
      expect(await markFeedbackDone(bad)).toEqual({ ok: false });
      expect(await reopenFeedback(bad)).toEqual({ ok: false });
    }
    expect(execute).not.toHaveBeenCalled();
  });

  it("mark done sets done_at (and reads the row) only while open; reopen clears it only while done", async () => {
    execute.mockResolvedValue({ rowCount: 1 });
    expect(await markFeedbackDone(ID)).toEqual({ ok: true, changed: true });
    expect(text(execute.mock.calls[0][0]).sql).toBe(
      "update feedback set done_at = now(), read_at = coalesce(read_at, now()) where id = $1 and done_at is null",
    );
    expect(await reopenFeedback(ID)).toEqual({ ok: true, changed: true });
    expect(text(execute.mock.calls[1][0]).sql).toBe("update feedback set done_at = null where id = $1 and done_at is not null");
    for (const q of [markDoneQuery(ID), reopenQuery(ID)]) expect(text(q).sql).not.toMatch(/answers|user_id|delete|select/);
  });

  it("is idempotent: a repeat changes nothing", async () => {
    execute.mockResolvedValue({ rowCount: 0 });
    expect(await markFeedbackDone(ID)).toEqual({ ok: true, changed: false });
    expect(await reopenFeedback(ID)).toEqual({ ok: true, changed: false });
  });
});

describe("readAccountFeedback (C8)", () => {
  it("counts one account's rows by kind and open, as a parameter, reading no text", () => {
    const q = text(accountFeedbackQuery(U));
    expect(q.sql).toContain("from feedback f where f.user_id = $1");
    expect(q.sql).toContain("(count(*) filter (where f.done_at is null))::int as open");
    expect(q.sql).not.toMatch(/answers|page|device/);
    expect(q.params).toEqual([U]);
  });

  it("answers null when the account sent nothing, else the counts and the Feedback link for it", async () => {
    execute.mockResolvedValueOnce({ rows: [{ problems: 0, check_ins: 0, open: 0, newest: null }] });
    expect(await readAccountFeedback(U)).toBeNull();
    execute.mockResolvedValueOnce({ rows: [{ problems: 2, check_ins: 1, open: 1, newest: "2026-12-19T10:00:00" }] });
    expect(await readAccountFeedback(U)).toEqual({
      problems: 2,
      checkIns: 1,
      open: 1,
      newest: "2026-12-19T10:00:00.000Z",
      href: `/admin/feedback?account=${U}`,
    });
  });
});
