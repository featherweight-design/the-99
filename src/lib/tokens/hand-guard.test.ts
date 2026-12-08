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

describe("an upload, a Sync and a precon revert never write the hand layer", () => {
  // A hand count survives them because their code cannot name the hand tables or the hand module. The collection write
  // path reaches the hand layer only through the edit module (an edit, an add's token lines, a revert's inverse), and
  // only through the two functions below; the precon add path reaches none of it.
  it("src/lib/precons/add.ts names neither the hand tables nor the hand or edit module", () => {
    const text = readFileSync(join(ROOT, "src/lib/precons/add.ts"), "utf8");
    expect(text).not.toMatch(/token_hand_|tokenHand|tokens\/hand["']|tokens\/edit["']/);
  });
  it("src/lib/collection/write.ts names no hand table and no hand module, and takes only the named imports from the edit module", () => {
    const text = readFileSync(join(ROOT, "src/lib/collection/write.ts"), "utf8");
    expect(text).not.toMatch(/token_hand_|tokenHand|tokens\/hand["']/);
    const imports = [...text.matchAll(/import\s*\{([^}]*)\}\s*from\s*"\.\.\/tokens\/edit"/g)].flatMap((m) => m[1].split(",").map((n) => n.trim().replace(/^type\s+/, "")));
    expect(imports.sort()).toEqual(["HandRow", "TokenLine", "TokenStale", "applyTokenLines", "revertTokenRows"]);
  });
});

describe("a token write retires the /collection list (task 8.12, PR 4)", () => {
  // The list carries the reader's tokens (`loadTokenListCards`), cached per user. An action that marks or unmarks a
  // token by hand moves a row there, so it must call the invalidator that drops the list's tag. A new action file that
  // imports the joins module without it would leave a stale token row on `/collection` until the ceiling.
  it("every action file that imports the joins module's hand marks calls invalidateCollectionReaders", () => {
    const offenders = walk(join(ROOT, "src", "app"))
      .map((f) => f.slice(ROOT.length + 1))
      .filter((f) => {
        // Comments stripped, so a mention in one never satisfies the call.
        const text = readFileSync(join(ROOT, f), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");
        return /\b(markOwnedOnDeck|unmarkOwned)\b/.test(text) && !/\binvalidateCollectionReaders\(/.test(text);
      });
    expect(offenders).toEqual([]);
  });
});
