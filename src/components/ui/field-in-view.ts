// A focused text field stays fully visible inside a dialog's scroller while the phone keyboard opens.
//
// `useVisualViewportFrame` (visual-viewport.ts) makes a sheet fit the window the keyboard leaves, but the sheet's body
// is a scroller, and the browser scrolls the focused field into view BEFORE the keyboard has shrunk the window. Once
// the window shrinks the sheet's body gets shorter, the field that was at its foot now sits under the body's lower
// edge (the footer, or the keyboard itself), and nothing scrolls it back. This watches a focused field and, on focus
// and on every visual-viewport resize while it stays focused, nudges the nearest scroller just far enough to show it.
//
// One listener for every dialog and sheet, so a new shell with a field needs nothing of its own. Only a scroller's
// `scrollTop` moves: `scrollIntoView` would move every ancestor, and the page behind a dialog must stay put.

/** Space kept between a field and the edge it is nudged from, in px. */
export const FIELD_MARGIN = 16;

const TEXT_TYPES = new Set(["", "text", "search", "email", "url", "tel", "password", "number"]);

/** True for the elements a keyboard opens for. */
export function isTextField(el: Element | null): el is HTMLElement {
  if (!el) return false;
  if (el instanceof HTMLTextAreaElement) return !el.readOnly;
  if (el instanceof HTMLInputElement) return TEXT_TYPES.has(el.type) && !el.readOnly;
  return el instanceof HTMLElement && el.isContentEditable === true;
}

/** The nearest ancestor that scrolls vertically and has something to scroll, stopping at the dialog or sheet frame. */
export function scrollerOf(field: HTMLElement): HTMLElement | null {
  const frame = field.closest<HTMLElement>('[role="dialog"], [data-sheet-frame]');
  if (!frame) return null;
  for (let el = field.parentElement; el; el = el.parentElement) {
    const { overflowY } = getComputedStyle(el);
    if ((overflowY === "auto" || overflowY === "scroll") && el.scrollHeight > el.clientHeight) return el;
    if (el === frame) break;
  }
  return null;
}

/**
 * Scrolls `field`'s scroller so the field sits inside the part of the scroller that is on screen: its own box, cut at
 * the visual viewport's lower edge. Returns whether it moved anything.
 */
export function nudgeFieldIntoView(field: HTMLElement, win: Window = window): boolean {
  const scroller = scrollerOf(field);
  if (!scroller) return false;
  const box = scroller.getBoundingClientRect();
  const vv = win.visualViewport;
  const top = Math.max(box.top, vv ? vv.offsetTop : 0);
  const bottom = Math.min(box.bottom, vv ? vv.offsetTop + vv.height : win.innerHeight);
  const rect = field.getBoundingClientRect();
  let delta = 0;
  if (rect.bottom > bottom - FIELD_MARGIN) delta = rect.bottom - (bottom - FIELD_MARGIN);
  if (rect.top - delta < top + FIELD_MARGIN) delta = rect.top - (top + FIELD_MARGIN);
  if (Math.abs(delta) < 1) return false;
  scroller.scrollTop += delta;
  return true;
}

/**
 * Starts watching `doc` for a field gaining focus; returns the stop function. While a field stays focused each
 * visual-viewport resize or scroll, and each resize of its dialog (the keyboard opening, a suggestion bar appearing),
 * nudges it again.
 */
export function watchFocusedFields(doc: Document = document): () => void {
  const win = doc.defaultView ?? window;
  const vv = win.visualViewport;
  let stopFollow: (() => void) | null = null;
  const onFocusIn = (e: FocusEvent) => {
    const field = e.target instanceof Element ? e.target : null;
    if (!isTextField(field)) return;
    stopFollow?.();
    const run = () => {
      if (doc.activeElement === field) nudgeFieldIntoView(field, win);
    };
    run();
    const frame = win.requestAnimationFrame(run);
    vv?.addEventListener("resize", run);
    vv?.addEventListener("scroll", run);
    // The frame follows the visual viewport a render AFTER its resize event, so the dialog shrinking is what tells the
    // field it is now under an edge.
    const dialog = field.closest("[role=\"dialog\"]");
    const observer = dialog && typeof win.ResizeObserver === "function" ? new win.ResizeObserver(run) : null;
    if (dialog) observer?.observe(dialog);
    stopFollow = () => {
      observer?.disconnect();
      win.cancelAnimationFrame(frame);
      vv?.removeEventListener("resize", run);
      vv?.removeEventListener("scroll", run);
      stopFollow = null;
    };
  };
  const onFocusOut = () => stopFollow?.();
  doc.addEventListener("focusin", onFocusIn);
  doc.addEventListener("focusout", onFocusOut);
  return () => {
    doc.removeEventListener("focusin", onFocusIn);
    doc.removeEventListener("focusout", onFocusOut);
    stopFollow?.();
  };
}
