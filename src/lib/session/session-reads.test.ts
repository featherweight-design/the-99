import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { dropReads, keepRead, keptRead, noteReader, readAgain } from "./session-reads";

beforeEach(() => noteReader("reader-a"));
afterEach(() => noteReader(null));

describe("session reads", () => {
  it("keeps the last answer, and a later one replaces it", async () => {
    await readAgain("trade:1", async () => "first");
    expect(keptRead("trade:1")).toBe("first");
    await readAgain("trade:1", async () => "second");
    expect(keptRead("trade:1")).toBe("second");
  });

  it("shares a read already out", async () => {
    let land: (v: string) => void = () => {};
    const read = vi.fn(() => new Promise<string>((r) => { land = r; }));
    const both = Promise.all([readAgain("k", read), readAgain("k", read)]);
    land("one");
    expect(await both).toEqual(["one", "one"]);
    expect(read).toHaveBeenCalledTimes(1);
  });

  it("a null answer drops what was kept; a failure keeps it and lets the next read go out", async () => {
    keepRead("k", "old");
    await expect(readAgain("k", async () => { throw new Error("down"); })).rejects.toThrow("down");
    expect(keptRead("k")).toBe("old");
    expect(await readAgain("k", async () => null)).toBeNull();
    expect(keptRead("k")).toBeUndefined();
  });

  it("another reader sees none of it, and an answer that lands after the change is not kept", async () => {
    keepRead("k", "a's");
    let land: (v: string) => void = () => {};
    const out = readAgain("late", () => new Promise<string>((r) => { land = r; }));
    noteReader("reader-b");
    expect(keptRead("k")).toBeUndefined();
    land("a's");
    expect(await out).toBe("a's");
    expect(keptRead("late")).toBeUndefined();
  });

  it("keeps and shares nothing with no reader", async () => {
    noteReader(null);
    keepRead("k", "v");
    expect(keptRead("k")).toBeUndefined();
    void readAgain("k", () => new Promise<string>(() => {}));
    expect(await readAgain("k", async () => "its own")).toBe("its own");
  });

  it("a write drops the reads it moved, the one still on its way included", async () => {
    keepRead("trade:1", 1);
    keepRead("seats:1", 1);
    let land: (v: number) => void = () => {};
    const out = readAgain("trade:2", () => new Promise<number>((r) => { land = r; }));
    dropReads("trade:");
    land(2);
    await out;
    expect(keptRead("trade:1")).toBeUndefined();
    expect(keptRead("trade:2")).toBeUndefined();
    expect(keptRead("seats:1")).toBe(1);
  });

  it("holds a bounded number, the oldest going first", () => {
    for (let i = 0; i <= 60; i++) keepRead(`k${i}`, i);
    expect(keptRead("k0")).toBeUndefined();
    expect(keptRead("k60")).toBe(60);
  });
});
