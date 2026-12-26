import { describe, expect, it, vi } from "vitest";

vi.mock("../../db", () => ({ db: {} }));

import { noteWaits, PLANS_SINCE } from "../how-deck-wins/flag";
import { noteMoved } from "../how-deck-wins/words";
import { lastWriteFailure, offeredWait, pressWrites, synopsisStatus } from "./read";

// \`nextAt\` follows the allowance rule: set whenever a credit is in use, whether or not any are left.
const left = { used: 1, limit: 5, reopensAt: null, nextAt: new Date() };
const spent = { used: 5, limit: 5, reopensAt: new Date(), nextAt: new Date() };

describe("synopsisStatus", () => {
  // Deck notices plan D10: a withheld overview spends nothing, whatever else would write.
  it("spends nothing on a deck holding a card that is not legal", () => {
    expect(synopsisStatus({ reading: { fresh: true, list: "B" }, synopsis: { fingerprint: "A" }, allowance: left, pending: false, illegal: true }))
      .toEqual({ stale: true, wouldSpend: false });
    expect(synopsisStatus({ reading: { fresh: true, list: "B" }, synopsis: null, allowance: left, pending: false, illegal: true }))
      .toEqual({ stale: false, wouldSpend: false });
  });

  it("reads a synopsis for the analyzed list as current, and spends nothing to press", () => {
    expect(synopsisStatus({ reading: { fresh: true, list: "A" }, synopsis: { fingerprint: "A" }, allowance: left, pending: false }))
      .toEqual({ stale: false, wouldSpend: false });
  });

  it("stales a synopsis written for another list, and a press over a fresh reading would write", () => {
    expect(synopsisStatus({ reading: { fresh: true, list: "B" }, synopsis: { fingerprint: "A" }, allowance: left, pending: false }))
      .toEqual({ stale: true, wouldSpend: true });
  });

  it("stales on an edit (a reading that is no longer fresh), and nothing writes over it", () => {
    // A revert to the written list still reads dirty: the banner shows, and the synopsis waits for
    // the Re-analyze that clears it, which then spends nothing (the list is unchanged).
    expect(synopsisStatus({ reading: { fresh: false, list: "A" }, synopsis: { fingerprint: "A" }, allowance: left, pending: false }))
      .toEqual({ stale: true, wouldSpend: false });
  });

  it("would write for a fresh reading with no synopsis, unless the allowance is spent", () => {
    expect(synopsisStatus({ reading: { fresh: true, list: "A" }, synopsis: null, allowance: left, pending: false }))
      .toEqual({ stale: false, wouldSpend: true });
    expect(synopsisStatus({ reading: { fresh: true, list: "A" }, synopsis: null, allowance: spent, pending: false }).wouldSpend).toBe(false);
  });

  it("would write over a spent allowance while a paid lot holds a credit (payments L2)", () => {
    expect(synopsisStatus({ reading: { fresh: true, list: "A" }, synopsis: null, allowance: { ...spent, pack: 2 }, pending: false }).wouldSpend).toBe(true);
  });

  it("would not write while a run is in flight, which a press would be refused behind", () => {
    expect(synopsisStatus({ reading: { fresh: true, list: "A" }, synopsis: null, allowance: left, pending: true }).wouldSpend).toBe(false);
  });

  it("never writes without a reading", () => {
    expect(synopsisStatus({ reading: null, synopsis: null, allowance: left, pending: false })).toEqual({ stale: false, wouldSpend: false });
  });
});

describe("synopsisStatus under the owner's share", () => {
  const reading = { fresh: true, list: "list-b" };
  it("would not spend once the owner's share is used", () => {
    const allowance = { ...left, ownerShare: true };
    expect(synopsisStatus({ reading, synopsis: null, allowance, pending: false }).wouldSpend).toBe(false);
  });

  it("would not spend while model calls are paused", () => {
    const allowance = { ...left, paused: true };
    expect(synopsisStatus({ reading, synopsis: null, allowance, pending: false }).wouldSpend).toBe(false);
  });
});

describe("pressWrites", () => {
  it("writes when the live list has no overview", () => {
    expect(pressWrites("list-b", null)).toBe(true);
    expect(pressWrites("list-b", { fingerprint: "list-a" })).toBe(true);
  });
  // 7d, reached by a revert: the list is back to the one its overview describes, so the press
  // returns that overview and spends nothing, whatever the banner says about the reading.
  it("does not write when the live list already has its overview", () => {
    expect(pressWrites("list-a", { fingerprint: "list-a" })).toBe(false);
  });
  it("does not write for a deck it cannot read", () => {
    expect(pressWrites(null, null)).toBe(false);
  });
});

