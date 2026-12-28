import { describe, expect, it } from "vitest";
import { copyEditorCopy } from "../copy/copy-editor";
import { baseKey, check, enterBreak, settled, unusedFills, usedFills, variationLabel, variationsOf } from "./edits";
import type { EditorRow } from "./rows";

const row = (key: string, text: string, over: Partial<EditorRow> = {}): EditorRow => ({ key, kind: "text", text, placeholders: [], context: "", readOnly: "", ...over });
const words = copyEditorCopy.editor;

describe("baseKey", () => {
  it("strips the variation suffix only", () => {
    expect(baseKey("a.ts#x.y#t2")).toBe("a.ts#x.y");
    expect(baseKey("a.ts#x.y")).toBe("a.ts#x.y");
  });
});

describe("variationsOf", () => {
  const one = row("a.ts#count#t1", "zz", { kind: "branch", context: "(n) when n === 1" });
  const other = row("a.ts#count#t2", "zzs", { kind: "branch", context: "(n) when not (n === 1)" });
  const lone = row("a.ts#solo", "q", { kind: "branch" });
  it("groups the variations of one line, in order", () => {
    expect(variationsOf([one, other, lone], other)).toEqual([one, other]);
  });
  it("a lone row is its own set", () => {
    expect(variationsOf([one, other, lone], lone)).toEqual([lone]);
  });
});

describe("variationLabel", () => {
  it("names the condition, the negation and the missing case", () => {
    expect(variationLabel("(n) when n === 1", 0, words)).toBe("When n is 1");
    expect(variationLabel("(n) when not (n === 1)", 1, words)).toBe("Otherwise");
    expect(variationLabel("", 1, words)).toBe("Variation 2");
  });
  it("says where words inside a fill-in sit, and reads two conditions", () => {
    expect(variationLabel("(n) when inside {h1} and n === 1", 0, words)).toBe("In {h1} when n is 1");
    expect(variationLabel("(n) when inside {h1} and not (n === 1)", 1, words)).toBe("In {h1} otherwise");
    expect(variationLabel("(n) when inside {h2} and the plural form", 1, words)).toBe("In {h2} when there are more");
    expect(variationLabel("(n) when inside {h1}", 1, words)).toBe("In {h1}");
    expect(variationLabel("(n) when not (n === 0) and n === 1", 1, words)).toBe("When n is not 0 and n is 1");
  });
});

describe("check", () => {
  it("runs the copy sheet's own rules", () => {
    const r = row("a.ts#panel.title", "made up");
    expect(check(r, "fine words").problems).toEqual([]);
    expect(check(r, "a — b").problems.length).toBeGreaterThan(0);
    expect(check(r, "one two three four five six seven eight nine").problems.length).toBeGreaterThan(0);
  });
  it("lets a fill-in be dropped, and refuses one the line does not have", () => {
    const r = row("a.ts#line", "hello {name}", { placeholders: ["name"], fills: ["name", "count"] });
    expect(check(r, "hello").problems).toEqual([]);
    expect(check(r, "hi {count} {name}").problems).toEqual([]);
    expect(check(r, "hi {who}").problems).toEqual(["{who} is not a fill-in this line has ({name} {count})"]);
  });
  it("offers a row from an older rows file only its placeholders", () => {
    const r = row("a.ts#line", "hello {name}", { placeholders: ["name"] });
    expect(check(r, "hello").problems).toEqual([]);
    expect(check(r, "hi {count}").problems.length).toBe(1);
  });
});

describe("unusedFills", () => {
  const r = row("a.ts#line", "Step through {tools} of the tools", { placeholders: ["tools"], fills: ["tools", "player"] });
  it("lists the fill-ins the text leaves out, in the line's order", () => {
    expect(unusedFills(r, "Step through {tools} of the tools")).toEqual(["player"]);
    expect(unusedFills(r, "Step through the tools")).toEqual(["tools", "player"]);
    expect(unusedFills(r, "{player}: {tools}")).toEqual([]);
  });
  it("falls back to placeholders", () => {
    expect(unusedFills({ ...r, fills: undefined }, "none")).toEqual(["tools"]);
  });
});

describe("a line edited with its variations", () => {
  it("never refuses today's own words, so one variation cannot block the others", () => {
    const r = row("a.ts#x.label", "one two three four five");
    expect(check(r, r.text).problems).toEqual([]);
    expect(check(r, "one two three four six").problems.length).toBe(1);
  });
  it("puts today's edge spaces back, which the field does not show", () => {
    const clause = row("a.ts#x.tail#t2", " Nothing leaves.");
    expect(settled(clause, "Nothing goes. ")).toBe(" Nothing goes.");
    expect(settled(row("a.ts#x.y", "Whole line."), " Whole line. ")).toBe("Whole line.");
    expect(settled(clause, "  ")).toBe("");
  });
});

