// The admin push (admin redesign B7): the window key, when the next window is due (at most one an hour), the queue statement
// (owner, device only, a repeat free), what the flush reads (counts and masked names only), and the nudge (never throws).
import { PgDialect } from "drizzle-orm/pg-core";
import type { SQL } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  disputes: vi.fn(),
  listAccounts: vi.fn(),
  kick: vi.fn(),
  after: vi.fn(),
  capture: vi.fn(),
}));
vi.mock("next/server", () => ({ after: m.after }));
vi.mock("../../db", () => ({ db: {} }));
vi.mock("../payments/admin-read", () => ({ disputesOpenedBetween: m.disputes }));
vi.mock("../admin/accounts", () => ({ listAccounts: m.listAccounts }));
vi.mock("./kick", () => ({ kickPush: m.kick }));
vi.mock("../sentry/capture", () => ({ captureServerError: m.capture }));

const { adminItemKey, adminBatchKey, parseAdminKey, nextWindow, enqueueAdminQuery, queueAdminAttention, readAdminAttention, nudgeAdminAttention, ADMIN_PUSH_GAP_MS } = await import("./admin-attention");

const text = (q: SQL) => new PgDialect().sqlToQuery(q);
const NOW = new Date("2026-12-21T15:00:00Z");
const OWNER = "user_owner123";
const ago = (ms: number) => new Date(NOW.getTime() - ms);

/** A query-builder stand-in: each `select` chain resolves to the next queued answer; `execute` answers the insert. */
function fakeQ(selects: unknown[][], inserted: unknown[] = [{ id: "r1" }]) {
  const queue = [...selects];
  const chain = (): unknown => {
    const answer = queue.shift() ?? [];
    const c: Record<string, unknown> = {};
    for (const k of ["from", "where", "orderBy", "limit", "leftJoin"]) c[k] = () => c;
    c.then = (ok: (v: unknown) => unknown, bad: (e: unknown) => unknown) => Promise.resolve(answer).then(ok, bad);
    return c;
  };
  return { select: vi.fn(chain), execute: vi.fn(async (_query: SQL) => ({ rows: inserted })) };
}

beforeEach(() => {
  vi.clearAllMocks();
  process.env.MODEL_OWNER_USER_ID = OWNER;
  m.disputes.mockResolvedValue({ count: 0, newest: null });
  m.listAccounts.mockResolvedValue({ accounts: [{ id: "user_dana12", name: "Dana K.", email: null, named: true }], clerk: "ok" });
});

describe("the window key", () => {
  it("round-trips the window in the batch key, and refuses anything else", () => {
    const key = adminBatchKey(ago(3_600_000), NOW);
    expect(parseAdminKey(key)).toEqual({ since: ago(3_600_000), until: NOW });
    for (const bad of ["", "window:", "window:1", "window:2:1", "window:a:b", "game:1:2", "window:1:2:3"]) expect(parseAdminKey(bad)).toBeNull();
  });

  it("keys the row by its start alone, so two windows from one start collide on the unique index", () => {
    expect(adminItemKey(ago(3_600_000))).toBe(`window:${ago(3_600_000).getTime()}`);
    expect(parseAdminKey(adminItemKey(ago(3_600_000)))).toBeNull();
  });
});

describe("nextWindow: at most one an hour", () => {
  it("reaches back a day with no earlier push", () => {
    expect(nextWindow(null, NOW)).toEqual({ due: true, since: ago(24 * 3_600_000) });
  });

  it("waits while the last push is under an hour old, and starts where its window ended", () => {
    const last = { batchKey: adminBatchKey(ago(5 * 3_600_000), ago(59 * 60_000)), createdAt: ago(59 * 60_000) };
    expect(nextWindow(last, NOW)).toEqual({ due: false, since: ago(59 * 60_000) });
    expect(nextWindow({ ...last, createdAt: ago(ADMIN_PUSH_GAP_MS) }, NOW).due).toBe(true);
  });
});

describe("the queue statement", () => {
  it("writes the owner's window only while the owner has a device, keyed by its start so a racing second window is refused", () => {
    const q = text(enqueueAdminQuery(OWNER, ago(3_600_000), NOW));
    expect(q.sql).toContain("where exists (select 1 from \"push_subscriptions\" aps where aps.user_id = $");
    expect(q.sql).toContain("on conflict (user_id, kind, item_key) do nothing");
    expect(q.params).toContain(OWNER);
    expect(q.params).toContain("admin_attention");
    expect(q.params).toContain(adminItemKey(ago(3_600_000)));
    expect(q.params).toContain(adminBatchKey(ago(3_600_000), NOW));
  });
});

