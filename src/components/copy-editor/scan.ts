// Finds the copy on the page. Walks the DOM once for text the editor knows (`matchText` against the rows), keeps a
// live Range per hit, and measures each Range on demand. Nothing is written to the page: no attribute, no class.
import { MAX_TEXT } from "../../lib/copy-editor/submission";
import { matchText, type Match, type RowIndex } from "../../lib/copy-editor/match";

/** The overlay's own nodes carry this attribute and are never scanned, targeted or clicked through. */
export const OVERLAY_ATTR = "data-copy-editor";

const SKIP_TAGS = new Set(["SCRIPT", "STYLE", "NOSCRIPT", "TEXTAREA", "INPUT", "SELECT", "OPTION", "TEMPLATE", "TITLE"]);

export type Entry = {
  id: number;
  range: Range;
  /** The element that draws the text (the field itself for a placeholder). */
  host: Element;
  matches: Match[];
  /** The text the page shows for this entry when it is not the range's own text: a field's placeholder (the range selects the field). */
  visible: string | null;
  /** The first match decides it: a row with a `readOnly` reason cannot be edited. */
  readOnly: string;
  /** The ancestors (host included) whose overflow clips what the range draws. */
  clips: Element[];
};

export type Box = { x: number; y: number; w: number; h: number };
export type Placed = { entry: Entry; box: Box; clipped: boolean };

const squash = (s: string) => s.replace(/\s+/g, " ").trim();

function skipped(el: Element, heldPage: boolean): boolean {
  if (heldPage && el.hasAttribute("inert")) return true;
  if (SKIP_TAGS.has(el.tagName) || el.hasAttribute(OVERLAY_ATTR)) return true;
  if (el.namespaceURI === "http://www.w3.org/2000/svg" && el.tagName !== "svg") return true;
  return false;
}

function clipsOf(el: Element): Element[] {
  const out: Element[] = [];
  for (let e: Element | null = el; e && e !== document.body && e !== document.documentElement; e = e.parentElement) {
    const s = getComputedStyle(e);
    if (s.display === "contents") continue;
    if (/(hidden|clip|auto|scroll)/.test(s.overflowX + s.overflowY)) out.push(e);
  }
  return out;
}

function shown(el: Element): boolean {
  // A wrapper with no box of its own (`display: contents`) reads as not visible, yet its children draw.
  if (getComputedStyle(el).display === "contents") return true;
  const check = (el as Element & { checkVisibility?: (o?: object) => boolean }).checkVisibility;
  return check ? check.call(el, { visibilityProperty: true }) : true;
}

/**
 * An entry keeps its id across scans, so a rescan (a menu opening, a list filling in) does not move the target or the open
 * editor to another line. Keyed by the element, then by where in it the text sits.
 */
const ids = new WeakMap<Element, Map<string, number>>();
let nextId = 0;
function idOf(host: Element, range: Range, key: string): number {
  let own = ids.get(host);
  if (!own) ids.set(host, (own = new Map()));
  const at = `${range.startOffset}-${range.endOffset} ${key}`;
  let id = own.get(at);
  if (id === undefined) own.set(at, (id = nextId++));
  return id;
}

/** True while a modal is up and pressable: it holds the rest of the page `inert`, and that part has no line to press. */
const modalHoldsPage = () => [...document.querySelectorAll('[aria-modal="true"]')].some((m) => m.closest("[inert]") === null);

