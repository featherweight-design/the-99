// A wordless run is kept for History with no model call: one row per ask, null call id, never reserved.
import { beforeEach, describe, expect, it, vi } from "vitest";

const seen = vi.hoisted(() => ({ inserts: [] as Record<string, unknown>[], moved: [] as { id: string }[], deletes: 0, executes: 0 }));
vi.mock("../../db", () => {
  const select = () => {
    const c: Record<string, unknown> = { from: () => c, where: () => c, orderBy: () => c, limit: () => c };
    return c;
  };
  const tx = {
    execute: async () => { seen.executes += 1; return { rows: [] }; },
    select,
    update: () => ({ set: () => ({ where: () => ({ returning: async () => seen.moved }) }) }),
    insert: () => ({ values: (v: Record<string, unknown>) => { seen.inserts.push(v); return Promise.resolve(); } }),
    delete: () => ({ where: () => { seen.deletes += 1; return Promise.resolve(); } }),
  };
  return { db: { transaction: async (cb: (t: typeof tx) => unknown) => cb(tx) } };
});

const { recordFreeRun, FREE_RUN_MODEL } = await import("./run-store");

describe("recordFreeRun", () => {
  beforeEach(() => { seen.inserts.length = 0; seen.moved = []; seen.deletes = 0; seen.executes = 0; });

  it("inserts a settled ok row with no model call for a new ask", async () => {
    await recordFreeRun("u", "c=b&v=results");
    expect(seen.inserts).toHaveLength(1);
    expect(seen.inserts[0]).toMatchObject({ userId: "u", ask: "c=b&v=results", status: "ok", modelCallId: null, model: FREE_RUN_MODEL, wordsHash: FREE_RUN_MODEL });
    expect(seen.inserts[0]).not.toHaveProperty("result");
  });

  it("moves the same ask's run to the top instead of adding a twin", async () => {
    seen.moved = [{ id: "old" }];
    await recordFreeRun("u", "c=b&v=results");
    expect(seen.inserts).toHaveLength(0);
  });

  it("takes the player's ask lock and trims the oldest free runs", async () => {
    await recordFreeRun("u", "c=b&v=results");
    expect(seen.executes).toBe(1);
    expect(seen.deletes).toBe(1);
  });
});
