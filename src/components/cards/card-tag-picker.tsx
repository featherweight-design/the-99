"use client";

// The `[[` card-tag picker, shared (Notes, and every box that can name a card). It was inside Notes'
// one-line field; this is that logic and that dropdown lifted out so a textarea can use them without a
// second copy. The text rules (what opens the picker, what a pick writes, which `[[Name]]` count as
// tags) are `lib/decks/notes-field.ts`, unchanged.

import { captureClientError } from "../../lib/sentry/capture-client";
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import { CopyLines } from "../copy-lines";
import { COVERED_WITH_MAIN } from "../shell/covered-layer";
import { deckNotesCopy } from "../../lib/copy/deck-notes";
import { fieldCount, fieldText, insertOpenTag, taggedCount, insertPick, openTagAt, type Picked } from "../../lib/decks/notes-field";
import type { NoteCardHit } from "../../lib/decks/notes-store";
import { appScrolling, reveal } from "../../lib/ui/reveal";
import { LineShape, LoadingShapes } from "../ui/loading-shapes";
import { foldName, foldQuery } from "../../lib/cards/fold-name";

/** A card the surface holds, for the picker's local "In this deck" group. */
export type DeckCardOption = { oracleId: string; name: string; typeLine: string; imageUri: string | null };

type Option = { oracleId: string; name: string; meta: readonly string[]; group: "deck" | "any" };
/** The picker lookup's answer for ONE query; any other query reads as pending, so no effect has to reset it. */
type Answer = { query: string; status: "ok" | "refused"; rows: Option[] };

/** The picker's two groups show five rows each (the design table's `limits`). */
const GROUP_MAX = 5;
const REMOTE_MIN_LETTERS = 2;
const DEBOUNCE_MS = 150;
/**
 * The visible bottom raised past every shown bar pinned over the window's foot (`data-foot-bar`), walking up from
 * `bottom`: a bar counts only while its foot meets the floor so far (the tab bar, then a dock sitting on it), so a
 * sticky bar still in the page's flow above the foot is not over the list. A bar holding the field is not over it.
 */
function footFloor(bottom: number, field: Element): number {
  const bars = [...document.querySelectorAll("[data-foot-bar]")]
    .filter((b) => !b.contains(field) && getComputedStyle(b).display !== "none")
    .map((b) => b.getBoundingClientRect())
    .filter((r) => r.height > 0)
    .sort((a, b) => b.bottom - a.bottom);
  let floor = bottom;
  for (const r of bars) if (r.bottom >= floor - 2 && r.top < floor) floor = r.top;
  return floor;
}

/**
 * The visible band the field is centered in: the visual viewport's top to the foot floor, narrowed from below when
 * a short band would put the field's middle where its list (`LIST_ROOM_PX`, or the open list's measured extent where
 * taller) runs past the floor, so the field sits
 * as high as the list needs and no higher than the band's top.
 */
function centerBand(field: Element, list: Element | null, vv: VisualViewport | null): { top: number; bottom: number } {
  const top = vv ? vv.offsetTop : 0;
  const floor = footFloor(vv ? vv.offsetTop + vv.height : window.innerHeight, field);
  const box = field.getBoundingClientRect();
  const h = box.height;
  // The room the list takes under the field: its phone cap, or the list itself where it is taller (from `md` it has no cap).
  const room = Math.max(LIST_ROOM_PX, (list?.getBoundingClientRect().bottom ?? 0) - box.bottom);
  const mid = Math.max(top + h / 2, Math.min((top + floor) / 2, floor - room - h / 2));
  return { top, bottom: 2 * mid - top };
}

/** The room the open list needs under the field: its phone cap (`max-h-[220px]` on the list) and its 4px gap. */
const LIST_ROOM_PX = 224;

