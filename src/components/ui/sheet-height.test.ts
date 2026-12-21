import { readFileSync } from "node:fs";
import { join } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";
import { missingNamedFiles } from "../../../scripts/lib/named-files.mjs";
import { HELD_NARROW, HELD_PHONE, HELD_WIDE } from "./held-height";

// A sheet whose content can change holds one height from open to close (Hugh, 2026-12-21; docs/agents/sheet-height.md).
// Each such sheet is named here with the way it holds: a shell's `hold` or `steady` prop, or a held class on its own box.
// Reading the source, not a render: jsdom lays nothing out, so a height can only be checked as the class that sets it.

type Held = {
  name: string;
  file: string;
  /** The element that is the sheet's box or its shell. */
  tag: "ModalChrome" | "SheetFrame" | "SocialModal" | "Sheet" | "Shell" | "dialog";
  /** The bare prop that holds the height, for a shell. A hand-built dialog names its class constant instead. */
  by: "hold" | "stand" | "steady" | "HELD_WIDE" | "HELD_NARROW";
  /** The phone sheet fitted its content before, so its box names `HELD_PHONE` too. */
  phone?: true;
  /** Only the boxes inside this function: the file's other dialogs cannot change, so they fit. */
  within?: string;
};

export const HELD: Held[] = [
  { name: "GuidedSheet", file: "src/components/decks/guided/guided-sheet.tsx", tag: "dialog", by: "HELD_WIDE" },
  { name: "GuidedRunDialog", file: "src/components/decks/guided/guided-run-view.tsx", tag: "dialog", by: "HELD_WIDE" },
  { name: "UpgradeFlow", file: "src/components/decks/precons/upgrade/upgrade-flow.tsx", tag: "dialog", by: "HELD_WIDE" },
  { name: "ChangeCommanderSheet", file: "src/components/decks/change-commander-sheet.tsx", tag: "ModalChrome", by: "hold" },
  { name: "CombosCloseSheet", file: "src/components/decks/combos-close-sheet.tsx", tag: "SheetFrame", by: "hold" },
  { name: "TopOffFrame", file: "src/components/decks/top-off-frame.tsx", tag: "ModalChrome", by: "hold" },
  { name: "WhoSheet", file: "src/components/tracker/who-sheet.tsx", tag: "SocialModal", by: "steady" },
  { name: "SetupSheet", file: "src/components/rule-zero/setup-sheet.tsx", tag: "SocialModal", by: "steady" },
  { name: "FitsPicker", file: "src/components/cards/fits-picker.tsx", tag: "ModalChrome", by: "hold" },
  { name: "SparesSheet", file: "src/components/social/spare-markers.tsx", tag: "ModalChrome", by: "hold" },
  { name: "ChangeDeck modal (from md)", file: "src/components/rule-zero/change-deck.tsx", tag: "ModalChrome", by: "hold" },
  { name: "ConfirmSheet (after a trade)", file: "src/components/social/trade-confirm.tsx", tag: "ModalChrome", by: "hold" },
  { name: "TradeSheet", file: "src/components/social/trade-sheet.tsx", tag: "ModalChrome", by: "stand" },
  { name: "JumpSheet (phone)", file: "src/components/announcements/jump-sheet.tsx", tag: "ModalChrome", by: "hold" },
  { name: "SignaturePicker", file: "src/components/social/signature-picker.tsx", tag: "SocialModal", by: "steady" },
  { name: "SeatPicker (phone)", file: "src/components/decks/seat-picker.tsx", tag: "Sheet", by: "hold" },
  { name: "DeckSheet and GamesFilterSheet (phone)", file: "src/components/decks/games-filter-controls.tsx", tag: "Sheet", by: "hold" },
  { name: "LinkPicker", file: "src/components/decks/precons/precon-link-dialogs.tsx", tag: "Shell", by: "hold", within: "LinkPicker" },
  { name: "PartnerSheet (searched)", file: "src/components/decks/partner-sheet.tsx", tag: "SocialModal", by: "steady", within: "SearchedPartners" },
  { name: "GotItConfirm", file: "src/components/decks/got-it-confirm.tsx", tag: "dialog", by: "HELD_NARROW", phone: true },
  { name: "ExportGuides", file: "src/components/collection/export-guides.tsx", tag: "dialog", by: "HELD_NARROW", phone: true },
];

