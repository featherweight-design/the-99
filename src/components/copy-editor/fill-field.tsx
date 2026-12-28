"use client";
// The editor's text field. `{name}` fill-ins are chips: they drag to move, and Backspace, Delete or the chip's ✕ removes
// one, so a field built from a textarea would not do. The value is the plain string the copy sheet takes
// (`Last active {ago}`); the DOM is built from it on mount and edited in place after that.
import { useCallback, useEffect, useImperativeHandle, useRef, type Ref } from "react";

const CHIP = "data-fill";
const REMOVE = "data-fill-remove";

/** The field's insert engine, for a control that lists a line's unused fill-ins (`unusedFills`). */
export type FillFieldHandle = { insertFill: (name: string) => void };

function chip(name: string, removeLabel: (name: string) => string): HTMLSpanElement {
  const el = document.createElement("span");
  el.setAttribute(CHIP, name);
  el.contentEditable = "false";
  el.draggable = true;
  el.textContent = `⠿ ${name}`;
  el.className =
    "mx-[1px] inline-flex items-center gap-[2px] cursor-grab rounded-[6px] border border-[color:color-mix(in_srgb,var(--accent)_55%,transparent)] bg-[color:color-mix(in_srgb,var(--accent)_16%,transparent)] pl-[6px] font-[family-name:var(--font-mono)] text-[12px] text-[color:var(--accent-text)]";
  // The drawn ✕ is a 16px circle; an invisible box around it takes the press (36px on a phone, so a tap there never starts
  // a drag; 24px on desktop, the WCAG 2.2 minimum). It is a Tab stop: Enter or Space removes the chip.
  const x = document.createElement("button");
  x.type = "button";
  x.setAttribute(REMOVE, "");
  x.setAttribute("aria-label", removeLabel(name));
  x.className =
    "relative mx-[3px] flex h-[16px] w-[16px] flex-none items-center justify-center rounded-full text-[color:var(--accent-text)] before:absolute before:-inset-[10px] before:content-[''] md:before:-inset-[4px] md:hover:bg-[color:color-mix(in_srgb,var(--accent)_55%,transparent)]";
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("width", "10");
  svg.setAttribute("height", "10");
  svg.setAttribute("viewBox", "0 0 10 10");
  svg.setAttribute("aria-hidden", "true");
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("d", "M2 2l6 6M8 2l-6 6");
  path.setAttribute("stroke", "currentColor");
  path.setAttribute("stroke-width", "1.5");
  path.setAttribute("stroke-linecap", "round");
  svg.append(path);
  x.append(svg);
  el.append(x);
  return el;
}

function build(host: HTMLElement, value: string, removeLabel: (name: string) => string) {
  host.replaceChildren();
  for (const part of value.split(/(\{[^{}]+\})/)) {
    if (!part) continue;
    const hole = /^\{([^{}]+)\}$/.exec(part);
    host.append(hole ? chip(hole[1], removeLabel) : document.createTextNode(part));
  }
}

export function serialize(host: HTMLElement): string {
  let out = "";
  host.childNodes.forEach((n) => {
    if (n.nodeType === Node.TEXT_NODE) out += (n as Text).data;
    // Some browsers type a line break as an element.
    else if (n instanceof HTMLBRElement) out += "\n";
    else if (n instanceof HTMLElement && n.hasAttribute(CHIP)) out += `{${n.getAttribute(CHIP)}}`;
  });
  return out.replace(/ /g, " ");
}

/** Types text at the caret, each run of line breaks as `enter`, or as a space where the line takes no break. Undo takes it back. */
function typeText(text: string, enter: string) {
  text.split(/[\r\n]+/).forEach((part, i) => {
    if (i > 0) {
      if (enter) for (let n = 0; n < enter.length; n++) document.execCommand("insertLineBreak");
      else document.execCommand("insertText", false, " ");
    }
    if (part) document.execCommand("insertText", false, part);
  });
}

/** The chip right before (Backspace) or after (Delete) a collapsed caret in the field, or null. */
export function chipAtCaret(host: HTMLElement, dir: "back" | "forward"): HTMLElement | null {
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0 || !sel.isCollapsed) return null;
  const { startContainer: c, startOffset: o } = sel.getRangeAt(0);
  if (!host.contains(c)) return null;
  let node: Node | null;
  if (c === host) node = host.childNodes[dir === "back" ? o - 1 : o] ?? null;
  else if (c.nodeType === Node.TEXT_NODE && c.parentNode === host) {
    const len = (c as Text).data.length;
    if (dir === "back" ? o > 0 : o < len) return null;
    node = dir === "back" ? c.previousSibling : c.nextSibling;
  } else return null;
  // A remove or an insert can leave empty text nodes between the caret and a chip; they hold nothing to delete.
  while (node && node.nodeType === Node.TEXT_NODE && (node as Text).data === "") node = dir === "back" ? node.previousSibling : node.nextSibling;
  return node instanceof HTMLElement && node.hasAttribute(CHIP) ? node : null;
}

