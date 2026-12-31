import { afterEach, describe, expect, it, vi } from "vitest";
import type { AddLineState } from "./add-lines";
import { clearUnsavedCards, holdUnsavedCards, parseUnsavedCards, readUnsavedCards, unsavedCardsKey, writeUnsavedCards } from "./unsaved-cards";

const printing = { scryfallId: "s1", setCode: "c21", setName: "Commander 2021", collectorNumber: "263", releasedAt: null, imageUri: null, flavorName: null, finishes: ["nonfoil" as const], owned: {} };
const line = (over: Partial<AddLineState> = {}): AddLineState => ({
  id: "l1", oracleId: "o1", name: "Sol Ring", imageUri: null, choices: [printing], printing, finish: "nonfoil", quantity: 2, ...over,
});
const cards = (lines = [line()]) => ({ lines, scanned: true, attempt: { id: "a1", payload: "[]" } });

afterEach(() => vi.restoreAllMocks());

describe("unsaved cards", () => {
  it("keeps a list per reader and clears it", () => {
    expect(writeUnsavedCards("u1", cards())).toBe(true);
    expect(readUnsavedCards("u1")).toEqual(cards());
    expect(readUnsavedCards("u2")).toBeNull();
    clearUnsavedCards("u1");
    expect(readUnsavedCards("u1")).toBeNull();
  });

  it("keeps only each card's chosen printing when a long list still does not fit", () => {
    const p = (n: string) => ({ scryfallId: n, setCode: "c21", setName: "x".repeat(1000), collectorNumber: n, releasedAt: null, imageUri: null, flavorName: null, finishes: ["nonfoil" as const], owned: {} });
    const real = Storage.prototype.setItem;
    const small = vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (this: Storage, k: string, v: string) {
      if (v.length > 3000) throw new Error("full");
      real.call(this, k, v);
    });
    expect(writeUnsavedCards("u1", { lines: [line({ choices: [p("1"), p("2"), p("3")], printing: p("2") })], scanned: false, attempt: null })).toBe(true);
    expect(readUnsavedCards("u1")!.lines[0].choices.map((c) => c.scryfallId)).toEqual(["2"]);
    small.mockRestore();
  });

  it("drops the photos, never a card, when the list is too large", () => {
    const big = line({ scan: { photo: "x".repeat(1_600_000), guesses: [] } });
    expect(writeUnsavedCards("u1", cards([big, line({ id: "l2" })]))).toBe(true);
    const kept = readUnsavedCards("u1")!;
    expect(kept.lines).toHaveLength(2);
    expect(kept.lines[0].scan).toEqual({ photo: null, guesses: [] });
  });

  it("says when nothing was kept, and leaves no older list behind", () => {
    writeUnsavedCards("u1", cards());
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("full");
    });
    expect(writeUnsavedCards("u1", cards([line({ quantity: 3 })]))).toBe(false);
    expect(readUnsavedCards("u1")).toBeNull();
  });

  it("reads a list it cannot trust as none, never as half", () => {
    const stored = (lines: unknown[], v = 1) => JSON.stringify({ v, lines, scanned: false, attempt: null });
    expect(parseUnsavedCards("{nope")).toBeNull();
    expect(parseUnsavedCards(stored([]))).toBeNull();
    expect(parseUnsavedCards(stored([line()], 0))).toBeNull();
    expect(parseUnsavedCards(stored([line(), { ...line(), quantity: 0 }]))).toBeNull();
    expect(parseUnsavedCards(stored([line()]))?.lines).toEqual([line()]);
  });

  it("gives the list to one sheet: a second waits for the lock and gives up", async () => {
    const waiting: (() => void)[] = [];
    let taken = false;
    const request = vi.fn((_n: string, o: { signal: AbortSignal }, run: () => Promise<void>) => new Promise<void>((resolve, reject) => {
      const go = () => {
        taken = true;
        void run().then(() => {
          taken = false;
          waiting.shift()?.();
          resolve();
        });
      };
      if (!taken) return go();
      const at = waiting.push(go) - 1;
      o.signal.addEventListener("abort", () => {
        waiting.splice(at, 1);
        reject(new DOMException("aborted", "AbortError"));
      });
    }));
    vi.stubGlobal("navigator", { locks: { request } });
    vi.useFakeTimers();
    try {
      const first = vi.fn();
      const second = vi.fn();
      const third = vi.fn();
      const release = holdUnsavedCards("u1", first);
      holdUnsavedCards("u1", second);
      expect(first).toHaveBeenCalledTimes(1);
      await vi.advanceTimersByTimeAsync(600);
      expect(second).not.toHaveBeenCalled();
      // The first one closes as another opens in the same tab: the list passes on.
      holdUnsavedCards("u1", third);
      release();
      await vi.advanceTimersByTimeAsync(10);
      expect(third).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
      vi.unstubAllGlobals();
    }
  });

  it("uses a key of its own", () => expect(unsavedCardsKey("u1")).toBe("collection:unsaved-cards:u1"));
});
