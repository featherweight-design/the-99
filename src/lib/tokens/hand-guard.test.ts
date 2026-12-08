import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const ALLOWED = new Set(["src/lib/tokens/hand.ts", "src/lib/tokens/ownership.ts", "src/db/schema.ts"]);
const ROOT = join(__dirname, "..", "..", "..");

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (/\.(ts|tsx|mts)$/.test(name) && !/\.test\./.test(name)) out.push(full);
  }
  return out;
}

describe("the token hand layer has two readers", () => {
  it("no file outside hand.ts and ownership.ts uses the ownership or holdings tables as a Drizzle table", () => {
    const offenders = [...walk(join(ROOT, "src")), ...walk(join(ROOT, "scripts"))]
      .map((f) => f.slice(ROOT.length + 1))
      .filter((f) => !ALLOWED.has(f))
      .filter((f) => /\b(tokenOwnership|tokenPrintingHoldings|tokenHandCounts|tokenHandPrintings)\b/.test(readFileSync(join(ROOT, f), "utf8")));
    expect(offenders).toEqual([]);
  });
});
