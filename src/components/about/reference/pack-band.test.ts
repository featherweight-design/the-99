import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const css = readFileSync(join(process.cwd(), "src/app/globals.css"), "utf8");

describe("the tester note's pack band", () => {
  it("stills to the settled frame under reduced motion", () => {
    expect(css).toMatch(/@media \(prefers-reduced-motion:reduce\)\{\.tb\{--t:5\.2s\}\.tb \.a\.a\{animation-play-state:paused\}\}/);
  });
});
