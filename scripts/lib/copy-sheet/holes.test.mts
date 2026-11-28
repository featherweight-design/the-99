import { describe, expect, it } from "vitest";
import { redundantBranchHoles, isRedundantBranch } from "./holes.mjs";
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
