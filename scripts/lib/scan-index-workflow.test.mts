import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

/**
 * The arguments of `scan-index.yml`'s legs, as SHIPPED. `pnpm test` does not read workflows, so a leg that quietly stops
 * passing `--tokens` (or starts passing a flag the production write path should never see) would change what the index
 * holds with every test green. The production leg writes the live `scan_index`, so its command lines are pinned here.
 */
const workflow = readFileSync(join(process.cwd(), ".github/workflows/scan-index.yml"), "utf8");

/** The line of the one step whose `run:` calls `script`, never a comment that names it. */
function runLine(script: string): string {
  const lines = workflow.split("\n").filter((l) => l.includes(script) && !l.trim().startsWith("#"));
  if (lines.length !== 1) throw new Error(`scan-index.yml should call ${script} exactly once, found ${lines.length}`);
  return lines[0].trim();
}

describe("scan-index.yml", () => {
  it("plans tokens on both legs, with no per-target condition on the flag", () => {
    const plan = runLine("db:scan-index:plan");
    expect(plan).toMatch(/ --tokens( |$)/);
    // A condition on the matrix target is how the flag was staging-only; the one command now serves both legs.
    expect(plan).not.toContain("matrix.target");
  });

  it("appends through the insert-only publisher, with no repair flag and no hand-set cap", () => {
    const delta = runLine("db:scan-index:delta");
    expect(delta).not.toContain("--repair");
    expect(workflow).not.toMatch(/MAX_DELTA_ROWS|--max-rows/);
  });

  it("still writes production only through its own branch id and environment", () => {
    expect(workflow).toContain("environment: catalog-${{ matrix.target }}");
    expect(workflow).toContain("matrix.target == 'production' && 'br-noisy-violet-a6vw4ess'");
    expect(workflow).toContain("SCAN_INDEX_TARGET_URL: ${{ secrets.CATALOG_DATABASE_URL }}");
  });
});
