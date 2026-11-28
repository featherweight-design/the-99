// Finds the copy on the page. Walks the DOM once for text the editor knows (`matchText` against the rows), keeps a
// live Range per hit, and measures each Range on demand. Nothing is written to the page: no attribute, no class.
import { matchText, type Match, type RowIndex } from "../../lib/copy-editor/match";

/** The overlay's own nodes carry this attribute and are never scanned, targeted or clicked through. */
export const OVERLAY_ATTR = "data-copy-editor";

/** Longer text than this is not one copy line; a container is not tried as a whole. */
const MAX_LINE = 300;

const SKIP_TAGS = new Set(["SCRIPT", "STYLE", "NOSCRIPT", "TEXTAREA", "INPUT", "SELECT", "OPTION", "TEMPLATE", "TITLE"]);

export type Entry = {
  id: number;
  range: Range;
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

function skipped(el: Element): boolean {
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

/** Every piece of visible text on the page that is a known copy row. */
export function scanPage(index: RowIndex, root: Element = document.body): Entry[] {
  const out: Entry[] = [];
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
    out.push({ id: out.length, range, matches, visible, readOnly: matches[0].row.readOnly, clips: clipsOf(host) });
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
    if (skipped(el) || !shown(el)) return;
    const nodes = [...el.childNodes];
    const direct = nodes.filter((n) => n.nodeType === Node.TEXT_NODE && squash((n as Text).data) !== "");
    if (direct.length > 0) {
      const whole = squash(el.textContent ?? "");
      if (whole.length <= MAX_LINE) {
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
