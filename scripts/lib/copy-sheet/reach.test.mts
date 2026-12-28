import { describe, expect, it } from "vitest";
import type { CopyRow } from "../../../src/lib/copy-editor/validate";
import { outOfReach } from "./reach.mjs";

const row = (path: string, text: string, placeholders: string[] = []): CopyRow => ({ key: `src/lib/copy/demo.ts#demo.${path}`, file: "src/lib/copy/demo.ts", text, placeholders, fills: placeholders, context: "", readOnly: "", start: 0, end: 0, quote: "`", isTemplate: true, holes: {} });

describe("outOfReach", () => {
  it("passes a long line of two paragraphs with a fill-in", () => {
    expect(outOfReach([row("long", `{who} ${"zork plinth ".repeat(30)}.\n\nThen {who} zorks.`, ["who"])])).toEqual([]);
  });
  it("names a line the page's words would not find", () => {
    // A long line whose fill-ins sit in most of it: the sample is mostly fill-ins, so its own words are too few to claim it.
    const holes = Array.from({ length: 60 }, (_, i) => `{h${i}}`).join(" ");
    expect(outOfReach([row("holes", `zork plinth frobozz quendor ${holes}`, [])])).toEqual(["src/lib/copy/demo.ts#demo.holes: not found on the page"]);
  });
  it("names a line longer than a submission takes", () => {
    expect(outOfReach([row("huge", "zork plinth ".repeat(140))])).toEqual([expect.stringContaining("too long to submit")]);
  });
  it("names a line that refuses every edit", () => {
    expect(outOfReach([row("cr", "zork plinth frobozz\rquendor grue")])).toEqual([expect.stringContaining("refuses every edit (a line break in the text)")]);
  });
});
