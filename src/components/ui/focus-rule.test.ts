import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * The focus rule (`docs/agents/focus-rule.md`, Hugh 2026-12-11): a pointer press draws no ring on any control; only
 * keyboard focus (`:focus-visible`) does. A ring written on `active:` draws on every tap and click (the combo lines,
 * #3869; card details' deck name); one written on bare `focus:` draws after a tap, and again when a sheet hands focus back.
 * Text-entry fields are the one exception: a field takes its focus look on a tap too, because typing follows.
 */

const SRC = join(process.cwd(), "src");
const ROOTS = ["components", "app"].map((d) => join(SRC, d));

/** A ring, by any of the three ways this app draws one: an outline, a Tailwind ring, a 0-blur box-shadow. */
const RING = String.raw`(?:\[outline:|outline(?:-solid|-[0-9]|-offset|-\[color)|ring-[0-9]|ring-\[color|shadow-\[(?:inset_)?0_0_0_)`;
/** `active:` or a bare `focus:` (not `focus-visible:`, `focus-within:`, `group-focus…`, `peer-focus…`), then a ring. */
export const POINTER_RING = new RegExp(String.raw`(?:^|[\s"'\x60{:])(?:active|focus):${RING}`, "g");

/** Text-entry fields, whose focus look a pointer focus draws as well (rule F2). Each says which field. */
const FIELDS: Record<string, string> = {
  "components/copy-editor/fill-field.tsx": "the copy editor's contenteditable field",
  "components/copy-editor/prose-field.tsx": "the copy editor's writing box for a whole piece (a textarea)",
};

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return files(path);
    return /\.tsx?$/.test(path) && !/\.test\.tsx?$/.test(path) ? [path] : [];
  });
}

describe("focus rule: a pointer press draws no ring", () => {
  it("finds a ring on active: or a bare focus:", () => {
    expect("x active:[outline:2px_solid_var(--accent)]".match(POINTER_RING)).toHaveLength(1);
    expect(" focus:outline-solid focus:outline-2".match(POINTER_RING)).toHaveLength(2);
    expect(" md:focus:outline-2 lg:active:[outline:2px_solid_var(--accent)]".match(POINTER_RING)).toHaveLength(2);
    expect(" focus-visible:outline-2 has-[:focus-visible]:outline-2 group-focus-visible/chip:outline-2 focus:outline-none".match(POINTER_RING)).toBeNull();
  });

  it("no control outside a text-entry field rings on active: or a bare focus:", () => {
    const hits: string[] = [];
    for (const path of ROOTS.flatMap(files)) {
      const rel = relative(SRC, path);
      if (FIELDS[rel]) continue;
      const source = readFileSync(path, "utf8");
      source.split("\n").forEach((line, i) => {
        for (const m of line.matchAll(POINTER_RING)) hits.push(`${rel}:${i + 1} ${m[0].trim()}`);
      });
    }
    expect(hits).toEqual([]);
  });

  it("every field it excuses still exists", () => {
    for (const rel of Object.keys(FIELDS)) expect(() => statSync(join(SRC, rel))).not.toThrow();
  });
});
