import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";
import { missingNamedFiles } from "../../../scripts/lib/named-files.mjs";
import { FLOOR_DESKTOP, FLOOR_PHONE, HELD_NARROW, HELD_PHONE, HELD_WIDE } from "./held-height";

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
  { name: "ChangeDeck sheet (phone)", file: "src/components/rule-zero/change-deck.tsx", tag: "Sheet", by: "hold" },
  { name: "ConfirmSheet (after a trade)", file: "src/components/social/trade-confirm.tsx", tag: "ModalChrome", by: "hold" },
  { name: "TradeSheet", file: "src/components/social/trade-sheet.tsx", tag: "ModalChrome", by: "stand" },
  { name: "JumpSheet (phone)", file: "src/components/announcements/jump-sheet.tsx", tag: "ModalChrome", by: "hold" },
  { name: "SignaturePicker", file: "src/components/social/signature-picker.tsx", tag: "SocialModal", by: "steady" },
  { name: "SeatPicker (phone)", file: "src/components/decks/seat-picker.tsx", tag: "Sheet", by: "hold" },
  { name: "DeckSheet and GamesFilterSheet (phone)", file: "src/components/decks/games-filter-controls.tsx", tag: "Sheet", by: "hold" },
  { name: "LinkPicker", file: "src/components/decks/precons/precon-link-dialogs.tsx", tag: "Shell", by: "hold", within: "LinkPicker" },
  { name: "PartnerSheet (searched)", file: "src/components/decks/partner-sheet.tsx", tag: "SocialModal", by: "steady", within: "SearchedPartners" },
  { name: "GotItConfirm", file: "src/components/decks/got-it-confirm.tsx", tag: "dialog", by: "HELD_NARROW", phone: true },
  { name: "AllLines (copy editor)", file: "src/components/copy-editor/all-lines.tsx", tag: "dialog", by: "HELD_NARROW", phone: true },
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
  { file: "src/components/decks/copy-chooser-dialog.tsx", takes: "min-h-[min(max(360px,var(--sheet-min,0px)),", boxes: 1 },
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

// M1 to M4 (Hugh, 2026-12-22): no sheet stands under 360px. The shells take the minimum by default; a box drawn by hand
// names it. This reads every modal box in the app, so a new one cannot leave it out by accident.

/** Desktop, a question with two buttons or one field: its box takes the phone's minimum only (M3). */
const SMALL_BOXES = [
  "admin/confirm-frame.tsx",
  "collection/add-cards-sheet.tsx",
  "collection/confirm-modal.tsx",
  "collection/edit-copies-sheet.tsx",
  "collection/edit-copies-sheet.tsx",
  "collection/edit-toast-frame.tsx",
  "decks/folder-create-dialog.tsx",
  "decks/got-it-receipt.tsx",
  "ui/discard-question.tsx",
];
/** The same, asked of a shell with its `small` prop. */
const SMALL_SHELLS = ["admin/flyer-revoke-modal.tsx", "decks/precons/precon-link-dialogs.tsx", "decks/precons/precon-price.tsx", "rule-zero/close-table.tsx"];
/** Phone-only sheets: from `md` each is a menu or is not drawn. */
const PHONE_ONLY = ["decks/shelf-sheet.tsx", "sets/set-grid-view.tsx", "shell/account-menu.tsx"];
/** Boxes with no minimum in their classes, and why none is missing. */
const NO_MINIMUM: Record<string, string> = {
  "about/reference/creator-note.tsx": "its own set height, 660 and 700",
  "card-search/card-search.tsx": "full screen",
  "cards/card-modal.tsx": "its own set height",
  "collection/add-cards-sheet.tsx": "SHEET_PANEL_CLASS, full height",
  "collection/edit-copies-sheet.tsx": "SHEET_PANEL_CLASS, full height",
  "collection/collection-export-dialog.tsx": "a frame; its two boxes open at a measured 374 and up (TALLEST)",
  "collection/issue-inspector.tsx": "its own set height, 640",
  "collection/revert-confirm.tsx": "its own set height",
  "decks/export-dialog.tsx": "a frame; its phone box is 590 and its desktop box takes FLOOR_DESKTOP",
  "decks/pull-control.tsx": "a popover off its button",
  "decks/shelf-menu.tsx": "a popover off its button",
  "feed/feed-sheet.tsx": "full height",
  "landing/demo/demo-card-modal.tsx": "its own set height",
  "landing/demo/demo.tsx": "full screen",
  "release/release-takeover.tsx": "full screen",
  "social/friends-list.tsx": "a popover off its button",
  "tour/tour-card.tsx": "a callout beside what it names",
  "tracker/result.tsx": "full screen",
  "tracker/sheet.tsx": "full screen on a phone, half on a tablet and never under 380",
  "tracker/stack-guide.tsx": "full screen on a phone, over half on a tablet and never under 470",
  "tracker/whats-what.tsx": "an overlay on the table",
  "ui/set-list-sheet.tsx": "its own set height",
};

