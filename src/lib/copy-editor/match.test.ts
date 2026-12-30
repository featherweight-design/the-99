import { describe, expect, it } from "vitest";
import { landingCopy } from "../copy/landing";
import { fillValues, indexRows, matchText } from "./match";
import type { EditorRow } from "./rows";

const step = landingCopy.bring.firstTimer.steps[0];
const row = (key: string, text: string, placeholders: string[] = [], extra: Partial<EditorRow> = {}): EditorRow => ({ key, kind: "text", text, placeholders, context: "", readOnly: "", ...extra });

const index = indexRows([
  row("a#save", "Save deck"),
  row("b#save", "Save deck"),
  row("a#ago", "Last active {ago}", ["ago"]),
  row("a#who", "{who} {what}", ["who", "what"]),
  row("a#picks", "{n} picks", ["n"]),
  row("a#card", "card", [], { kind: "branch", context: "n === 1" }),
  row("a#locked", "Pick a theme", [], { kind: "edit in code", readOnly: "built by a helper" }),
]);
const keys = (t: string) => matchText(index, t).map((m) => m.row.key);

describe("matchText", () => {
  it("matches whole text only, after collapsing whitespace", () => {
    expect(keys("  Save   deck ")).toEqual(["a#save", "b#save"]);
    expect(keys("Save deck now")).toEqual([]);
  });

  it("returns every key that holds the same words, for the which-one question", () => {
    expect(matchText(index, "Save deck").map((m) => m.how)).toEqual(["exact", "exact"]);
  });

  it("looks past a mark drawn beside the words, but only when the text as drawn has no row", () => {
    expect(keys("+ Save deck")).toEqual(["a#save", "b#save"]);
    expect(keys("12 picks ›")).toEqual(["a#picks"]);
    expect(matchText(indexRows([row("a#next", "Zzyzx ›"), row("b#next", "Zzyzx")]), "Zzyzx ›").map((m) => m.row.key)).toEqual(["a#next"]);
    expect(keys("+")).toEqual([]);
    expect(fillValues(row("a#picks", "{n} picks", ["n"]), "12 picks ›")).toEqual({ n: "12" });
  });

  it("reads a template as a pattern", () => {
    expect(keys("Last active 3d ago")).toEqual(["a#ago"]);
    expect(keys("12 picks")).toEqual(["a#picks"]);
  });

  it("drops a pattern with almost no fixed text, so it cannot claim every line", () => {
    expect(keys("anything at all")).toEqual([]);
  });

  it("never lets a template whose fixed text is only punctuation and spaces claim a two-sentence line", () => {
    const i = indexRows([
      row("h#aria", "{question}. {date}, {tail}.", ["question", "date", "tail"]),
      row("s#b", step.b),
      row("s#rest", step.rest),
    ]);
    const text = `${step.b} ${step.rest}`;
    expect(matchText(i, text)).toEqual([]);
    expect(matchText(i, step.b).map((m) => m.row.key)).toEqual(["s#b"]);
    expect(matchText(i, step.rest).map((m) => m.row.key)).toEqual(["s#rest"]);
  });

  it("still matches a template whose fixed text carries a word of three letters or more; a one- or two-letter word (of, in) is not enough", () => {
    const i = indexRows([row("t#in", "{a} items in {b}", ["a", "b"]), row("t#dot", "{a} · {b}", ["a", "b"])]);
    expect(matchText(i, "3 items in 9").map((m) => m.row.key)).toEqual(["t#in"]);
    expect(matchText(i, "Zzyzx · 99 cats")).toEqual([]);
    expect(matchText(indexRows([row("t#of", "{a} of {b}", ["a", "b"])]), "3 of 9")).toEqual([]);
  });

  it("offers a piece of a line only when no whole line fits", () => {
    const i = indexRows([row("p#line#t2", "1 fixture", [], { part: true }), row("q#count", "1 fixture"), row("r#tail#t2", "just in case", [], { part: true })]);
    expect(matchText(i, "1 fixture").map((m) => m.row.key)).toEqual(["q#count"]);
    expect(matchText(i, "just in case").map((m) => m.row.key)).toEqual(["r#tail#t2"]);
  });

  it("matches a plural word as its own row", () => {
    expect(keys("card")).toEqual(["a#card"]);
  });

  it("keeps read-only rows, so the editor can say why", () => {
    expect(matchText(index, "Pick a theme")[0].row.readOnly).toBe("built by a helper");
  });

  it("lists the exact row first and the template that renders the same words after it, for the which-key question", () => {
    const i = indexRows([row("x#1", "Back to {where}", ["where"]), row("x#2", "Back to start")]);
    expect(matchText(i, "Back to start").map((m) => `${m.row.key}:${m.how}`)).toEqual(["x#2:exact", "x#1:pattern"]);
  });

  it("does not ask about a list template when a row holds the line word for word", () => {
    const line = "What a zork means and what changed in plinths and quendors.";
    const i = indexRows([row("r#line", line), row("d#list", "{a} and {b}", ["a", "b"])]);
    expect(matchText(i, line).map((m) => m.row.key)).toEqual(["r#line"]);
    expect(matchText(i, "Plinths and quendors").map((m) => m.row.key)).toEqual(["d#list"]);
    // A piece of a line still gives way to the whole line that fits.
    expect(matchText(indexRows([row("p#t2", "Zorks and plinths", [], { part: true }), row("d#list", "{a} and {b}", ["a", "b"])]), "Zorks and plinths").map((m) => m.row.key)).toEqual(["d#list"]);
  });

  it("does not let a short template claim a long text", () => {
    expect(keys(`Last active ${"x".repeat(300)}`)).toEqual([]);
  });

  it("finds a long line that holds fill-ins, and reads them", () => {
    const words = "Zork plinth frobozz quendor ".repeat(12);
    const long = row("a#long", `{who} ${words}\n\nThen {n} ${words}`, ["who", "n"]);
    const drawn = `Wren ${words}\n\nThen 12 ${words}`;
    expect(matchText(indexRows([long, row("a#any", "{a} plinth {b}", ["a", "b"])]), drawn).map((m) => m.row.key)).toEqual(["a#long"]);
    expect(fillValues(long, drawn)).toEqual({ who: "Wren", n: "12" });
  });

  it("wants something in every fill-in, and the fixed words in order", () => {
    const i = indexRows([row("a#mid", "Fixture {a} holds {b} picks", ["a", "b"])]);
    expect(matchText(i, "Fixture x holds holds 2 picks")).toHaveLength(1);
    expect(matchText(i, "Fixture  holds 2 picks")).toEqual([]);
    expect(matchText(i, "Fixture x holds picks")).toEqual([]);
  });

  it("matches nothing for empty text", () => {
    expect(keys("   ")).toEqual([]);
  });
});

