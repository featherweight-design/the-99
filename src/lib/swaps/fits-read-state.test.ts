import { describe, expect, it } from "vitest";

import { fitsCutView, fitsReadView, readRefunds, staleness, type FitsReadRow } from "./fits-read-state";

const at = (min: number) => new Date(Date.UTC(2026, 9, 12, 6, min));
const row = (over: Partial<FitsReadRow>): FitsReadRow => ({
  id: "r", status: "done", outcome: "picks", errorClass: null, refunded: false, createdAt: at(0), finishedAt: at(1),
  candidateHashes: { a: "p.1", b: "p.2" }, picks: [], promptVersion: 3, ...over,
});

describe("staleness", () => {
  it("names the decks whose inputs moved, and why: a new Overview alone, or anything else (G5)", () => {
    const was = { a: "p.1", b: "p.2" };
    expect(staleness(was, { a: "p.1", b: "p.9" })).toEqual({ changed: [{ deckId: "b", reason: "deck" }], setChanged: false, resolved: [] });
    expect(staleness(was, { a: "p.1", b: "q.2" })).toEqual({ changed: [{ deckId: "b", reason: "overview" }], setChanged: false, resolved: [] });
    expect(staleness(was, { a: "p.1", b: "q.9" }).changed).toEqual([{ deckId: "b", reason: "deck" }]);
  });
  it("calls a deck that now holds the card resolved, neither a set change nor a stale row (F2)", () => {
    const was = { a: "p.1", b: "p.2" };
    // b took the card (a Swap in, an Add only, or the free list's Add): it left the candidates and its hash moved.
    expect(staleness(was, { a: "p.1" }, new Set(["b"]))).toEqual({ changed: [], setChanged: false, resolved: ["b"] });
    expect(staleness(was, { a: "p.1", b: "p.9" }, new Set(["b"]))).toEqual({ changed: [], setChanged: false, resolved: ["b"] });
  });

  it("calls a deck joining or leaving the candidates a set change, and tags no row for it", () => {
    expect(staleness({ a: "1", b: "2" }, { a: "1", b: "2", c: "3" })).toEqual({ changed: [], setChanged: true, resolved: [] });
    expect(staleness({ a: "1", b: "2" }, { a: "1" })).toEqual({ changed: [], setChanged: true, resolved: [] });
  });
});

describe("readRefunds (lock 4)", () => {
  it("refunds a failure and a no fit", () => {
    expect(readRefunds("failed", 0, 3)).toBe(true);
    expect(readRefunds("noFit", 0, 0)).toBe(true);
  });
  it("refunds a thin read, under a third held up", () => {
    expect(readRefunds("picks", 1, 4)).toBe(true);
  });
  it("spends one or two true fits: the refund floor's three does not apply", () => {
    expect(readRefunds("picks", 1, 1)).toBe(false);
    expect(readRefunds("picks", 1, 3)).toBe(false);
  });
});

describe("fitsReadView", () => {
  it("is empty with no rows", () => {
    expect(fitsReadView([], { a: "1" })).toEqual({ pending: null, stored: null, failed: null });
  });

  it("shows a stored read as current only while every hash and the set still match (lock 6)", () => {
    const current = fitsReadView([row({})], { a: "p.1", b: "p.2" }).stored!;
    expect([current.current, current.changed, current.setChanged, current.candidates]).toEqual([true, [], false, 2]);
    const moved = fitsReadView([row({})], { a: "p.1", b: "p.3" }).stored!;
    expect([moved.current, moved.changed]).toEqual([false, [{ deckId: "b", reason: "deck" }]]);
  });

  it("keeps a no fit like any read (handoff R2 3)", () => {
    expect(fitsReadView([row({ outcome: "noFit", refunded: true })], { a: "p.1", b: "p.2" }).stored).toMatchObject({ outcome: "noFit", refunded: true, current: true });
  });

  it("reports a run in flight beside the stored read (lock 5)", () => {
    const v = fitsReadView([row({ id: "p", status: "pending", outcome: null, createdAt: at(5), finishedAt: null }), row({})], { a: "p.1", b: "p.2" });
    expect(v.pending).toEqual({ readId: "p", startedAt: at(5).toISOString(), candidates: 2 });
    expect(v.stored?.readId).toBe("r");
  });

  it("a pending row that recorded no candidates reads null, never a count of zero", () => {
    const v = fitsReadView([row({ id: "p", status: "pending", outcome: null, createdAt: at(5), finishedAt: null, candidateHashes: {} })], { a: "p.1" });
    expect(v.pending?.candidates).toBeNull();
  });

  it("reports a failure only when it is newer than the stored read, and never as the result", () => {
    const failedLater = row({ id: "f", status: "failed", outcome: null, errorClass: "timeout", createdAt: at(9), finishedAt: at(10) });
    const failedEarlier = row({ id: "f", status: "failed", outcome: null, errorClass: "timeout", createdAt: at(-9), finishedAt: at(-8) });
    expect(fitsReadView([failedLater, row({})], {}).failed).toEqual({ at: at(10).toISOString(), errorClass: "timeout" });
    expect(fitsReadView([row({}), failedEarlier], {}).failed).toBeNull();
    expect(fitsReadView([failedLater], {}).stored).toBeNull();
  });
});