type Box = { file: string; phone: boolean; desktop: boolean; held: boolean };

/** Every `aria-modal` box in a file, with the minimum its classes carry. */
function modalBoxes(file: string, text: string): Box[] {
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const out: Box[] = [];
  const visit = (n: ts.Node) => {
    if (ts.isJsxOpeningElement(n) || ts.isJsxSelfClosingElement(n)) {
      const attr = (name: string) => n.attributes.properties.find((a): a is ts.JsxAttribute => ts.isJsxAttribute(a) && a.name.getText() === name)?.initializer?.getText() ?? "";
      if (attr("aria-modal")) {
        const c = attr("className");
        const both = /(?<![\w:-])min-h-\[min\(max\(360px,/.test(c);
        out.push({
          file,
          phone: both || c.includes("FLOOR_PHONE") || c.includes("max-md:min-h-[min(max(360px,"),
          desktop: both || c.includes("FLOOR_DESKTOP") || /["\s]md:min-h-\[min\(max\(360px,/.test(c),
          held: /HELD_(WIDE|NARROW)/.test(c),
        });
      }
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return out;
}

/** `file` once for each shell in it that takes `small`. */
function smallShells(file: string, text: string): string[] {
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const out: string[] = [];
  const visit = (n: ts.Node) => {
    if (ts.isJsxAttribute(n) && n.name.getText() === "small" && /^(ModalChrome|SheetFrame|Shell)$/.test(n.parent.parent.tagName.getText())) out.push(file);
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return out;
}

describe("no sheet stands under 360px", () => {
  const root = join(process.cwd(), "src/components");
  const files = (readdirSync(root, { recursive: true }) as string[]).filter((f) => f.endsWith(".tsx") && !f.includes(".test.")).sort();
  const texts = files.map((f) => [f, readFileSync(join(root, f), "utf8")] as const);
  const boxes = texts.filter(([, t]) => t.includes("aria-modal")).flatMap(([f, t]) => modalBoxes(f, t));

  it("every modal box takes the minimum, holds a height, or is named here with its reason", () => {
    const bare = boxes.filter((b) => !b.phone && !b.held).map((b) => b.file);
    expect([...new Set(bare)].sort()).toEqual(Object.keys(NO_MINIMUM).sort());
  });

  it("only a small question, or a sheet no desktop draws, leaves out the desktop's", () => {
    expect(boxes.filter((b) => b.phone && !b.desktop && !b.held).map((b) => b.file).sort()).toEqual([...SMALL_BOXES, ...PHONE_ONLY].sort());
    expect(texts.flatMap(([f, t]) => smallShells(f, t))).toEqual(SMALL_SHELLS);
  });

  it("is 360px, and never more than three quarters of the visible window", () => {
    expect(FLOOR_PHONE).toBe("max-md:min-h-[min(360px,calc(var(--vv-h,100dvh)*0.75))]");
    expect(FLOOR_DESKTOP).toBe("md:min-h-[min(360px,75dvh)]");
  });

  it("sees a box without it", () => {
    expect(modalBoxes("f.tsx", '<div role="dialog" aria-modal="true" className="flex max-h-[88dvh]" />')).toEqual([{ file: "f.tsx", phone: false, desktop: false, held: false }]);
    expect(modalBoxes("f.tsx", '<div aria-modal="true" className={`flex ${FLOOR_PHONE}`} />')).toEqual([{ file: "f.tsx", phone: true, desktop: false, held: false }]);
  });
});
