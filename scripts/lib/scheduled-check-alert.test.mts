import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

const DIR = join(process.cwd(), ".github/workflows");
const ALERT = "scheduled-check-alert.yml";
const read = (file: string) => readFileSync(join(DIR, file), "utf8");

/** `name:` of every workflow nobody starts by hand or by pushing: one with a schedule, or chained on another. */
function unattended(): string[] {
  return readdirSync(DIR)
    .filter((file) => file.endsWith(".yml") && file !== ALERT)
    .map(read)
    .filter((text) => /^ {2}(schedule|workflow_run):/m.test(text))
    .map((text) => /^name: *(.+)$/m.exec(text)![1].trim());
}

describe("scheduled-check-alert.yml", () => {
  it("watches every scheduled or chained workflow, by its exact name", () => {
    const list = /^ {4}workflows:\n((?: {6}- .+\n)+)/m.exec(read(ALERT))![1];
    const watched = list.trim().split("\n").map((line) => line.replace(/^ *- /, "").trim());
    expect(watched.toSorted()).toEqual(unattended().toSorted());
  });

  it("finds the cost check's own issue, so one failure never opens two", () => {
    expect(read(ALERT)).toContain('marker="<!-- scheduled-check: $NAME -->"');
    expect(read(ALERT)).toContain("issues?labels=check-failing&state=open");
    const cost = read("cost-check.yml");
    expect(cost).toContain("<!-- scheduled-check: Weekly cost check -->");
    expect(cost).toMatch(/issues" -f title=.* -f "labels\[\]=check-failing"/);
  });
});
