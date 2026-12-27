import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// Hugh, 2026-12-26: the app never says how long something will take, since a slower run then reads as a broken promise.
// How long a code lasts, how long to wait before trying again and how old a figure is are facts, not promises.
const PROMISE = /\b(usually|typically|takes?|lands?|clears?|back|joins)\b[^.!?"`]{0,24}\b(seconds?|minutes?|(?<!the )moment)\b|\b(under|about) (a|\d+|\w+) (seconds?|minutes?)\b|\b\d+-second\b/i;
const DIR = join(process.cwd(), "src/lib/copy");
/** The admin's own pages. */
const OURS = /^(admin|copy-editor|scan-lab)/;

const promises = readdirSync(DIR, { recursive: true, encoding: "utf8" })
  .filter((f) => f.endsWith(".ts") && !f.endsWith(".test.ts") && !OURS.test(f))
  .flatMap((f) => readFileSync(join(DIR, f), "utf8").split("\n").map((line, i) => ({ at: `${f}:${i + 1}`, line })))
  .filter(({ line }) => !/^\s*(\/\/|\/?\*)/.test(line) && PROMISE.test(line.replace(/\/\/ .*$/, "")));

describe("the app's words", () => {
  it("catches the shapes a time promise takes", () => {
    for (const s of ["usually under 20 seconds", "Takes about a minute", "the 10-second version", "It takes a moment"]) expect(PROMISE.test(s)).toBe(true);
    expect(PROMISE.test("It works for 10 minutes.")).toBe(false);
  });

  it("promise no time", () => {
    expect(promises.map((p) => `${p.at} ${p.line.trim()}`)).toEqual([]);
  });
});
