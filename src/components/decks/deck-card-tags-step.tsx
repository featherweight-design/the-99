"use client";
// The card ⋮ menu's Tags row and its step (per-deck card tags T1 to T4, R2 X1 to X3, R3 Y1 to Y4). The step is the deck
// menu's Move to step with square boxes, because a card can carry several tags (the Filters panel's rule: a square box
// promises you can have two). Every box is Instant: it lights in the frame of the press, and a refusal puts it back with
// the line under its row (W1). The last row, New tag…, becomes a field in place; Enter or Add puts the tag on this card
// and lists it, and a refusal is the line under the field (W2). Desktop: inside the anchored panel under a mono kicker,
// both lists scrolling inside the Filters panel's 384px option cap with its fade, New tag… pinned below them. Phone: the
// sheet's step (‹ Tags, the card's name under it), 50px rows at 15px, the sheet scrolling as a whole.

import { Fragment, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Checkbox } from "../ui/checkbox";
import { TextField } from "../ui/text-field";
import { PrimaryButton } from "../ui/button";
import { deckCardTagsCopy as copy } from "../../lib/copy/deck-card-tags";
import { tagKey } from "../../lib/decks/card-tag-rules";
import { MutationError } from "../ui/mutation-error";
import { useDeckCardTags, type DeckCardTagsHandle } from "./deck-card-tags-handle";
import type { CardMenuItem } from "./card-menu";

const ROW =
  "flex min-h-[38px] pointer-coarse:min-h-[44px] w-full cursor-pointer items-center gap-[9px] border-x-0 border-b-0 border-t "
  + "border-solid border-t-[color:var(--elevated)] bg-transparent px-[13px] text-left font-sans text-[13px] text-[color:var(--fg)] hover:bg-[color:var(--elevated)]";
const SHEET_ROW =
  "flex min-h-[50px] w-full cursor-pointer items-center gap-[12px] border-x-0 border-b-0 border-t border-solid border-t-[color:var(--border)] "
  + "bg-transparent px-[6px] text-left font-sans text-[15px] leading-[20px] text-[color:var(--fg)] first:border-t-0";

/** The field's cap, by code point as the server counts (`maxLength` counts UTF-16 units, so an emoji would count twice). */
export const capTag = (v: string) => [...v].slice(0, copy.max).join("");

/** A word of the tag starts with what is typed: "ra" finds Ramp, not Wheel draw (X3). */
export function tagMatches(tag: string, typed: string): boolean {
  const q = typed.trim().toLowerCase();
  if (!q) return true;
  const t = tag.toLowerCase();
  return t.startsWith(q) || t.split(/\s+/).some((w) => w.startsWith(q));
}

