// What closing the editor does to words typed and not yet added: every way out keeps them but Cancel, Add and Remove edit.
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { copyEditorCopy } from "../../lib/copy/copy-editor";
import { readDrafts, type Edit } from "../../lib/copy-editor/edits";
import type { EditorRow } from "../../lib/copy-editor/rows";
import { Editor } from "./editor";

const t = copyEditorCopy.editor;
const row: EditorRow = { key: "src/lib/copy/a.ts#line", kind: "text", text: "Zork one.", placeholders: [], context: "", readOnly: "" };
const open = (edits: Edit[] = []) => {
  const onSave = vi.fn();
  const onClose = vi.fn();
  render(<Editor rows={[row]} matches={[{ row, how: "exact" }]} box={{ x: 0, y: 0, w: 10, h: 10 }} edits={edits} onSave={onSave} onClose={onClose} />);
  return { onSave, onClose, field: screen.getByRole("textbox") };
};
const type = (field: HTMLElement, text: string) => {
  field.textContent = text;
  fireEvent.input(field);
};

beforeEach(() => window.localStorage.clear());
afterEach(cleanup);

describe("unsaved words", () => {
  it("come back when the line is reopened after ✕ or Escape", () => {
    const first = open();
    type(first.field, "Plinth.");
    fireEvent.click(screen.getByRole("button", { name: t.close }));
    expect(first.onClose).toHaveBeenCalled();
    cleanup();

    const second = open();
    expect(second.field).toHaveTextContent("Plinth.");
    expect(screen.getByRole("button", { name: t.add })).toBeEnabled();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(second.onClose).toHaveBeenCalled();
    cleanup();
    expect(open().field).toHaveTextContent("Plinth.");
  });

  it("win over the edit already added, which they changed", () => {
    const added = [{ key: row.key, from: row.text, to: "Zork two." }];
    type(open(added).field, "Zork three.");
    cleanup();
    expect(open(added).field).toHaveTextContent("Zork three.");
  });

  it("are let go by Cancel, by Add, by Remove edit and by typing today's words back", () => {
    const { field } = open();
    type(field, "Plinth.");
    fireEvent.click(screen.getByRole("button", { name: t.cancel }));
    expect(readDrafts()).toEqual({});
    cleanup();

    const adding = open();
    type(adding.field, "Plinth.");
    fireEvent.click(screen.getByRole("button", { name: t.add }));
    expect(adding.onSave).toHaveBeenCalledWith([{ key: row.key, from: row.text, to: "Plinth." }], []);
    expect(readDrafts()).toEqual({});
    cleanup();

    type(open([{ key: row.key, from: row.text, to: "Zork two." }]).field, "Plinth.");
    fireEvent.click(screen.getByRole("button", { name: t.remove }));
    expect(readDrafts()).toEqual({});
    cleanup();

    const back = open();
    type(back.field, "Plinth.");
    type(back.field, row.text);
    expect(readDrafts()).toEqual({});
  });
});