export type CardTagPickerOptions = {
  value: string;
  picked: Picked;
  onChange: (text: string, picked: Picked) => void;
  /** The "any card" lookup; null is a refusal. */
  search: (query: string) => Promise<NoteCardHit[] | null>;
  /** The cards the surface holds (a deck's), drawn first. Omitted, there is no "In this deck" group. */
  deckCards?: readonly DeckCardOption[];
  /** The cap on the field's RENDERED text (a tag counts as its name). */
  max: number;
  /** How the cap counts rendered text; the default is characters (code points). */
  measure?: (text: string) => number;
  /** The most tags the field may hold; a pick past it is not made. */
  maxTags?: number;
  /** Applied to typed text before it is kept (Notes folds whitespace; a textarea keeps its lines). */
  normalize?: (text: string) => string;
  /** The element the picker is attached to. */
  field: RefObject<HTMLInputElement | HTMLTextAreaElement | null>;
  /** The field is read-only or disabled (a save is out): the picker is closed and stays closed, for the list AND the combobox's own state. */
  disabled?: boolean;
};

/**
 * The picker's state and handlers. The caller draws the field and spreads `fieldProps` on it, draws
 * `<CardTagList {...list} />` where the dropdown goes, and calls `insertTag()` from its `[[ ]]` button.
 */