/** Why `held` no longer holds its height, or null. Pass `text` to check a fixture instead of the file. */
export function heldFailure(held: Held, text = readFileSync(join(process.cwd(), held.file), "utf8")): string | null {
  const sf = ts.createSourceFile(held.file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const boxes: (ts.JsxOpeningElement | ts.JsxSelfClosingElement)[] = [];
  const attr = (n: ts.JsxOpeningElement | ts.JsxSelfClosingElement, name: string) =>
    n.attributes.properties.find((a): a is ts.JsxAttribute => ts.isJsxAttribute(a) && a.name.getText() === name);
  const visit = (n: ts.Node, on = !held.within) => {
    if (ts.isFunctionDeclaration(n) && n.name?.text === held.within) on = true;
    if (on && (ts.isJsxOpeningElement(n) || ts.isJsxSelfClosingElement(n))) {
      if (held.tag === "dialog" ? attr(n, "role")?.initializer?.getText() === '"dialog"' : n.tagName.getText() === held.tag) boxes.push(n);
    }
    ts.forEachChild(n, (c) => visit(c, on));
  };
  visit(sf);
  if (boxes.length === 0) return `${held.file}: no ${held.tag} in it; update HELD`;
  for (const box of boxes) {
    if (held.tag !== "dialog") {
      const prop = attr(box, held.by);
      // Bare only: a held height that turns on and off is the resize this rule removes.
      if (!prop || prop.initializer) return `${held.file}: ${held.tag} does not take a bare \`${held.by}\``;
      // `fit` and `cap` win over `stand` on the phone, and size the sheet to its content.
      if (held.by === "stand" && (attr(box, "fit") || attr(box, "cap"))) return `${held.file}: ${held.tag} fits its content beside \`stand\``;
    } else {
      const classes = attr(box, "className")?.initializer?.getText() ?? "";
      if (!classes.includes("${" + held.by + "}")) return `${held.file}: the dialog's box does not take ${held.by}`;
      if (held.phone && !classes.includes("${HELD_PHONE}")) return `${held.file}: the dialog's box does not take HELD_PHONE`;
      if (/(?<![\w-])md:(?:h-|max-h-|min-h-)/.test(classes)) return `${held.file}: the dialog's box also sets its own md: height`;
    }
  }
  return null;
}

/** Short sheets that swap one state for another (S4), each with how many boxes take `tallest` (or the hook). */
const TALLEST: { file: string; takes: string; boxes: number }[] = [
  { file: "src/components/social/invite-sheet.tsx", takes: "tallest={emailOnly ? true : TALLEST_SCREEN}", boxes: 1 },
  { file: "src/components/social/friend-link-sheet.tsx", takes: "tallest={RESET_ASKED}", boxes: 1 },
  { file: "src/components/settings/delete-account.tsx", takes: "tallest", boxes: 2 },
  { file: "src/components/feedback/check-in-form.tsx", takes: "tallest", boxes: 1 },
  { file: "src/components/feedback/report-form.tsx", takes: "tallest", boxes: 1 },
  { file: "src/components/social/friend-wishlist-have.tsx", takes: "tallest", boxes: 1 },
  { file: "src/components/decks/role-cards-sheet.tsx", takes: "tallest", boxes: 1 },
  { file: "src/components/decks/guided/guided-ready-v2.tsx", takes: "tallest", boxes: 1 },
  { file: "src/components/decks/pass-sheet.tsx", takes: "tallest", boxes: 2 },
  { file: "src/components/decks/copy-chooser-dialog.tsx", takes: "useTallest(dialogRef, true)", boxes: 1 },
  { file: "src/components/decks/copy-chooser-dialog.tsx", takes: "min-h-[min(var(--sheet-min,0px),", boxes: 1 },
  { file: "src/components/collection/collection-export-dialog.tsx", takes: "useTallest(", boxes: 2 },
  { file: "src/components/collection/collection-export-dialog.tsx", takes: "min-h-[min(var(--sheet-min,0px),", boxes: 2 },
];

/** How a file's sheet shells take `tallest`, as written; `SheetFrame` handing its own on is not a sheet that asks. */
function tallestShells(file: string, text: string): string[] {
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const found: string[] = [];
  const visit = (n: ts.Node) => {
    if (ts.isJsxAttribute(n) && n.name.getText() === "tallest" && /^(ModalChrome|SheetFrame|SocialModal)$/.test(n.parent.parent.tagName.getText()) && n.getText() !== "tallest={tallest}") found.push(n.getText());
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return found;
}

describe("a short sheet that swaps one state keeps its tallest", () => {
  it("every sheet named here still does", () => {
    expect(missingNamedFiles("sheet-height", "TALLEST", TALLEST.map((t) => t.file))).toEqual([]);
    for (const { file, takes, boxes } of TALLEST) {
      const text = readFileSync(join(process.cwd(), file), "utf8");
      const got = takes.startsWith("tallest") ? tallestShells(file, text) : text.split(takes).slice(1).map(() => takes);
      expect({ file, got }).toEqual({ file, got: Array.from({ length: boxes }, () => takes) });
    }
  });
});

describe("a sheet whose content can change holds one height", () => {
  it("every sheet named here still does", () => {
    expect(missingNamedFiles("sheet-height", "HELD", HELD.map((h) => h.file))).toEqual([]);
    expect(HELD.map((h) => heldFailure(h)).filter(Boolean)).toEqual([]);
  });

  it("a filter's phone sheet holds when it can be searched, and the cart's always does", () => {
    const read = (f: string) => readFileSync(join(process.cwd(), f), "utf8");
    expect(read("src/components/ui/filter-panel.tsx")).toContain("${searchable ? `${HELD_PHONE} ${HELD_NARROW}` :");
    // One frame for every width under 1000px, so its height carries no `md:` half.
    expect(read("src/components/decks/cart/cart-filter-sheet.tsx")).toContain("flex h-[calc(var(--vv-h,100dvh)-52px)] flex-col");
  });

  it("the held heights are 760 and 640, never past 85dvh, and 52px under the top on a phone", () => {
    expect(HELD_WIDE).toBe("md:h-[min(760px,85dvh)]");
    expect(HELD_NARROW).toBe("md:h-[min(640px,85dvh)]");
    expect(HELD_PHONE).toBe("max-md:h-[calc(var(--vv-h,100dvh)-52px)]");
  });

  it("names a shell without the prop, a conditional one, and a box that sizes to its content", () => {
    const shell: Held = { name: "f", file: "f.tsx", tag: "ModalChrome", by: "hold" };
    expect(heldFailure(shell, "<ModalChrome title={t} hold>x</ModalChrome>")).toBeNull();
    expect(heldFailure(shell, "<ModalChrome title={t} fit>x</ModalChrome>")).toContain("does not take a bare `hold`");
    expect(heldFailure(shell, "<ModalChrome title={t} hold={open}>x</ModalChrome>")).toContain("does not take a bare `hold`");
    const one: Held = { name: "f", file: "f.tsx", tag: "Shell", by: "hold", within: "Picker" };
    const file = (picker: string) => `function Confirm() { return <Shell>x</Shell>; } function Picker() { return ${picker}; }`;
    expect(heldFailure(one, file("<Shell hold>x</Shell>"))).toBeNull();
    expect(heldFailure(one, file("<Shell>x</Shell>"))).toContain("does not take a bare `hold`");
    const box: Held = { name: "f", file: "f.tsx", tag: "dialog", by: "HELD_WIDE" };
    expect(heldFailure(box, '<div role="dialog" className={`flex ${HELD_WIDE}`} />')).toBeNull();
    expect(heldFailure(box, '<div role="dialog" className="flex md:h-auto md:max-h-[88dvh]" />')).toContain("does not take HELD_WIDE");
    for (const own of ["md:max-h-[50dvh]", "md:h-[500px]", "md:min-h-[90dvh]"])
      expect(heldFailure(box, `<div role="dialog" className={\`flex \${HELD_WIDE} ${own}\`} />`)).toContain("its own md: height");
  });
});
