import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PgDialect } from "drizzle-orm/pg-core";
import { getTableColumns, type SQL } from "drizzle-orm";
import { refusedModelCalls } from "../../db/schema";

const execute = vi.hoisted(() => vi.fn());
vi.mock("../../db", () => ({ db: { execute } }));

const { recordRefusedCall, REFUSED_LOG_TIMEOUT_MS, REFUSED_LOG_WINDOW_MS } = await import("./refused-log");

const call = { userId: "user_a", feature: "tuning", source: "pack", cause: "paid-limit", limit: 20, now: new Date("2026-12-07T12:00:00Z") } as const;

beforeEach(() => { execute.mockReset(); vi.spyOn(console, "error").mockImplementation(() => {}); });
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

describe("recordRefusedCall", () => {
  it("writes one insert guarded by the five-minute window for the player and feature, qualified", async () => {
    execute.mockResolvedValue({ rows: [] });
    await recordRefusedCall(call);
    expect(execute).toHaveBeenCalledTimes(1);
    const q = new PgDialect().sqlToQuery(execute.mock.calls[0][0] as SQL);
    expect(q.sql).toContain('insert into "refused_model_calls"');
    expect(q.sql).toContain("where not exists");
    expect(q.sql).toContain('r.user_id = $');
    expect(q.params).toEqual(expect.arrayContaining(["user_a", "tuning", "pack", "paid-limit", 20, new Date(call.now.getTime() - REFUSED_LOG_WINDOW_MS)]));
    // Nothing about the run's content or the player's name goes in.
    expect(q.sql).not.toMatch(/prompt|name|email/i);
  });

  it("names the table's own columns, which a raw insert would not follow through a rename", async () => {
    execute.mockResolvedValue({ rows: [] });
    await recordRefusedCall(call);
    const q = new PgDialect().sqlToQuery(execute.mock.calls[0][0] as SQL);
    const named = Object.values(getTableColumns(refusedModelCalls)).map((c) => c.name).filter((n) => n !== "id");
    expect(q.sql).toContain(`(${named.join(", ")})`);
  });

  it("runs the query once, though drizzle's execute runs a lazy thenable once per then", async () => {
    let runs = 0;
    execute.mockReturnValue({ then: (ok: (v: unknown) => void) => { runs++; ok({ rows: [] }); } });
    await recordRefusedCall(call);
    expect(runs).toBe(1);
  });

  it("fails open when the write rejects", async () => {
    execute.mockRejectedValue(new Error("connection lost"));
    await expect(recordRefusedCall(call)).resolves.toBeUndefined();
  });

  it("fails open when the database cannot even be asked", async () => {
    execute.mockImplementation(() => { throw new Error("pool is gone"); });
    await expect(recordRefusedCall(call)).resolves.toBeUndefined();
  });

  it("gives up on a write that never answers, so a held pool cannot hold the refusal", async () => {
    vi.useFakeTimers();
    execute.mockReturnValue(new Promise(() => {}));
    const done = recordRefusedCall(call);
    await vi.advanceTimersByTimeAsync(REFUSED_LOG_TIMEOUT_MS + 1);
    await expect(done).resolves.toBeUndefined();
  });
});