describe("queueAdminAttention", () => {
  it("does nothing with no owner configured", async () => {
    delete process.env.MODEL_OWNER_USER_ID;
    const q = fakeQ([]);
    expect(await queueAdminAttention(NOW, q as never)).toBe(false);
    expect(q.select).not.toHaveBeenCalled();
  });

  it("does nothing inside the hour after the last push", async () => {
    const q = fakeQ([[{ batchKey: adminBatchKey(ago(2 * 3_600_000), ago(10 * 60_000)), createdAt: ago(10 * 60_000) }]]);
    expect(await queueAdminAttention(NOW, q as never)).toBe(false);
    expect(q.execute).not.toHaveBeenCalled();
  });

  it("does nothing when nothing arrived in the window", async () => {
    const q = fakeQ([[], [{ n: 0 }], []]);
    expect(await queueAdminAttention(NOW, q as never)).toBe(false);
    expect(q.execute).not.toHaveBeenCalled();
  });

  it("queues the window from the last push's end when a report or a dispute arrived", async () => {
    const lastEnd = ago(2 * 3_600_000);
    const q = fakeQ([[{ batchKey: adminBatchKey(ago(5 * 3_600_000), lastEnd), createdAt: lastEnd }], [{ n: 0 }], []]);
    m.disputes.mockResolvedValue({ count: 1, newest: { amountCents: 999, currency: "usd", userId: null } });
    expect(await queueAdminAttention(NOW, q as never)).toBe(true);
    expect(m.disputes).toHaveBeenCalledWith(lastEnd, NOW);
    expect(text(q.execute.mock.calls[0][0]).params).toEqual(expect.arrayContaining([adminItemKey(lastEnd), adminBatchKey(lastEnd, NOW)]));
  });
});

describe("readAdminAttention: counts and a masked name, never what was written", () => {
  // listAccounts hands out names already masked (accounts.ts maskName), so the push carries exactly that name.
  it("names the newest report by its masked name and group", async () => {
    const q = fakeQ([[{ n: 2 }], [{ userId: "user_dana12", group: "testers" }]]);
    const out = await readAdminAttention(ago(3_600_000), NOW, q as never);
    expect(out).toEqual({ problems: 2, disputes: 0, newest: { kind: "problem", name: "Dana K.", group: "testers" } });
    expect(JSON.stringify(out)).not.toContain("user_dana12");
  });

  it("puts a dispute first, with its amount", async () => {
    const q = fakeQ([[{ n: 1 }], [{ userId: null, group: null }]]);
    m.disputes.mockResolvedValue({ count: 1, newest: { amountCents: 999, currency: "usd", userId: "user_dana12" } });
    const out = await readAdminAttention(ago(3_600_000), NOW, q as never);
    expect(out?.newest).toMatchObject({ kind: "dispute", amount: "$9.99" });
  });

  it("is null when nothing in the window stands, and asks Clerk nothing for a signed-out report", async () => {
    expect(await readAdminAttention(ago(3_600_000), NOW, fakeQ([[{ n: 0 }], []]) as never)).toBeNull();
    const out = await readAdminAttention(ago(3_600_000), NOW, fakeQ([[{ n: 1 }], [{ userId: null, group: "testers" }]]) as never);
    expect(out?.newest).toEqual({ kind: "problem", name: null, group: null });
    expect(m.listAccounts).not.toHaveBeenCalled();
  });
});

describe("nudgeAdminAttention", () => {
  it("schedules after the response and never throws outside a request", () => {
    m.after.mockImplementationOnce(() => {
      throw new Error("outside a request");
    });
    expect(() => nudgeAdminAttention()).not.toThrow();
    nudgeAdminAttention();
    expect(m.after).toHaveBeenCalledTimes(2);
  });

  it("does nothing with no owner configured", () => {
    delete process.env.MODEL_OWNER_USER_ID;
    nudgeAdminAttention();
    expect(m.after).not.toHaveBeenCalled();
  });
});