function TagsStep({ tags, oracleId, sheet }: { tags: DeckCardTagsHandle; oracleId: string; sheet: boolean }) {
  const [adding, setAdding] = useState(false);
  const [value, setValue] = useState("");
  const field = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const newRow = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (adding) field.current?.focus();
  }, [adding]);
  // Entering the step lands focus on its first box, or on New tag… when there is none (READINESS a11y).
  useEffect(() => {
    const first = list.current?.querySelector<HTMLInputElement>("input[type=checkbox]");
    (first ?? newRow.current)?.focus({ preventScroll: true });
  }, []);
  // R3 (many tags, desktop): the lists scroll inside the 384px cap and wear the bottom fade only when they overflow it.
  // The panel already hangs from the ⋮ and flips above when below has less room (`useAnchoredPanel`), capped to that
  // side's room, so it never runs past the page.
  const [scrollable, setScrollable] = useState(false);
  useLayoutEffect(() => {
    const el = list.current;
    if (!el || sheet) return;
    const check = () => setScrollable(el.scrollHeight > el.clientHeight + 1);
    check();
    const ro = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(check);
    ro?.observe(el);
    return () => ro?.disconnect();
  }, [sheet]);

  const on = new Set(tags.tagsOf(oracleId).map(tagKey));
  const refusal = tags.refusalOf(oracleId);
  // A refused Add (W2): the field opens again with the words in it, and the line goes under it. Adjusted during
  // render, as a prop change is, so no frame draws the line under a closed field.
  // Starts empty, so a refused Add that arrived while the step was closed reopens the field on the step's next opening.
  const [seenRefusal, setSeenRefusal] = useState<typeof refusal>(null);
  if (seenRefusal !== refusal) {
    setSeenRefusal(refusal);
    if (refusal?.where === "new") {
      setAdding(true);
      setValue(refusal.words);
    }
  }
  // While New tag's field has words, both lists narrow to what matches them, so a tag in use is picked, not retyped (X3).
  const typed = adding ? value : "";
  const here = tags.all.filter((t) => tagMatches(t.tag, typed));
  const there = tags.elsewhere.filter((t) => tagMatches(t.tag, typed));
  const row = sheet ? SHEET_ROW : ROW;
  const count = `flex-none font-mono ${sheet ? "text-[12px]" : "text-[11px]"} text-[color:var(--fg-faint)]`;
  const line = (where: "row" | "new", tag?: string) =>
    refusal && refusal.where === where && (tag === undefined || tagKey(refusal.tag) === tagKey(tag)) ? (
      <div className={sheet ? "px-[6px] pb-[8px]" : "px-[13px] pb-[8px]"}><MutationError message={refusal.message} /></div>
    ) : null;
  const add = () => {
    tags.create(oracleId, value, "new");
    if (!value.trim()) return;
    closeField();
  };
  // The field unmounts: focus goes back to New tag…, once it is drawn again, so a keyboard reader keeps their place.
  const refocusNew = useRef(false);
  const closeField = () => {
    setValue("");
    setAdding(false);
    refocusNew.current = true;
  };
  useEffect(() => {
    if (adding || !refocusNew.current) return;
    refocusNew.current = false;
    newRow.current?.focus({ preventScroll: true });
  }, [adding]);

  return (
    // The sheet is portalled, but React bubbles through portals: a press here must not reach the row, which opens card details.
    <div className="flex min-h-0 flex-col" data-tags-step="" onClick={(e) => e.stopPropagation()}>
      {sheet ? null : (
        <p className="m-0 shrink-0 px-[13px] pt-[10px] pb-[6px] font-mono text-[10px] tracking-[0.14em] text-[color:var(--fg-faint)] uppercase">
          {copy.heading}
        </p>
      )}
      <div ref={list} data-tag-list="" className={sheet ? undefined : "min-h-0 max-h-[384px] overflow-y-auto overscroll-contain"}>
        {tags.all.length === 0 && tags.elsewhere.length === 0 ? (
          <p className={`m-0 ${sheet ? "px-[6px] py-[12px] text-[14px]" : "px-[13px] pb-[8px] text-[12.5px]"} font-sans text-[color:var(--fg-muted)]`}>{copy.none}</p>
        ) : null}
        {here.map(({ tag, n }) => {
          const checked = on.has(tagKey(tag));
          return (
            // A fragment, not a wrapper: the sheet row's `first:` rule must see the rows as siblings.
            <Fragment key={tagKey(tag)}>
              <label className={row} data-sheet-row={sheet || undefined} data-tag-row={tag}>
                <Checkbox checked={checked} onChange={(next) => tags.toggle(oracleId, tag, next)} ariaLabel={copy.optionAria(tag, checked, n)} />
                <span className="min-w-0 flex-1 truncate">{tag}</span>
                <span className={count}>{n}</span>
              </label>
              {line("row", tag)}
            </Fragment>
          );
        })}
        {/* R2: the reader's tags from their other decks, most used first. Selecting one puts it on this card, and it
            moves up into this deck's list (the tag lives here now too), its spelling kept: Ramp stays Ramp everywhere. */}
        {there.length > 0 ? (
          <>
            <p className={`m-0 border-x-0 border-b-0 border-t border-solid font-mono uppercase text-[color:var(--fg-faint)] ${sheet
              ? "border-t-[color:var(--border)] px-[6px] pt-[16px] pb-[6px] text-[11px] tracking-[0.12em]"
              : "border-t-[color:var(--elevated)] px-[13px] pt-[10px] pb-[6px] text-[10px] tracking-[0.14em]"}`}>{copy.elsewhereHeading}</p>
            {there.map(({ tag, decks }) => (
              <Fragment key={tagKey(tag)}>
                <label className={row} data-sheet-row={sheet || undefined} data-tag-elsewhere={tag}>
                  <Checkbox checked={false} onChange={() => tags.create(oracleId, tag, "row")} ariaLabel={copy.elsewhereAria(tag, decks)} />
                  <span className="min-w-0 flex-1 truncate">{tag}</span>
                  <span className={count}>{copy.elsewhereCount(decks)}</span>
                </label>
                {line("row", tag)}
              </Fragment>
            ))}
          </>
        ) : null}
        {adding && typed.trim() && here.length === 0 && there.length === 0 ? (
          <p className={`m-0 ${sheet ? "px-[6px] py-[10px] text-[14px]" : "px-[13px] py-[8px] text-[12.5px]"} font-sans text-[color:var(--fg-muted)]`}>{copy.noMatch}</p>
        ) : null}
      </div>
      {/* The Filters panel's scroll cue: a static fade, popover only, and only when the list overflows. */}
      {!sheet && scrollable ? (
        <div aria-hidden className="pointer-events-none relative z-[1] -mt-[22px] h-[22px] flex-none bg-gradient-to-b from-transparent to-[color:var(--surface)]" />
      ) : null}
      <div className={sheet ? undefined : "flex-none"}>
        {adding ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              add();
            }}
            className={`flex items-center gap-[8px] border-x-0 border-b-0 border-t border-solid ${sheet ? "border-t-[color:var(--border)] px-[6px] py-[10px]" : "border-t-[color:var(--elevated)] px-[10px] py-[8px]"}`}
          >
            <TextField
              ref={field}
              value={value}
              onChange={(e) => setValue(capTag(e.target.value))}
              onKeyDown={(e) => {
                // Escape closes the field, not the menu: the panel's own Escape would take the step with it.
                if (e.key !== "Escape") return;
                e.stopPropagation();
                e.nativeEvent.stopImmediatePropagation();
                closeField();
              }}
              aria-label={copy.newField}
              placeholder={copy.newField}
              className={sheet
                ? "h-[48px] min-w-0 flex-1 rounded-[10px] px-[14px] text-[16px] font-sans bg-[color:var(--bg)]"
                : "min-w-0 flex-1 rounded-[6px] px-[10px] py-[6px] text-[16px] [@media(pointer:fine)]:text-[13px] font-sans bg-[color:var(--bg)]"}
            />
            <PrimaryButton type="submit" disabled={!value.trim()} className={`flex-none ${sheet ? "h-[48px] rounded-[10px] px-[18px] text-[15px] font-medium" : "rounded-[6px] px-[12px] py-[6px] text-[13px]"}`}>
              {copy.newAdd}
            </PrimaryButton>
          </form>
        ) : (
          // On the sheet New tag… keeps the rule above it: it is the only child of its own block, so `first:` would drop it.
          <button ref={newRow} type="button" className={sheet ? SHEET_ROW.replace(" first:border-t-0", "") : ROW} data-sheet-row={sheet || undefined} data-tag-new="" onClick={() => setAdding(true)}>
            <span aria-hidden className="w-[18px] flex-none text-center text-[color:var(--fg-muted)]">+</span>
            <span>{copy.newRow}</span>
          </button>
        )}
        {line("new")}
      </div>
    </div>
  );
}

/**
 * The ⋮ menu's Tags row, first in the menu (T1): its hint names the card's tags (the first, then +N), and it opens the
 * step. Null where the page has no tags (not the reader's own deck), so the menu is exactly what it was there.
 */
export function useTagsMenuItem(oracleId: string): CardMenuItem | null {
  const tags = useDeckCardTags();
  if (!tags) return null;
  const on = tags.tagsOf(oracleId);
  return {
    key: "tags",
    label: copy.menuRow,
    hint: on.length === 0 ? undefined : copy.hint(on[0], on.length - 1),
    onPress: () => {},
    step: {
      title: copy.heading,
      render: (sheet) => <TagsStep tags={tags} oracleId={oracleId} sheet={sheet} />,
      // The By tag groups hold while the step is open (READINESS clarification 1).
      onOpen: () => tags.hold(oracleId),
      onClose: () => tags.release(oracleId),
    },
  };
}

/** A tick or Add refused after the card's step closed: the row is back in place and draws the reason under itself (W3). */
export function useTagRefusalLine(oracleId: string): string | null {
  const tags = useDeckCardTags();
  const refusal = tags?.refusalOf(oracleId) ?? null;
  return refusal && !tags?.stepOpen(oracleId) ? refusal.message : null;
}
