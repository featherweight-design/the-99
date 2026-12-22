import { describe, expect, it } from "vitest";
import { parsePublicSlug } from "../../src/lib/public/slug";
import { LINKED, PAGES, PRESSES, table } from "./measure-pages-lib.mjs";

describe("measure-pages", () => {
  it("puts the slowest later load first and keeps the first load apart", () => {
    const at = (drawn: number) => ({ drawn });
    expect(table([
      { label: "Quick", loads: [at(9000), at(100), at(300)] },
      { label: "Slow", loads: [at(50), at(700)] },
      { label: "Never", loads: [] },
    ], ["drawn"], ["drawn"]).split("\n").slice(2)).toEqual([
      "| Slow | 50 | 700 | 700 |",
      "| Quick | 9000 | 200 | 300 |",
      "| Never | - | - | - |",
    ]);
  });

  it("reads a commander's page, not the Commanders tabs", () => {
    const like = new RegExp(LINKED.find((l) => l.label === "Commander")!.like);
    expect(like.test("/commanders/atraxa-praetors-voice")).toBe(true);
    expect(["/commanders/discover", "/commanders/choose", "/commanders/hidden"].some((p) => like.test(p))).toBe(false);
  });

  it("gives the two public pages addresses the app can read", () => {
    const slugs = PAGES.filter(([, path]) => /^\/(card|commander)\//.test(path)).map(([, path]) => path.split("/")[2]);
    expect(slugs).toHaveLength(2);
    expect(slugs.every((s) => parsePublicSlug(s) !== null)).toBe(true);
  });

  it("names every page once, and presses only patterns it knows", () => {
    expect(new Set(PAGES.map(([label]) => label)).size).toBe(PAGES.length);
    expect(PRESSES.every((p) => p.to || LINKED.some((l) => l.label === p.linked))).toBe(true);
  });
});
