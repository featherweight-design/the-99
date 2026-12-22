import { readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { AREAS, linesByArea, searchLines, shownWording } from "./lines";
import type { EditorRow } from "./rows";

const row = (file: string, path: string, text: string, over: Partial<EditorRow> = {}): EditorRow => ({ key: `src/lib/copy/${file}.ts#${path}`, kind: "text", text, placeholders: [], context: "", readOnly: "", ...over });

describe("AREAS", () => {
  it("holds every copy file exactly once", () => {
    const root = join(process.cwd(), "src/lib/copy");
    const files = [...readdirSync(root), ...readdirSync(join(root, "legal")).map((f) => `legal/${f}`)].filter((f) => f.endsWith(".ts") && !f.includes(".test.")).map((f) => f.replace(/\.ts$/, ""));
    expect(Object.values(AREAS).flat().sort()).toEqual(files.sort());
  });
});

describe("linesByArea", () => {
  it("groups a line with its variations, leaves read-only rows out, and keeps an unknown file in reach", () => {
    const areas = linesByArea([row("emails", "a.b#t2", "b", { part: true }), row("emails", "a.b", "{h1} left"), row("emails", "a.c", "locked", { readOnly: "legal" }), row("brand-new", "x", "new")]);
    expect(areas.map((a) => a.id)).toEqual(["messages", "shared"]);
    expect(areas[0].lines).toHaveLength(1);
    expect(areas[0].lines[0].row.text).toBe("{h1} left");
    expect(areas[0].lines[0].wordings).toHaveLength(2);
  });
});

describe("shownWording", () => {
  const line = linesByArea([row("emails", "a", ""), row("emails", "a#t2", "zorp yet"), row("emails", "a#t3", "It isn’t here"), row("emails", "b", "")])[0].lines;
  it("skips an empty wording, and leaves out a line with no words", () => {
    expect(line).toHaveLength(1);
    expect(shownWording(line[0], "", new Map()).text).toBe("zorp yet");
  });
  it("shows the wording the search matched, straight quotes or not, and an edited one before it", () => {
    expect(shownWording(line[0], "isn't", new Map()).text).toBe("It isn’t here");
    expect(shownWording(line[0], "isn't", new Map([["src/lib/copy/emails.ts#a#t2", "None"]])).text).toBe("zorp yet");
  });
});

describe("searchLines", () => {
  const areas = linesByArea([row("emails", "a", "We couldn’t send it."), row("push", "b", "zorp turn")]);
  it("finds typeset marks from straight ones, keys, and an edit's new words", () => {
    expect(searchLines(areas, "couldn't  SEND", new Map())[0].lines).toHaveLength(1);
    expect(searchLines(areas, "push.ts", new Map())[0].lines[0].row.text).toBe("zorp turn");
    expect(searchLines(areas, "go now", new Map([["src/lib/copy/push.ts#b", "Go now"]]))[0].lines[0].row.text).toBe("zorp turn");
    expect(searchLines(areas, "zebra", new Map())).toEqual([]);
  });
});