// Hugh, 2026-10-13: a prompt-version change must not stale a read whose deck has not moved. Rows written before the
// version left the hash carry it inside; `legacyCurrent` rebuilds that form from the row's own version.
describe("fitsReadView, a row written with the prompt version inside its hash", () => {
  const legacyRow = row({ candidateHashes: { a: "p.L1" }, promptVersion: 3 });
  const view = (current: Record<string, string>, legacy: Record<string, string>) =>
    fitsReadView([legacyRow], current, new Set(), (v) => (v === 3 ? legacy : {})).stored!;

  it("is current when the deck has not moved, though today's hash has a different shape", () => {
    expect(view({ a: "p.N1" }, { a: "p.L1" })).toMatchObject({ current: true, changed: [], setChanged: false });
  });
  it("still reads a new Overview as one, and a real deck change as a deck change", () => {
    expect(view({ a: "q.N1" }, { a: "q.L1" })).toMatchObject({ current: false, changed: [{ deckId: "a", reason: "overview" }] });
    expect(view({ a: "p.N9" }, { a: "p.L9" })).toMatchObject({ current: false, changed: [{ deckId: "a", reason: "deck" }] });
  });
  it("judges a row of the new form on today's hash alone", () => {
    const fresh = row({ candidateHashes: { a: "p.N1" }, promptVersion: 4 });
    expect(fitsReadView([fresh], { a: "p.N1" }, new Set(), () => ({ a: "p.L1" })).stored).toMatchObject({ current: true });
    expect(fitsReadView([fresh], { a: "p.N2" }, new Set(), () => ({ a: "p.L1" })).stored).toMatchObject({ current: false });
  });
  it("without the legacy form it is judged as before", () => {
    expect(fitsReadView([legacyRow], { a: "p.N1" }).stored).toMatchObject({ current: false });
  });
});

describe("the included cut", () => {
  const cut = { deckId: "a", status: "pending" as const, callId: "c", startedAt: at(0).toISOString(), tries: 0 };

  it("is none until asked for, then finding, then found or failed", () => {
    expect(fitsCutView(null, at(0))).toBeNull();
    expect(fitsCutView(cut, at(1))).toEqual({ deckId: "a", state: "finding", step: "reading", waitedMs: at(1).getTime() - at(0).getTime() });
    expect(fitsCutView({ ...cut, step: "checking" }, at(1))).toMatchObject({ state: "finding", step: "checking" });
    expect(fitsCutView({ ...cut, status: "done", oracleId: "o", reason: "Slow." }, at(1))).toEqual({ deckId: "a", state: "found", oracleId: "o", reason: "Slow." });
    expect(fitsCutView({ ...cut, status: "failed" }, at(1))).toEqual({ deckId: "a", state: "failed" });
  });

  it("left pending by a process that is gone, reads as failed, so it can be asked again", () => {
    expect(fitsCutView(cut, at(60))).toEqual({ deckId: "a", state: "failed" });
  });

  it("rides the stored read, and a cut an older read named on a pick is left out", () => {
    const pick = { deckId: "a", parts: [], cut: "old", cites: [], planSource: "v2" as const };
    const stored = fitsReadView([row({ picks: [pick], includedCut: cut })], { a: "p.1", b: "p.2" }, new Set(), undefined, at(1)).stored!;
    expect(stored.cut).toMatchObject({ deckId: "a", state: "finding", step: "reading" });
    expect(stored.picks[0].cut).toBeNull();
  });
});
