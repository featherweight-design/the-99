import type { SQL } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { IncludedCut } from "./fits-read-state";

// One cut to a read, against a recording transaction: who may ask, what a second press gets, and what each outcome costs (0 credits).
const rec = vi.hoisted(() => ({
  row: null as Record<string, unknown> | null, newest: "read", updates: [] as unknown[], wheres: [] as unknown[], written: [{ id: "read" }] as { id: string }[],
  reserved: [] as unknown[][], settled: [] as unknown[][], late: [] as unknown[][], refuse: null as string | null,
}));
vi.mock("../../db", () => {
  const tx = {
    select: () => ({ from: () => ({ where: () => ({
      for: async () => (rec.row ? [rec.row] : []),
      orderBy: () => ({ limit: async () => [{ id: rec.newest }] }),
    }) }) }),
    update: () => ({ set: (v: unknown) => ({ where: (w: unknown) => { rec.updates.push(v); rec.wheres.push(w); return { returning: async () => rec.written, then: (r: (v: unknown) => void) => r(undefined) }; } }) }),
  };
  return { db: { update: tx.update, transaction: async (fn: (t: typeof tx) => unknown) => fn(tx) } };
});
vi.mock("../model/allowance", () => ({
  AllowanceSpentError: class extends Error {},
  reserveModelCall: async (...a: unknown[]) => { rec.reserved.push(a.slice(1)); return rec.refuse ? { refused: rec.refuse } : { id: "call" }; },
  settleModelCall: async (...a: unknown[]) => { rec.settled.push(a.slice(1)); },
}));
vi.mock("../tuning/run-store", () => ({ RunSupersededError: class extends Error {}, recordLate: async (...a: unknown[]) => { rec.late.push(a.slice(1)); } }));

const { claimFitsCut, markCutStep, settleFitsCut } = await import("./fits-cut-store");

const NOW = new Date("2026-12-28T20:00:00Z");
const ago = (min: number) => new Date(NOW.getTime() - min * 60_000).toISOString();
const cut = (over: Partial<IncludedCut>): IncludedCut => ({ deckId: "d", status: "failed", callId: "old", startedAt: ago(1), tries: 1, ...over });
const claim = () => claimFitsCut("u", "read", "d", "m", NOW);

beforeEach(() => {
  Object.assign(rec, { row: { oracleId: "o", status: "done", picks: [{ deckId: "d" }], cut: null }, newest: "read", updates: [], wheres: [], written: [{ id: "read" }], reserved: [], settled: [], late: [], refuse: null });
});

describe("markCutStep", () => {
  it("writes the step alone, onto the try that is still pending", async () => {
    await markCutStep({ readId: "read", callId: "call" }, "weighing");
    const [{ includedCut }] = rec.updates as { includedCut: SQL }[];
    const { sql, params } = new PgDialect().sqlToQuery(includedCut);
    expect(sql).toContain("||");
    expect(params).toEqual([JSON.stringify({ step: "weighing" })]);
    const where = new PgDialect().sqlToQuery(rec.wheres[0] as SQL);
    expect(where.params).toEqual(["read", "call"]);
    expect(where.sql).toContain("'status' = 'pending'");
    expect(rec.settled).toHaveLength(0);
  });
});

describe("claimFitsCut", () => {
  it("claims the read's cut for the picked deck, on a ledger row of 0 credits", async () => {
    expect(await claim()).toEqual({ kind: "started", readId: "read", callId: "call" });
    expect(rec.reserved).toEqual([["u", "fits_read", "m", NOW, "player", 0]]);
    expect(rec.updates).toEqual([{ includedCut: { deckId: "d", status: "pending", callId: "call", startedAt: NOW.toISOString(), tries: 0 } }]);
  });

  it("refuses a read that is not the reader's or not done, a deck it does not list, and a read a newer one replaced", async () => {
    rec.row = null;
    expect(await claim()).toEqual({ kind: "refused" });
    rec.row = { oracleId: "o", status: "done", picks: [{ deckId: "x" }], cut: null };
    expect(await claim()).toEqual({ kind: "refused" });
    rec.row = { oracleId: "o", status: "done", picks: [{ deckId: "d" }], cut: null };
    rec.newest = "newer";
    expect(await claim()).toEqual({ kind: "refused" });
    expect(rec.reserved).toHaveLength(0);
  });

  it("asks the model nothing for a cut already found or being found, from any deck", async () => {
    for (const status of ["done", "pending"] as const) {
      const was = cut({ deckId: "x", status, tries: 0 });
      rec.row!.cut = was;
      expect(await claim()).toEqual({ kind: "as_is", cut: was });
    }
    expect(rec.reserved).toHaveLength(0);
  });

  it("lets a failed one be asked again, three times, then rests it an hour", async () => {
    rec.row!.cut = cut({ tries: 2 });
    expect(await claim()).toMatchObject({ kind: "started" });
    rec.row!.cut = cut({ tries: 3 });
    expect(await claim()).toMatchObject({ kind: "as_is", cut: { status: "failed" } });
    rec.row!.cut = cut({ tries: 3, startedAt: ago(61) });
    expect(await claim()).toMatchObject({ kind: "started" });
  });

  it("takes over a try whose process is gone, giving its ledger row back", async () => {
    rec.row!.cut = cut({ status: "pending", tries: 0, startedAt: ago(30) });
    expect(await claim()).toMatchObject({ kind: "started" });
    expect(rec.settled).toEqual([["old", "refunded", undefined, NOW, "reaped"]]);
  });

  it("is closed while the model calls are off, leaving the cut unused", async () => {
    rec.refuse = "paused";
    expect(await claim()).toEqual({ kind: "closed" });
    expect(rec.updates).toHaveLength(0);
  });
});

describe("settleFitsCut", () => {
  const handle = { readId: "read", callId: "call" };
  const billed = [{ model: "m", usage: { inputTokens: 1, outputTokens: 1, cacheReadTokens: 0, cacheWriteTokens: 0 } }];

  it("spends the ledger row for a found cut and refunds it for a failure, each with what it used", async () => {
    expect(await settleFitsCut(handle, { oracleId: "o", reason: "r" }, billed, NOW)).toBe(true);
    expect(await settleFitsCut(handle, null, billed, NOW)).toBe(true);
    expect(rec.settled).toEqual([["call", "spent", billed, NOW], ["call", "refunded", billed, NOW, null]]);
  });

  it("records only the usage when another try took over", async () => {
    rec.written = [];
    expect(await settleFitsCut(handle, null, billed, NOW)).toBe(false);
    expect(rec.settled).toHaveLength(0);
    expect(rec.late).toEqual([["call", billed]]);
  });
});
