import { readFileSync } from "node:fs";
import { join } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";
import { missingNamedFiles } from "../../../scripts/lib/named-files.mjs";
import { HELD_NARROW, HELD_WIDE } from "./held-height";

// A sheet whose content can change holds one height from open to close (Hugh, 2026-12-21; docs/agents/sheet-height.md).
// Each such sheet is named here with the way it holds: a shell's `hold` or `steady` prop, or a held class on its own box.
// Reading the source, not a render: jsdom lays nothing out, so a height can only be checked as the class that sets it.

type Held = {
  name: string;
  file: string;
  /** The element that is the sheet's box or its shell. */
  tag: "ModalChrome" | "SheetFrame" | "SocialModal" | "dialog";
  /** The bare prop that holds the height, for a shell. A hand-built dialog names its class constant instead. */
  by: "hold" | "steady" | "HELD_WIDE" | "HELD_NARROW";
};

export const HELD: Held[] = [
  { name: "Guided build", file: "src/components/decks/guided/guided-sheet.tsx", tag: "dialog", by: "HELD_WIDE" },
  { name: "Guided build, running and Ready", file: "src/components/decks/guided/guided-run-view.tsx", tag: "dialog", by: "HELD_WIDE" },
  { name: "Upgrade a precon", file: "src/components/decks/precons/upgrade/upgrade-flow.tsx", tag: "dialog", by: "HELD_WIDE" },
  { name: "Change commander", file: "src/components/decks/change-commander-sheet.tsx", tag: "ModalChrome", by: "hold" },
  { name: "Combos you're close to", file: "src/components/decks/combos-close-sheet.tsx", tag: "SheetFrame", by: "hold" },
  { name: "Choose the last N", file: "src/components/decks/top-off-frame.tsx", tag: "ModalChrome", by: "hold" },
  { name: "Who's playing", file: "src/components/tracker/who-sheet.tsx", tag: "SocialModal", by: "steady" },
  { name: "Rule 0 setup", file: "src/components/rule-zero/setup-sheet.tsx", tag: "SocialModal", by: "steady" },
];

/** Why `held` no longer holds its height, or null. Pass `text` to check a fixture instead of the file. */
export function heldFailure(held: Held, text = readFileSync(join(process.cwd(), held.file), "utf8")): string | null {
  const sf = ts.createSourceFile(held.file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const boxes: (ts.JsxOpeningElement | ts.JsxSelfClosingElement)[] = [];
  const attr = (n: ts.JsxOpeningElement | ts.JsxSelfClosingElement, name: string) =>
    n.attributes.properties.find((a): a is ts.JsxAttribute => ts.isJsxAttribute(a) && a.name.getText() === name);
  const visit = (n: ts.Node) => {
    if (ts.isJsxOpeningElement(n) || ts.isJsxSelfClosingElement(n)) {
      if (held.tag === "dialog" ? attr(n, "role")?.initializer?.getText() === '"dialog"' : n.tagName.getText() === held.tag) boxes.push(n);
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
  if (boxes.length === 0) return `${held.file}: no ${held.tag} in it; update HELD`;
  for (const box of boxes) {
    if (held.tag !== "dialog") {
      const prop = attr(box, held.by);
      // Bare only: a held height that turns on and off is the resize this rule removes.
      if (!prop || prop.initializer) return `${held.file}: ${held.tag} does not take a bare \`${held.by}\``;
    } else {
      const classes = attr(box, "className")?.initializer?.getText() ?? "";
      if (!classes.includes("${" + held.by + "}")) return `${held.file}: the dialog's box does not take ${held.by}`;
      if (/(?<![\w-])md:(?:h-|max-h-|min-h-)/.test(classes)) return `${held.file}: the dialog's box also sets its own md: height`;
    }
  }
  return null;
}

describe("a sheet whose content can change holds one height", () => {
  it("every sheet named here still does", () => {
    expect(missingNamedFiles("sheet-height", "HELD", HELD.map((h) => h.file))).toEqual([]);
    expect(HELD.map((h) => heldFailure(h)).filter(Boolean)).toEqual([]);
  });

  it("the held heights are 760 and 640, never past 85dvh", () => {
    expect(HELD_WIDE).toBe("md:h-[min(760px,85dvh)]");
    expect(HELD_NARROW).toBe("md:h-[min(640px,85dvh)]");
  });

  it("names a shell without the prop, a conditional one, and a box that sizes to its content", () => {
    const shell: Held = { name: "f", file: "f.tsx", tag: "ModalChrome", by: "hold" };
    expect(heldFailure(shell, "<ModalChrome title={t} hold>x</ModalChrome>")).toBeNull();
    expect(heldFailure(shell, "<ModalChrome title={t} fit>x</ModalChrome>")).toContain("does not take a bare `hold`");
    expect(heldFailure(shell, "<ModalChrome title={t} hold={open}>x</ModalChrome>")).toContain("does not take a bare `hold`");
    const box: Held = { name: "f", file: "f.tsx", tag: "dialog", by: "HELD_WIDE" };
    expect(heldFailure(box, '<div role="dialog" className={`flex ${HELD_WIDE}`} />')).toBeNull();
    expect(heldFailure(box, '<div role="dialog" className="flex md:h-auto md:max-h-[88dvh]" />')).toContain("does not take HELD_WIDE");
    for (const own of ["md:max-h-[50dvh]", "md:h-[500px]", "md:min-h-[90dvh]"])
      expect(heldFailure(box, `<div role="dialog" className={\`flex \${HELD_WIDE} ${own}\`} />`)).toContain("its own md: height");
  });
});