describe("lastWriteFailure (H33)", () => {
  const at = (ms: number) => new Date(Date.UTC(2026, 9, 2, 12, 0, 0, ms));
  const run = (outcome: string | null, status = "done") => ({ status, outcome, createdAt: at(10), fingerprint: "A" });

  it("reads a rejected write as a failure, and as a rejection", () => {
    expect(lastWriteFailure(run("upstream_rejected"), "A", null)).toEqual({ lastFailed: true, lastRejected: true });
  });

  it("reads a busy write as a failure the player may try again", () => {
    expect(lastWriteFailure(run("upstream_busy"), "A", null)).toEqual({ lastFailed: true, lastRejected: false });
  });

  it("reads a rejection over an older overview as this list's failure", () => {
    expect(lastWriteFailure(run("upstream_rejected"), "A", { createdAt: at(0) })).toEqual({ lastFailed: true, lastRejected: true });
  });

  it("does not report a rejection written for another list, or older than the overview shown", () => {
    expect(lastWriteFailure(run("upstream_rejected"), "B", null)).toEqual({ lastFailed: false, lastRejected: false });
    expect(lastWriteFailure(run("upstream_rejected"), "A", { createdAt: at(20) })).toEqual({ lastFailed: false, lastRejected: false });
  });

  it("reports nothing for a run still pending or one that survived", () => {
    expect(lastWriteFailure(run(null, "pending"), "A", null)).toEqual({ lastFailed: false, lastRejected: false });
    expect(lastWriteFailure(run("survived"), "A", null)).toEqual({ lastFailed: false, lastRejected: false });
  });
});

describe("a note saved since the overview was written", () => {
  const status = { reading: { fresh: true, list: "A" }, synopsis: { fingerprint: "A" }, allowance: left, pending: false };

  it("is not stale, and a press writes", () => {
    expect(synopsisStatus({ ...status, noteMoved: true })).toEqual({ stale: false, wouldSpend: true });
    expect(pressWrites("A", { fingerprint: "A" }, true)).toBe(true);
    expect(pressWrites("A", { fingerprint: "A" }, false)).toBe(false);
    expect(pressWrites(null, { fingerprint: "A" }, true)).toBe(false);
  });

  it("moves only when the words do: none, a cleared one and spaces are one note", () => {
    expect([noteMoved(null, ""), noteMoved(undefined, null), noteMoved("Go wide.", " Go wide. ")]).toEqual([false, false, false]);
    expect([noteMoved(null, "Go wide."), noteMoved("Go wide.", ""), noteMoved("Go wide.", "Go tall.")]).toEqual([true, true, true]);
  });

  it("is offered for the list's own overview alone, with the switch on", () => {
    const on = { HOW_DECK_WINS_ENABLED: "true" } as unknown as NodeJS.ProcessEnv;
    const overview = { fingerprint: "A", winNote: "Go wide.", createdAt: PLANS_SINCE, content: {} };
    expect(noteWaits(on, overview, "A", "Go tall.")).toBe("said");
    expect(noteWaits(on, overview, "A", " ")).toBe("cleared");
    expect(noteWaits(on, overview, "A", "Go wide.")).toBeNull();
    expect(noteWaits(on, overview, "B", "Go tall.")).toBeNull();
    expect(noteWaits(on, null, null, "Go tall.")).toBeNull();
    expect(noteWaits({} as NodeJS.ProcessEnv, overview, "A", "Go tall.")).toBeNull();
  });

  it("offers a plan over an overview from before there were plans, and never over a failed one or a precon's", () => {
    const on = { HOW_DECK_WINS_ENABLED: "true" } as unknown as NodeJS.ProcessEnv;
    const old = { fingerprint: "A", winNote: null, createdAt: new Date(PLANS_SINCE.getTime() - 1), content: {} };
    expect(noteWaits(on, old, "A", null)).toBe("unplanned");
    expect(noteWaits(on, old, "A", "Go tall.")).toBe("said");
    expect(noteWaits(on, old, "B", null)).toBeNull();
    expect(noteWaits(on, { ...old, content: { wins: { text: "", parts: [] } } }, "A", null)).toBeNull();
    expect(noteWaits(on, { ...old, createdAt: PLANS_SINCE }, "A", null)).toBeNull();
    expect(noteWaits(on, { ...old, fromPrecon: true }, "A", null)).toBeNull();
    expect(noteWaits({} as NodeJS.ProcessEnv, old, "A", null)).toBeNull();
  });

  it("never offers the plan alone beside a rewrite that brings one, and still offers for a note", () => {
    const notice = { attemptsLeft: 1 } as Parameters<typeof offeredWait>[1]["methodNotice"];
    expect(offeredWait("unplanned", { methodNotice: null, dataMoved: false })).toBe("unplanned");
    expect(offeredWait("unplanned", { methodNotice: notice, dataMoved: false })).toBeNull();
    expect(offeredWait("unplanned", { methodNotice: null, dataMoved: true })).toBeNull();
    expect(offeredWait("said", { methodNotice: notice, dataMoved: true })).toBe("said");
  });
});
