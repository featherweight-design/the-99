import { readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { AREAS, linesByArea, searchLines } from "./lines";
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

describe("searchLines", () => {
  const areas = linesByArea([row("emails", "a", "We couldn’t send it."), row("push", "b", "Your turn")]);
  it("finds typeset marks from straight ones, keys, and an edit's new words", () => {
    expect(searchLines(areas, "couldn't  SEND", new Map())[0].lines).toHaveLength(1);
    expect(searchLines(areas, "push.ts", new Map())[0].lines[0].row.text).toBe("Your turn");
    expect(searchLines(areas, "go now", new Map([["src/lib/copy/push.ts#b", "Go now"]]))[0].lines[0].row.text).toBe("Your turn");
    expect(searchLines(areas, "zebra", new Map())).toEqual([]);
  });
});