/** Every piece of visible text on the page that is a known copy row. Under a modal, only the modal's own. */
export function scanPage(index: RowIndex, root: Element = document.body): Entry[] {
  const out: Entry[] = [];
  const heldPage = modalHoldsPage();
  const seen = new Map<string, Match[]>();
  const find = (text: string): Match[] => {
    let hit = seen.get(text);
    if (!hit) {
      hit = matchText(index, text);
      seen.set(text, hit);
    }
    return hit;
  };
  const add = (range: Range, matches: Match[], host: Element, visible: string | null = null) => {
    out.push({ id: idOf(host, range, matches[0].row.key), range, host, matches, visible, readOnly: matches[0].row.readOnly, clips: clipsOf(host) });
  };

  // A field draws its placeholder only while it is empty. The placeholder is an attribute, not a text node, so the field itself is the
  // outline: the range selects it, and the entry carries the placeholder as the text the page shows.
  const visitField = (el: Element) => {
    const placeholder = squash(el.getAttribute("placeholder") ?? "");
    if (placeholder === "" || (el as HTMLInputElement | HTMLTextAreaElement).value !== "" || !shown(el)) return;
    const matches = find(placeholder);
    if (matches.length === 0) return;
    const range = document.createRange();
    range.selectNode(el);
    add(range, matches, el, placeholder);
  };

  const visit = (el: Element) => {
    if ((el.tagName === "INPUT" || el.tagName === "TEXTAREA") && !el.hasAttribute(OVERLAY_ATTR)) return visitField(el);
    if (skipped(el, heldPage) || !shown(el)) return;
    const nodes = [...el.childNodes];
    const direct = nodes.filter((n) => n.nodeType === Node.TEXT_NODE && squash((n as Text).data) !== "");
    if (direct.length > 0) {
      // Longer than the longest line that can be edited is a container, not a line, and is not tried as a whole.
      const whole = squash(el.textContent ?? "");
      if (whole.length <= MAX_TEXT) {
        const matches = find(whole);
        if (matches.length > 0) {
          const range = document.createRange();
          range.selectNodeContents(el);
          // An element mixing text with child elements (a bold lead plus a body) whose whole text is only a template fit may be
          // several rows side by side: outline the parts too. The whole stays, and the smaller outline under the press wins.
          if (matches[0].how === "pattern" && nodes.some((n) => n.nodeType === Node.ELEMENT_NODE)) visitChildren(el, nodes);
          add(range, matches, el);
          return;
        }
      }
    }
    visitChildren(el, nodes);
  };
  const visitChildren = (el: Element, nodes: ChildNode[]) => {
    for (const n of nodes) {
      if (n.nodeType === Node.ELEMENT_NODE) visit(n as Element);
      else if (n.nodeType === Node.TEXT_NODE) {
        const text = squash((n as Text).data);
        const matches = text ? find(text) : [];
        if (matches.length > 0) {
          const range = document.createRange();
          range.selectNode(n);
          add(range, matches, el);
        }
      }
    }
  };
  visit(root);
  return out;
}

/** Where an entry draws now, in viewport pixels, or null when nothing of it shows (scrolled out of a clip, zero size). */
export function place(entry: Entry): Placed | null {
  const r = entry.range.getBoundingClientRect();
  if (r.width < 1 || r.height < 1) return null;
  let left = r.left;
  let top = r.top;
  let right = r.right;
  let bottom = r.bottom;
  for (const c of entry.clips) {
    const b = c.getBoundingClientRect();
    left = Math.max(left, b.left);
    top = Math.max(top, b.top);
    right = Math.min(right, b.right);
    bottom = Math.min(bottom, b.bottom);
  }
  if (right - left < 1 || bottom - top < 1) return null;
  const clipped = left > r.left + 1 || top > r.top + 1 || right < r.right - 1 || bottom < r.bottom - 1;
  return { entry, box: { x: left, y: top, w: right - left, h: bottom - top }, clipped };
}

const OPAQUE = 0.5;
/** Whether an element's own fill hides what is under it. */
function covers(el: Element): boolean {
  const c = getComputedStyle(el).backgroundColor;
  if (c === "" || c === "transparent") return false;
  const alpha = /^rgba\((?:[^,]+,){3}\s*([\d.]+)\)$/.exec(c)?.[1] ?? /\/\s*([\d.]+)\)$/.exec(c)?.[1];
  return alpha === undefined || Number(alpha) >= OPAQUE;
}

/**
 * Whether an entry's text is what the page shows at a point, not something under an open menu, a popover or a sticky head.
 * Reads the stack from the top: the text's own tree reached before any filled element means it is on top. A clear element over
 * the text (a card's stretched link) does not hide it.
 */
export function onTop(entry: Entry, x: number, y: number): boolean {
  // Text that takes no pointer is never in the stack, so nothing can be said about it.
  if (!document.elementsFromPoint || getComputedStyle(entry.host).pointerEvents === "none") return true;
  for (const el of document.elementsFromPoint(x, y)) {
    if (el.closest(`[${OVERLAY_ATTR}]`)) continue;
    if (el.contains(entry.host) || entry.host.contains(el)) return true;
    if (covers(el)) return false;
  }
  return true;
}

/** Whether most of a placed entry is on top, read at the middle and both ends of its middle line: a line half under a menu gets no outline over it. */
export function mostlyOnTop({ entry, box }: Placed): boolean {
  const y = box.y + box.h / 2;
  return [box.x + box.w / 2, box.x + Math.min(4, box.w / 2), box.x + box.w - Math.min(4, box.w / 2)].filter((x) => onTop(entry, x, y)).length >= 2;
}

/** The placed entry under a point: of those that contain it, the smallest, so a word inside a paragraph wins. */
export function entryAt(placed: Placed[], x: number, y: number): Placed | null {
  let best: Placed | null = null;
  for (const p of placed) {
    const { box } = p;
    if (x < box.x - 2 || x > box.x + box.w + 2 || y < box.y - 2 || y > box.y + box.h + 2) continue;
    if (!best || box.w * box.h < best.box.w * best.box.h) best = p;
  }
  return best;
}
