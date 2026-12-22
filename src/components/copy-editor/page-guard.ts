// Keeps the page still under the copy editor, so whatever is open (a sheet, a menu, a popover) is still open when a line in
// it is pressed. A menu closes on a press outside it, on losing focus, on Escape and on a scroll it did not make; each of
// those would come from the editor's own door, field or tray. One set of capture listeners on `window`, installed with the
// provider: earlier than any menu's, which only listen while the menu is open.
//  - A press on the editor's own chrome never reaches the page's outside-press listeners, and focus going into the chrome is
//    not a blur to the page. True with the mode off too: the door is pressed then.
//  - While the mode is on, a press on the page is the editor's alone: no control, drag or outside press sees it.
import { OVERLAY_ATTR } from "./scan";

const CHROME = `[${OVERLAY_ATTR}], [data-copy-door]`;

export const inChrome = (t: EventTarget | null) => t instanceof Element && t.closest(CHROME) !== null;

/** A field that saves what was typed when focus leaves it, unless its blur is what closes a menu (it sits in one, or opened it). */
function savesOnBlur(t: EventTarget | null): boolean {
  if (!(t instanceof Element) || !t.matches("input, textarea, [contenteditable]")) return false;
  return !t.matches('[aria-expanded="true"]') && t.closest('[role="menu"], [role="listbox"], [role="dialog"]:not([aria-modal="true"])') === null;
}

/** What the mode does with the page's input while it is on. */
export type PageHold = {
  /** A press on the page, at a viewport point. */
  press: (x: number, y: number, touch: boolean) => void;
  /** A key, wherever focus sits. True when the editor took it and nothing else may see it. */
  key: (e: KeyboardEvent) => boolean;
};

let hold: PageHold | null = null;

/** Turns the hold on; the returned function turns it off. */
export function holdPage(next: PageHold): () => void {
  hold = next;
  return () => {
    if (hold === next) hold = null;
  };
}

/** A finger that travels further than this is scrolling, not pressing. */
const SLOP = 10;
/** The click a browser sends after a press already taken from its pointer events lands within this. */
const ECHO_MS = 400;

export function installPageGuard(): () => void {
  // A browser sends no click for a press on an unavailable (native `disabled`) control, so that press is read from its pointer events.
  let down: { id: number; x: number; y: number } | null = null;
  let echoUntil = 0;

  const onDown = (e: Event) => {
    if (inChrome(e.target)) {
      // The chrome uses no pointerdown of its own. It does use mousedown (`chromeEvents` holds that one back).
      if (e.type !== "mousedown") e.stopImmediatePropagation();
      return;
    }
    if (!hold) return;
    e.stopImmediatePropagation();
    // Focus stays where the page has it: a menu that closes on blur stays open.
    if (e.type === "mousedown") e.preventDefault();
    if (e.type !== "pointerdown") return;
    const p = e as PointerEvent;
    const off = p.button === 0 && p.target instanceof Element && p.target.closest(":disabled") !== null;
    down = off ? { id: p.pointerId, x: p.clientX, y: p.clientY } : null;
  };
  const onUp = (e: Event) => {
    if (!hold || inChrome(e.target)) return;
    e.stopImmediatePropagation();
    if (e.type !== "pointerup") return;
    const p = e as PointerEvent;
    const from = down;
    down = null;
    if (!from || from.id !== p.pointerId || Math.hypot(p.clientX - from.x, p.clientY - from.y) > SLOP) return;
    echoUntil = performance.now() + ECHO_MS;
    hold.press(p.clientX, p.clientY, p.pointerType === "touch");
  };
  const onCancel = () => {
    down = null;
  };
  const onClick = (e: MouseEvent) => {
    if (!hold) return;
    const echo = performance.now() < echoUntil;
    // The echo can land on the editor that press just opened, whose scrim would close it.
    if (!echo && inChrome(e.target)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (echo) echoUntil = 0;
    else hold.press(e.clientX, e.clientY, (e as PointerEvent).pointerType === "touch");
  };
  const onBlur = (e: FocusEvent) => {
    if (inChrome(e.relatedTarget) && !inChrome(e.target) && !savesOnBlur(e.target)) e.stopImmediatePropagation();
  };
  const onScroll = (e: Event) => {
    if (inChrome(e.target)) e.stopImmediatePropagation();
  };
  const onKey = (e: KeyboardEvent) => {
    if (!hold?.key(e)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
  };

  // Not touchstart or touchend: no menu closes on them, and a sheet's scroll lock reads where a drag began from touchstart.
  const listeners: [string, (e: never) => void][] = [
    ["pointerdown", onDown],
    ["mousedown", onDown],
    ["pointerup", onUp],
    ["mouseup", onUp],
    ["pointercancel", onCancel],
    ["click", onClick],
    ["focusout", onBlur],
    ["scroll", onScroll],
    ["keydown", onKey],
  ];
  for (const [type, fn] of listeners) window.addEventListener(type, fn as EventListener, { capture: true });
  return () => {
    for (const [type, fn] of listeners) window.removeEventListener(type, fn as EventListener, { capture: true });
  };
}

const stop = (e: { stopPropagation: () => void; nativeEvent: Event }) => {
  e.stopPropagation();
  e.nativeEvent.stopImmediatePropagation();
};

/**
 * Spread on the root of any editor chrome: its mousedown and its typing end there, after its own handlers and before the
 * page's. Only its text fields take focus from a pointer: a press on anything else would blur the page's menu to nowhere.
 */
export const chromeEvents = {
  onMouseDown: (e: React.MouseEvent) => {
    if (!(e.target as Element).closest('[contenteditable="true"], input')) e.preventDefault();
    stop(e);
  },
  onKeyDown: (e: React.KeyboardEvent) => {
    // The notice closes on Escape from its own document listener.
    if (e.key !== "Escape") stop(e);
  },
};

/** The door takes no focus from a pointer: a menu that closes when focus leaves it is still open once the mode is on. */
export const doorEvents = {
  onMouseDown: (e: React.MouseEvent) => {
    e.preventDefault();
    stop(e);
  },
};
