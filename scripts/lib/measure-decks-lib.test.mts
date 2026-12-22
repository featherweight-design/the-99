import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { median, table } from "./measure-decks-lib.mjs";

describe("measure-decks", () => {
  it("takes the middle value, or the mean of the middle two", () => {
    expect(median([900, 100, 500])).toBe(500);
    expect(median([100, 200, 400, 900])).toBe(300);
    expect(median([])).toBeNull();
  });

  it("keeps a deck's first load apart from the later ones", () => {
    const load = (list: number, full: number) => ({ list, full });
    expect(table([[load(3000, 7000), load(500, 1100), load(700, 1300)], []]).split("\n").slice(2)).toEqual([
      "| 1 | 3000 | 7000 | 600 | 1200 |",
      "| 2 | - | - | - | - |",
    ]);
  });
});

/** `src/lib/measure/github-token.ts` accepts this file, dispatched on main, by name: a rename or a new trigger must change both. */
describe("measure-decks.yml", () => {
  const workflow = readFileSync(join(process.cwd(), ".github/workflows/measure-decks.yml"), "utf8");
  it("runs on dispatch alone, from main, holding no secret", () => {
    expect(workflow.slice(workflow.indexOf("\non:"), workflow.indexOf("\npermissions:")).match(/^ {2}\w+:/gm)).toEqual(["  workflow_dispatch:"]);
    expect(workflow).toContain("if: github.ref == 'refs/heads/main'");
    expect(workflow).toContain("id-token: write");
    expect(workflow).not.toContain("secrets.");
  });
});