describe("usedFills", () => {
  const r = row("a.ts#line", "Step through {tools} of the tools", { placeholders: ["tools"], fills: ["tools", "player"] });
  it("lists the line's own fill-ins the text uses, once each, in text order", () => {
    expect(usedFills(r, "{player} and {tools}, {player}")).toEqual(["player", "tools"]);
  });
  it("leaves out a name the line does not supply", () => {
    expect(usedFills(r, "{bogus} and {tools}")).toEqual(["tools"]);
  });
});

describe("a line with a blank line in it", () => {
  const two = row("src/lib/copy/a.ts#line", "Here {who} zorks.\n\nZork two.\n\nZork three.", { placeholders: ["who"], fills: ["who"] });
  const to = (typed: string) => settled(two, typed);
  it("takes an edit that keeps, joins or drops its paragraphs", () => {
    for (const next of ["Here  zorks.\n\nZork two.\n\nZork three.", "{who} zorks.\n\nZork two.\n\nZork three.", "Here {who} zorks. Zork two."]) {
      expect(to(next)).toBe(next);
      expect(check(two, to(next)).problems).toEqual([]);
    }
  });
  it("writes what a taken-out paragraph or one Backspace leaves as one blank line", () => {
    expect(to("Zork one.\n\n\n\nZork three.")).toBe("Zork one.\n\nZork three.");
    expect(to("Zork one.\nZork two.")).toBe("Zork one.\n\nZork two.");
    expect(to("\n\nZork two.")).toBe("Zork two.");
  });
  it("keeps single breaks single, and refuses a break the line does not use", () => {
    const list = row("src/lib/copy/a.ts#list", "3 Zork\n1 Plinth");
    expect(settled(list, "3 Zork\n2 Plinth")).toBe("3 Zork\n2 Plinth");
    expect(check(list, "3 Zork\n2 Plinth").problems).toEqual([]);
    expect(check(list, "3 Zork\n\n2 Plinth").problems).toEqual(["a line break in the text"]);
    expect(check(row("src/lib/copy/a.ts#x", "Zork"), "Zork\none").problems).toEqual(["a line break in the text"]);
  });
});

describe("enterBreak", () => {
  const LINE = "src/lib/copy/landing.ts#landingCopy.demo";
  it("types the break the line has, and none where one would be refused", () => {
    expect(enterBreak(row("src/lib/copy/a.ts#line", "Zork one.\n\nZork two."))).toBe("\n\n");
    expect(enterBreak(row("src/lib/copy/a.ts#list", "3 Zork\n1 Plinth"))).toBe("\n");
    expect(enterBreak(row("src/lib/copy/a.ts#x", "Zork"))).toBe("");
  });
  it("lets a demo step with one paragraph gain another, and no other landing line", () => {
    for (const key of [`${LINE}.steps[1].line`, `${LINE}.guidedStep.line`]) {
      const step = row(key, "Zork");
      expect(enterBreak(step)).toBe("\n\n");
      expect(check(step, settled(step, "Zork.\nPlinth.")).problems).toEqual([]);
    }
    expect(enterBreak(row(`${LINE}.steps[1].title`, "Zork"))).toBe("");
  });
});

describe("a whole piece", () => {
  const note = row("src/lib/copy/news-posts.ts#newsPostsCopy.fixture.note", "Zork one.\n\nZork two.");
  const went = row("src/lib/copy/news-posts.ts#newsPostsCopy.fixture.went", "Zork one.\n\nZork two.");

  it("keeps one blank line between paragraphs, however many were typed", () => {
    expect(settled(note, "Plinth one.\nPlinth two. \n\n\n Plinth three.\n")).toBe("Plinth one.\n\nPlinth two.\n\nPlinth three.");
  });

  it("may gain and lose paragraphs, and only there", () => {
    expect(check(note, "Plinth one.\n\nPlinth two.\n\nPlinth three.").problems).toEqual([]);
    expect(check(note, "Plinth one.").problems).toEqual([]);
    expect(check(note, "Plinth one.\nPlinth two.").problems).toHaveLength(1);
    expect(check(row("src/lib/copy/a.ts#x", "Zork"), "Plinth one.\n\nPlinth two.").problems).toHaveLength(1);
  });

  it("may exclaim, in a piece or any other line", () => {
    expect(check(note, "Plinth!").problems).toEqual([]);
    expect(check(went, "Plinth!").problems).toEqual([]);
    expect(check(row("src/lib/copy/a.ts#x", "Zork"), "Plinth!").problems).toEqual([]);
  });
});
