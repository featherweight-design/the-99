import { describe, expect, it } from "vitest";
import { hiddenHoles, redundantBranchHoles, isRedundantBranch } from "./holes.mjs";
import { readCopyRows } from "./sheet.mjs";
import { copyRows } from "./walk.mjs";

// The Shopping intro as it shipped: the editor showed {h1} for the phrase "15 you own but can't spare".
const OLD_INTRO = `export const demo = {
  introSplit: (cardCountText: string, missing: string, spokenFor: string) =>
    \`\${cardCountText} cards want it: \${missing} you don’t own, and \${
      spokenFor === '1' ? '1 you own but can’t spare' : \`\${spokenFor} you own but can’t spare\`
    }.\`,
};
`;
const FIXED_INTRO = `export const demo = {
  introSplit: (cardCountText: string, missing: string, spokenFor: string) =>
    \`\${cardCountText} cards want it: \${missing} you don’t own, and \${spokenFor} you own but can’t spare.\`,
};
`;

describe("redundant-branch holes", () => {
  it("flags the old introSplit shape", () => {
    const found = redundantBranchHoles(copyRows("src/lib/copy/demo.ts", OLD_INTRO));
    expect(found).toHaveLength(1);
    expect(found[0]).toContain("introSplit");
  });

  it("passes the inlined introSplit", () => {
    expect(redundantBranchHoles(copyRows("src/lib/copy/demo.ts", FIXED_INTRO))).toEqual([]);
  });

  it("keeps a real branch: the two sides differ", () => {
    expect(isRedundantBranch(`n === 1 ? "card" : "cards"`)).toBe(false);
    expect(isRedundantBranch(`n === '1' ? 'one left' : \`\${n} left\``)).toBe(false);
  });

  it("the copy tree holds none", () => {
    expect(redundantBranchHoles(readCopyRows(process.cwd()))).toEqual([]);
  });
});

describe("hidden holes", () => {
  const PLURAL = 'export const demo = {\n  has: (n: number, d: Date) => `Has ${n === 1 ? "one card" : `${n} cards`} since ${d.toLocaleDateString("en-US")}.`,\n};\n';
  it("passes a hole whose phrases have rows, and a date's format options", () => {
    expect(hiddenHoles(copyRows("src/lib/copy/demo.ts", PLURAL))).toEqual([]);
  });
  it("flags a phrase that has none", () => {
    const rows = copyRows("src/lib/copy/demo.ts", PLURAL).filter((r) => r.text !== "one card");
    expect(hiddenHoles(rows)).toHaveLength(1);
  });
});