/** Puts a chip for `name` at the caret when the caret is in the field, else at the end, and leaves the caret after it. */
export function insertChip(host: HTMLElement, name: string, removeLabel: (name: string) => string) {
  const el = chip(name, removeLabel);
  const sel = window.getSelection();
  const range = sel && sel.rangeCount > 0 && host.contains(sel.getRangeAt(0).startContainer) ? sel.getRangeAt(0) : null;
  if (range) {
    range.deleteContents();
    range.insertNode(el);
  } else host.append(el);
  const after = document.createRange();
  after.setStartAfter(el);
  after.collapse(true);
  sel?.removeAllRanges();
  sel?.addRange(after);
}

export function FillField({
  value,
  onChange,
  invalid,
  label,
  removeLabel,
  handle,
  onFillChange,
  enter = "",
}: {
  value: string;
  onChange: (next: string) => void;
  invalid: boolean;
  label: string;
  removeLabel: (name: string) => string;
  handle?: Ref<FillFieldHandle>;
  /** A fill-in left or entered the field, for the editor's polite announcement. */
  onFillChange?: (name: string, how: "removed" | "inserted") => void;
  /** The line break Enter types (`enterBreak`); empty where the line takes none. */
  enter?: string;
}) {
  const host = useRef<HTMLDivElement>(null);
  // Where the caret last sat in the field, so an insert button reached by Tab still puts the chip there.
  const caret = useRef<Range | null>(null);

  useEffect(() => {
    const save = () => {
      const sel = window.getSelection();
      if (host.current && sel && sel.rangeCount > 0 && host.current.contains(sel.getRangeAt(0).startContainer)) caret.current = sel.getRangeAt(0).cloneRange();
    };
    document.addEventListener("selectionchange", save);
    return () => document.removeEventListener("selectionchange", save);
  }, []);

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    build(el, value, removeLabel);
    // Mounted once per field: the parent keys it by row, and later values come from this field.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const commit = useCallback(() => {
    if (host.current) onChange(serialize(host.current));
  }, [onChange]);

  const remove = useCallback(
    (c: HTMLElement) => {
      const el = host.current;
      if (!el) return;
      const range = document.createRange();
      range.setStartBefore(c);
      range.collapse(true);
      const name = c.getAttribute(CHIP) ?? "";
      c.remove();
      el.focus();
      const sel = window.getSelection();
      sel?.removeAllRanges();
      sel?.addRange(range);
      commit();
      onFillChange?.(name, "removed");
    },
    [commit, onFillChange],
  );

  useImperativeHandle(
    handle,
    () => ({
      insertFill: (name: string) => {
        const el = host.current;
        if (!el) return;
        // Back into the field (the phone keyboard stays up), at the caret it last had, then the chip goes there.
        el.focus();
        // A copy, so the edit below never mutates the saved Range; collapsed to its end, so a selection is never replaced.
        // No caret ever placed (focus alone puts it at the start): the end.
        const sel = window.getSelection();
        const saved = caret.current;
        let at: Range;
        if (saved && el.contains(saved.startContainer)) at = saved.cloneRange();
        else {
          at = document.createRange();
          at.selectNodeContents(el);
        }
        at.collapse(false);
        sel?.removeAllRanges();
        sel?.addRange(at);
        insertChip(el, name, removeLabel);
        commit();
        onFillChange?.(name, "inserted");
      },
    }),
    [commit, removeLabel, onFillChange],
  );

  return (
    <div
      ref={host}
      role="textbox"
      aria-multiline={enter !== ""}
      aria-label={label}
      aria-invalid={invalid}
      contentEditable
      suppressContentEditableWarning
      spellCheck
      onInput={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter" && !e.nativeEvent.isComposing && e.target === e.currentTarget) {
          e.preventDefault();
          if (enter) typeText("\n", enter);
          return;
        }
        if (e.key !== "Backspace" && e.key !== "Delete") return;
        const c = host.current && chipAtCaret(host.current, e.key === "Backspace" ? "back" : "forward");
        if (!c) return;
        e.preventDefault();
        remove(c);
      }}
      onMouseDown={(e) => {
        // A press on the ✕ must not move the caret into the chip or start a drag; the click below removes it.
        if ((e.target as HTMLElement).closest(`[${REMOVE}]`)) e.preventDefault();
      }}
      onClick={(e) => {
        // On click, not mousedown, so a screen reader's activation (a click with no mousedown) removes the chip too.
        const c = (e.target as HTMLElement).closest(`[${REMOVE}]`)?.closest(`[${CHIP}]`);
        if (!(c instanceof HTMLElement)) return;
        e.preventDefault();
        remove(c);
      }}
      onBeforeInput={(e) => {
        if ((e.nativeEvent as InputEvent).inputType === "insertParagraph" || (e.nativeEvent as InputEvent).inputType === "insertLineBreak") e.preventDefault();
      }}
      onPaste={(e) => {
        e.preventDefault();
        typeText(e.clipboardData.getData("text/plain"), enter);
      }}
      className={`min-h-[44px] w-full whitespace-pre-wrap break-words rounded-[10px] border bg-[color:var(--surface)] px-3 py-[10px] text-[15px] leading-[1.45] text-[color:var(--fg)] outline-none focus:ring-2 ${
        invalid ? "border-[color:var(--danger)] focus:ring-[color:var(--danger)]" : "border-[color:var(--border-strong)] focus:ring-[color:var(--accent)]"
      }`}
    />
  );
}