export function useCardTagPicker(o: CardTagPickerOptions) {
  const { value, picked, onChange, search, deckCards, max, normalize, field, maxTags, disabled } = o;
  const measure = o.measure;
  const id = useId();
  const [caret, setCaret] = useState(0);
  const [dismissed, setDismissed] = useState(false);
  const [active, setActive] = useState(0);
  const [answer, setAnswer] = useState<Answer | null>(null);
  // The list's element, set as it mounts. A list anchored to its field (a portal) mounts a render after the picker
  // opens, once its place is measured, so the reveal below must wait for it rather than look it up as it opens.
  const [listEl, setListEl] = useState<HTMLElement | null>(null);
  const seq = useRef(0);

  const tag = !dismissed ? openTagAt(value, caret) : null;
  const open = tag !== null && !disabled;
  const query = tag?.query.trim() ?? "";
  const scoped = deckCards !== undefined;

  const local = useMemo<Option[]>(() => {
    if (!open || query.length === 0 || !deckCards) return [];
    const q = foldQuery(query);
    return deckCards
      .filter((c) => foldName(c.name).includes(q))
      .sort((a, b) => Number(foldName(b.name).startsWith(q)) - Number(foldName(a.name).startsWith(q)) || a.name.localeCompare(b.name))
      .slice(0, GROUP_MAX)
      .map((c) => ({ oracleId: c.oracleId, name: c.name, meta: [c.typeLine], group: "deck" as const }));
  }, [open, query, deckCards]);

  useEffect(() => {
    if (!open || query.length < REMOTE_MIN_LETTERS) return;
    const mine = ++seq.current;
    const timer = setTimeout(async () => {
      const hits = await search(query).catch((e) => {
        if (mine === seq.current) captureClientError("cards.tag-search", e);
        return null;
      });
      if (mine !== seq.current) return;
      if (hits === null) return setAnswer({ query, status: "refused", rows: [] });
      const held = new Set((deckCards ?? []).map((c) => c.oracleId));
      setAnswer({
        query,
        status: "ok",
        rows: hits
          .filter((h) => !held.has(h.oracleId))
          .slice(0, GROUP_MAX)
          .map((h) => ({
            oracleId: h.oracleId,
            name: h.name,
            meta: [h.typeLine, scoped ? deckNotesCopy.picker.notInDeck : null, h.commanderLegal ? null : deckNotesCopy.picker.notLegal].filter((m): m is string => Boolean(m)),
            group: "any" as const,
          })),
      });
    }, DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [open, query, deckCards, search, scoped]);

  // Opening the picker brings the field to the middle of the visible area (Hugh, 2026-10-22: the top left more room
  // above the keyboard than the list needs), but only when the list would not fit
  // under it there: a sticky bar and a phone keyboard would otherwise cover the list. A field that already has the
  // room stays where it is (Hugh, 2026-10-20: every `[[ ]]` press scrolled the page down, often taking the field out
  // of view). The room is the list's phone cap, or the list itself where it is taller (from `md` it has no cap, and
  // grows as the reader types, so it is measured again as it grows). It must end above the visible bottom: the
  // visual viewport's (`getBoundingClientRect` is in layout-viewport coordinates and a keyboard pans the visible area
  // inside it), or the top of a shown bar pinned over the window's foot (`data-foot-bar`: the tab bar, a page's
  // dock), whichever is higher. A keyboard still rising when the list opens resizes the visual viewport, so that
  // measures again too. A change while a reveal is moving the page (a list whose cap follows the scroll) waits until
  // it has settled, so it never restarts the reveal it was caused by. Once the reader moves the page themselves (a
  // wheel, a drag, a press outside the box), nothing more is revealed until the list opens again: a reveal they
  // stopped is never started again behind them. Typing in the box is not that.
  useEffect(() => {
    const el = field.current;
    // Starts once, when the list exists: an anchored list (a portal) mounts a render after the picker opens, and a run
    // before it would start the waiting check only to cancel it and check again at once when the list arrives.
    const list = listEl;
    if (!open || !el || !list) return;
    const vv = window.visualViewport;
    let later: ReturnType<typeof setTimeout> | null = null;
    let readerMoved = false;
    const check = () => {
      if (later !== null) clearTimeout(later);
      later = null;
      if (readerMoved) return;
      if (appScrolling()) { later = setTimeout(check, 120); return; }
      const floor = footFloor(vv ? vv.offsetTop + vv.height : window.innerHeight, el);
      const needed = Math.max(el.getBoundingClientRect().bottom + LIST_ROOM_PX, list.getBoundingClientRect().bottom);
      if (needed > floor) reveal(el, "center", undefined, () => centerBand(el, list, vv));
    };
    const moved = (e: Event) => {
      if (e.type === "pointerdown" && e.target instanceof Node && el.contains(e.target)) return;
      readerMoved = true;
      if (later !== null) clearTimeout(later);
      later = null;
    };
    const READER = ["wheel", "touchmove", "pointerdown"] as const;
    for (const type of READER) window.addEventListener(type, moved, { capture: true, passive: true });
    check();
    vv?.addEventListener("resize", check);
    // The list grows as the reader types; the field can grow on its own (an autosized textarea), moving the list down.
    const grows = typeof ResizeObserver !== "undefined" ? new ResizeObserver(check) : null;
    grows?.observe(el);
    grows?.observe(list);
    return () => {
      for (const type of READER) window.removeEventListener(type, moved, { capture: true });
      vv?.removeEventListener("resize", check);
      grows?.disconnect();
      if (later !== null) clearTimeout(later);
    };
  }, [open, field, listEl]);

  const lookup = open && query.length >= REMOTE_MIN_LETTERS;
  const current = lookup && answer?.query === query ? answer : null;
  const remoteStatus: "idle" | "pending" | "ok" | "refused" = !lookup ? "idle" : current ? current.status : "pending";
  const options = [...local, ...(current?.status === "ok" ? current.rows : [])];
  const sizeOf = (text: string, p: Picked) => (measure ? measure(fieldText(text, p)) : fieldCount(text, p));
  const count = sizeOf(value, picked);
  const activeIndex = Math.min(active, Math.max(0, options.length - 1));

  // The whole-change cap, shared by typing and by every insert: a change that leaves the field over the cap
  // and longer than it was is refused whole, so a pick or the `[[ ]]` button cannot strand an unsubmittable value.
  // Growth-only, like the length: typing or pasting may not take the field past the tag limit (a copied tag keeps its
  // mark, so a paste can duplicate one), but a field already past it can still be edited down.
  const tags = taggedCount(value, picked);
  const overTags = (text: string, next: Picked) => maxTags !== undefined && taggedCount(text, next) > maxTags && taggedCount(text, next) > tags;
  const overCap = (text: string, next: Picked) => (sizeOf(text, next) > max && sizeOf(text, next) > count) || overTags(text, next);

  const place = (text: string, at: number, nextPicked: Picked = picked) => {
    // Every way the picker writes (a pick, the `[[ ]]` button, typing) is closed with the box: a read-only value must not change under a save.
    if (disabled || overCap(text, nextPicked)) return;
    onChange(text, nextPicked);
    setCaret(at);
    setDismissed(false);
    setActive(0);
    requestAnimationFrame(() => {
      field.current?.focus();
      field.current?.setSelectionRange(at, at);
    });
  };

  const atTagLimit = () => maxTags !== undefined && taggedCount(value, picked) >= maxTags;
  const pick = (opt: Option) => {
    if (!tag) return;
    // Tags held now: the marked `[[Name]]` the picked map still names.
    if (atTagLimit()) { setDismissed(true); return; }
    const next = insertPick(value, tag.start, caret, opt.name);
    place(next.text, next.caret, new Map(picked).set(opt.name.replace(/[\[\]|]/g, "").trim(), opt.oracleId));
  };

  const sync = () => setCaret(field.current?.selectionStart ?? 0);

  /**
   * Keys the picker owns while it is open with something to pick. Returns true when it handled the key;
   * what is left (Enter to submit, Escape to cancel) is the caller's. `closeOnEscape` reports whether
   * Escape just closed the list.
   */
  const onKeyDown = (e: KeyboardEvent<HTMLElement>): "handled" | "open-waiting" | "escape-closed" | null => {
    if (e.nativeEvent.isComposing) return "handled";
    if (open && options.length > 0) {
      if (e.key === "ArrowDown") { e.preventDefault(); setActive((activeIndex + 1) % options.length); return "handled"; }
      if (e.key === "ArrowUp") { e.preventDefault(); setActive((activeIndex - 1 + options.length) % options.length); return "handled"; }
      // At the tag limit a pick does nothing, so Tab must not be held back: it closes the list and moves on.
      if (e.key === "Tab" && atTagLimit()) { setDismissed(true); return null; }
      if (e.key === "Enter" || e.key === "Tab") { e.preventDefault(); pick(options[activeIndex]); return "handled"; }
    }
    if (e.key === "Escape" && open) { e.preventDefault(); setDismissed(true); return "escape-closed"; }
    // Open with nothing to pick yet (a lookup pending): Enter waits rather than submitting an unfinished `[[query`.
    if (e.key === "Enter" && open) { e.preventDefault(); return "open-waiting"; }
    return null;
  };

  const listId = `${id}-list`;
  return {
    open, options, count, activeIndex, remoteStatus, local, query,
    id,
    insertTag: () => {
      // Focus first, synchronously: the field's onFocus reads its caret, and a focus deferred to the next frame would
      // read the end of the already-updated value and close the list the insert just opened.
      field.current?.focus({ preventScroll: true });
      const at = field.current?.selectionStart ?? value.length;
      const next = insertOpenTag(value, at);
      place(next.text, next.caret);
    },
    /** What the field's own `onChange` calls with the text it now holds and its caret. */
    typed: (raw: string, caretAt: number | null) => {
      if (disabled) return;
      const text = normalize ? normalize(raw) : raw;
      // The cap is on RENDERED text, so a longer paste is refused whole rather than cut mid-tag.
      if (overCap(text, picked)) return;
      onChange(text, picked);
      setCaret(caretAt ?? text.length);
      setDismissed(false);
      setActive(0);
    },
    onKeyDown,
    fieldProps: {
      role: "combobox" as const,
      "aria-expanded": open,
      "aria-controls": open ? listId : undefined,
      "aria-activedescendant": open && options.length > 0 ? `${id}-opt-${activeIndex}` : undefined,
      autoComplete: "off",
      onKeyUp: sync,
      onClick: sync,
      onFocus: sync,
    },
    list: { id, listId, open, query, local, options, activeIndex, remoteStatus, scoped, pick, listRef: setListEl },
  };
}

/** Gap kept between a floating list and the visible area's edges, and the room under the field below which it opens above instead. */
const FLOAT_EDGE = 8;
const FLOAT_MIN_ROOM = 96;
const FLOAT_MAX_WIDTH = 440;

/**
 * Where a list that floats over the page sits: under `anchor`, as wide as it (never past the window, never past the
 * list's own 440px), kept inside the window on both sides, and held to the VISIBLE room under the field so it scrolls
 * inside rather than running off the bottom or behind a phone's keyboard (the visual viewport, not the layout one:
 * a keyboard shrinks or pans the visual viewport and leaves `innerHeight` alone). With less than a row or two of
 * room under the field and more above it, it opens above. Measured again on every render and on scroll and resize
 * (the window's and the visual viewport's), because the field moves under it as the picker eases it to the top.
 */
function useFloatingPlace(anchor: RefObject<HTMLElement | null> | undefined): CSSProperties | undefined {
  const [place, setPlace] = useState<CSSProperties | undefined>(undefined);
  useLayoutEffect(() => {
    if (!anchor) return;
    const measure = () => {
      const el = anchor.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const vv = window.visualViewport;
      const visibleTop = vv ? vv.offsetTop : 0;
      const visibleBottom = vv ? vv.offsetTop + vv.height : window.innerHeight;
      // Zoomed in, the visible interval is the visual viewport's too: `offsetLeft` to `offsetLeft + width`.
      // A missing or unreadable figure (a partial visual viewport) falls back to the layout viewport's, never NaN: a NaN
      // place is never equal to itself, so it would be set again on every render.
      const visibleLeft = vv && Number.isFinite(vv.offsetLeft) ? vv.offsetLeft : 0;
      const visibleWidth = vv && Number.isFinite(vv.width) ? vv.width : window.innerWidth;
      const width = Math.min(r.width, FLOAT_MAX_WIDTH, visibleWidth - 2 * FLOAT_EDGE);
      const left = Math.max(visibleLeft + FLOAT_EDGE, Math.min(r.left, visibleLeft + visibleWidth - width - FLOAT_EDGE));
      const below = Math.floor(visibleBottom - (r.bottom + 4) - FLOAT_EDGE);
      const above = Math.floor(r.top - 4 - visibleTop - FLOAT_EDGE);
      const next: CSSProperties = below >= FLOAT_MIN_ROOM || below >= above
        ? { position: "fixed", top: r.bottom + 4, left, width, marginTop: 0, zIndex: 60, maxHeight: Math.max(0, below) }
        // `bottom` of a fixed box is measured from the LAYOUT viewport's bottom edge.
        : { position: "fixed", top: "auto", bottom: window.innerHeight - (r.top - 4), left, width, marginTop: 0, zIndex: 60, maxHeight: Math.max(0, above) };
      // `Object.is`, not `===`: it holds for NaN, so an unreadable figure settles instead of looping.
      const same = (prev: CSSProperties | undefined) => prev !== undefined
        && Object.is(prev.top, next.top) && Object.is(prev.bottom, next.bottom) && Object.is(prev.left, next.left)
        && Object.is(prev.width, next.width) && Object.is(prev.maxHeight, next.maxHeight);
      setPlace((prev) => (same(prev) ? prev : next));
    };
    measure();
    window.addEventListener("scroll", measure, true);
    window.addEventListener("resize", measure);
    window.visualViewport?.addEventListener("resize", measure);
    window.visualViewport?.addEventListener("scroll", measure);
    // The anchor can change size with nothing scrolled or resized (a field growing with its words, after this effect
    // has measured): the list follows its foot.
    const sized = anchor.current && typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null;
    if (sized && anchor.current) sized.observe(anchor.current);
    return () => {
      window.removeEventListener("scroll", measure, true);
      window.removeEventListener("resize", measure);
      window.visualViewport?.removeEventListener("resize", measure);
      window.visualViewport?.removeEventListener("scroll", measure);
      sized?.disconnect();
    };
  });
  return place;
}

/**
 * The dropdown, under its container's field. `maxHeightPx` holds it to the room the caller measured (it scrolls inside).
 * With `anchor` it floats over the page instead (a portal, fixed to the window): for a field whose ancestors clip
 * what overflows them (the deck header's band), where an absolutely placed list would be cut to its first row.
 */
export function CardTagList({
  id, listId, query, local, options, activeIndex, remoteStatus, scoped, pick, maxHeightPx, anchor, listRef,
}: {
  id: string;
  listId: string;
  open: boolean;
  query: string;
  local: Option[];
  options: Option[];
  activeIndex: number;
  remoteStatus: "idle" | "pending" | "ok" | "refused";
  scoped: boolean;
  pick: (o: Option) => void;
  maxHeightPx?: number;
  /** The field the list floats under, in a portal; omitted, the list is placed in its container. */
  anchor?: RefObject<HTMLElement | null>;
  /** Told the list's element as it mounts and unmounts (the picker's reveal measures it). */
  listRef?: (el: HTMLElement | null) => void;
}): ReactNode {
  const p = deckNotesCopy.picker;
  const floating = useFloatingPlace(anchor);
  // A list held shorter than its options (a phone above its keyboard) must keep the option the arrow keys are on in
  // view, or a keyboard reader picks a card they cannot see. Scrolled inside the list only, and only as far as it
  // needs: the page itself is never moved (`scrollIntoView` would, and the picker places the field on its own).
  useEffect(() => {
    const ul = document.getElementById(listId);
    const opt = document.getElementById(`${id}-opt-${activeIndex}`);
    if (!ul || !opt) return;
    if (opt.offsetTop < ul.scrollTop) ul.scrollTop = opt.offsetTop;
    else if (opt.offsetTop + opt.offsetHeight > ul.scrollTop + ul.clientHeight) ul.scrollTop = opt.offsetTop + opt.offsetHeight - ul.clientHeight;
  }, [id, listId, activeIndex, options.length]);
  const list = (
    <div
      ref={listRef}
      id={listId}
      role="listbox"
      // Anchored, the list is portalled to the body, outside <main>: it goes inert with <main> under a navigation's
      // screen (`COVERED_WITH_MAIN`).
      {...(anchor ? { [COVERED_WITH_MAIN]: "" } : {})}
      aria-label={p.listAria}
      className={`absolute left-0 z-20 w-full overflow-y-auto rounded-[8px] border border-solid border-[color:var(--border-strong)] bg-[color:var(--surface-raised)] py-[4px] shadow-lg max-h-[220px] md:w-[440px] md:max-h-none top-full mt-[4px]`}
      style={anchor ? floating : maxHeightPx === undefined ? undefined : { maxHeight: maxHeightPx }}
    >
      {query.length === 0 ? (
        <p className="m-0 px-[12px] py-[8px] font-mono text-[10.5px] text-[color:var(--fg-faint)]">{scoped ? p.empty : p.emptyAny}</p>
      ) : (
        <>
          {local.length > 0 && <p className="m-0 px-[12px] pb-[2px] pt-[6px] font-mono text-[10px] uppercase text-[color:var(--fg-faint)]">{p.inDeck}</p>}
          {scoped && local.length === 0 && query.length >= REMOTE_MIN_LETTERS && <p className="m-0 px-[12px] py-[6px] font-mono text-[10.5px] text-[color:var(--fg-faint)]">{p.noneInDeck}</p>}
          {options.map((o, i) => (
            <div key={`${o.group}-${o.oracleId}`}>
              {o.group === "any" && i === local.length && scoped && <p className="m-0 px-[12px] pb-[2px] pt-[6px] font-mono text-[10px] uppercase text-[color:var(--fg-faint)]">{p.anyCard}</p>}
              <div
                id={`${id}-opt-${i}`}
                role="option"
                aria-selected={i === activeIndex}
                // mousedown, not click: the field must keep focus (a phone keyboard stays up).
                onMouseDown={(e) => { e.preventDefault(); pick(o); }}
                className={`flex min-h-[48px] cursor-pointer flex-col justify-center px-[12px] py-[4px] md:min-h-0 ${i === activeIndex ? "bg-[color:var(--elevated)]" : ""}`}
              >
                <span className="font-sans text-[13px] text-[color:var(--fg)]">{o.name}</span>
                <span className="font-mono text-[10px] text-[color:var(--fg-faint)]"><CopyLines lines={o.meta} sep=" · " /></span>
              </div>
            </div>
          ))}
          {remoteStatus === "pending" && (
            <LoadingShapes label={p.searching} role={null}>
              {[138, 104].map((w) => (
                <div key={w} className="flex min-h-[48px] flex-col justify-center px-[12px] py-[4px] md:min-h-0">
                  <LineShape w={w} line={19.5} />
                  <LineShape w={w - 32} h={8} line={15} />
                </div>
              ))}
            </LoadingShapes>
          )}
          {!scoped && remoteStatus === "ok" && options.length === 0 && <p className="m-0 px-[12px] py-[6px] font-mono text-[10.5px] text-[color:var(--fg-faint)]">{p.noCard}</p>}
          {remoteStatus === "refused" && <p className="m-0 px-[12px] py-[6px] font-mono text-[10.5px] text-[color:var(--warning)]">{p.refused}</p>}
        </>
      )}
      <p className="m-0 hidden px-[12px] pb-[4px] pt-[6px] font-mono text-[10px] text-[color:var(--fg-locked)] md:block">{p.keys}</p>
    </div>
  );
  // Unplaced until measured: a first frame at the wrong place would flash.
  if (anchor) return floating && typeof document !== "undefined" ? createPortal(list, document.body) : null;
  return list;
}