describe("fillValues", () => {
  it("reads each fill-in's text off the visible line, by name", () => {
    expect(fillValues(row("x", "Fixture {who} has {n} picks", ["who", "n"]), "Fixture  Wren has nine picks")).toEqual({ who: "Wren", n: "nine" });
  });
  it("keeps the first capture of a repeated fill-in", () => {
    expect(fillValues(row("x", "Fixture {n} of {n} picks", ["n", "n"]), "Fixture 2 of 3 picks")).toEqual({ n: "2" });
  });
  it("has nothing when the line is plain, does not fit, or there is no visible text", () => {
    expect(fillValues(row("x", "Fixture plain"), "Fixture plain")).toEqual({});
    expect(fillValues(row("x", "Fixture {n} picks", ["n"]), "Something else")).toEqual({});
    expect(fillValues(row("x", "Fixture {n} picks", ["n"]), undefined)).toEqual({});
  });
});

it("opens a whole piece from any one of its paragraphs", () => {
  const key = "src/lib/copy/news-posts.ts#newsPostsCopy.fixture.went";
  const i = indexRows([row(key, "Zork one.\n\nZork two.")]);
  expect(matchText(i, "Zork two.").map((m) => m.row.key)).toEqual([key]);
  expect(matchText(i, "Zork")).toEqual([]);
});
