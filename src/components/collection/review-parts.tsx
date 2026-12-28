"use client";
// The review's shared pieces: a figure tile and a card list (a deck box) with its Show all and its 500 cap. Drawn by the
// Replace review (collection edit A2) and the Sync review (collection sync PR 3).

import { useEffect, useRef, useState } from "react";
import type { PreviewList, PreviewListRow } from "../../lib/collection/upload-preview";
import { collectionEditCopy } from "../../lib/copy/collection-edit";
import { DeckBox, DeckBoxBand, DeckBoxFoot, splitBand } from "../decks/deck-box";
import { NotLegalMark } from "../cards/not-legal-mark";

/**
 * Collection refresh R1: the upload flow's one phone header (the Upload step's ‹ bar and the review's title bar were two
 * sizes and two gutters): 56px tall with its hairline (`min-h`; the 44px ‹ slot and 5px above and below fit inside it), the 16px gutter, the title at 19px in the display face, a hairline under it.
 */
export const FLOW_HEAD = "md:hidden flex flex-none items-center gap-[10px] min-h-[56px] px-[16px] py-[5px] [border-bottom:1px_solid_var(--border)]";
export const FLOW_HEAD_TITLE = "m-0 min-w-0 truncate font-display text-[19px] font-semibold leading-[1.2] text-[color:var(--fg)]";
/** The bar with the file under review in it: at the far end while both fit, under the title when they don't. */
export const FLOW_HEAD_WITH_FILE = `${FLOW_HEAD} flex-wrap content-center justify-between gap-y-[2px]`;
/** The file under review: mono 11px, faint. */
export const FLOW_HEAD_ASIDE = "min-w-0 max-w-full truncate font-mono text-[11px] text-[color:var(--fg-faint)]";
/** The flow's page titles at the swept scale (Settings' title): 22px, 28px from `md`. */
export { FLOW_TITLE } from "./flow-classes";
/** A bare section head over tiles (no box): the deck box band's type, without its ground. */
export const BARE_HEAD = "m-0 font-display text-[15px] font-semibold leading-[1.3] text-[color:var(--fg)] md:text-[17px]";

/** Rows a list shows before its Show all. */
export const SHOWN = 8;

/**
 * The upload flow's steps on the phone: a frame exactly as tall as the screen between the header and the tab bar
 * (`ShellMain` reserves the tab bar below it), so the page itself never scrolls. The body scrolls inside the frame
 * and the action bar is its foot, which means the scroll bar sits beside the content and never beside the
 * controls. From `md` the page scrolls as it always has and the bar is sticky.
 */
// `flex-none` below `md`: `flex-1` sets a zero flex basis in the page's column, which would override the height.
export const STEP_FRAME = "flex flex-col md:flex-1 max-md:h-[calc(100dvh-var(--tabbar-h)-var(--mobile-header-h))] max-md:flex-none max-md:min-h-0";
export const STEP_BODY = "max-md:min-h-0 max-md:flex-1 max-md:overflow-y-auto max-md:overscroll-contain";
/** The body's scroll box is a stop of its own: a step with no control inside it would otherwise leave a keyboard reader no way to scroll it (Safari does not focus a scroll container). */
export const STEP_BODY_ARIA = { role: "region", "aria-label": collectionEditCopy.upload.stepBody, tabIndex: 0 } as const;
export const STEP_FOOT = "max-md:flex-none md:sticky md:bottom-0";
const c = collectionEditCopy.upload;

/** One figure. `border` colours the edge (Sync's `to decide` while it is above 0); absent, the shipped hairline. */
export function Tile({ n, label, ink, border }: { n: number; label: string; ink: string; border?: string }) {
  return (
    <div
      className="rounded-[12px] border border-[color:var(--border)] bg-[color:var(--surface)] p-[12px_14px] md:p-[16px_18px]"
      style={border ? { borderColor: border } : undefined}
    >
      <div className="font-mono text-[22px] font-semibold leading-none md:text-[26px]" style={{ color: ink }}>
        {n.toLocaleString("en-US")}
      </div>
      <div className="mt-[6px] text-[12px] text-[color:var(--fg-muted)]">{label}</div>
    </div>
  );
}

/** A list's delta ink: `up` the shipped green, `other` muted, `body` Sync's Kept list (`--fg-body`). */
const TONE_INK = { up: "var(--success)", other: "var(--fg-muted)", body: "var(--fg-body)" } as const;

export function Rows({ heading, list, tone }: { heading: string; list: PreviewList; tone: keyof typeof TONE_INK }) {
  const [all, setAll] = useState(false);
  const firstRevealed = useRef<HTMLLIElement>(null);
  // The button that revealed the rest is gone: the first row it revealed takes focus.
  useEffect(() => {
    if (all) firstRevealed.current?.focus();
  }, [all]);
  if (list.total === 0) return null;
  const shown = all ? list.rows : list.rows.slice(0, SHOWN);
  return (
    // Collection refresh R2: a list is a deck box: the "Title · N" copy as its band, the rows on hairlines inside, Show all
    // and the cap note in the foot.
    <DeckBox className="mt-0! w-full min-w-0 self-start md:mt-0!">
      <DeckBoxBand as="h2" {...splitBand(heading)} />
      {/* Shown in full, a long list scrolls inside its own capped box, so Show all reveals rows without pushing
          what is below them down. Focusable and named, so a keyboard reader can scroll it. */}
      <div
        role={all ? "region" : undefined}
        aria-label={all ? heading : undefined}
        tabIndex={all ? 0 : undefined}
        className={all ? "max-h-[min(60dvh,420px)] overflow-y-auto overscroll-contain focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[color:var(--accent)]" : undefined}
      >
      <ul className="m-0 flex list-none flex-col px-[14px] py-0 md:px-[16px]">
        {shown.map((r: PreviewListRow, i) => (
          <li
            ref={all && i === SHOWN ? firstRevealed : undefined}
            tabIndex={all && i === SHOWN ? -1 : undefined}
            key={`${r.oracleId}|${r.setCode}|${r.collectorNumber}|${r.finish}`}
            className="flex min-h-[44px] items-center gap-[10px] py-[8px] outline-none [border-top:1px_solid_var(--border)] first:[border-top:0]"
          >
            <span className="flex min-w-0 flex-1 items-center gap-[6px]">
              <span className="min-w-0 truncate text-[13px] text-[color:var(--fg)] md:text-[14px]">{r.name}</span>
              {/* Not legal in Commander (banned mark handoff, C1): after the name. The row is read as text, so it speaks. */}
              {r.notLegal ? <NotLegalMark ground="--surface-inset" speak /> : null}
            </span>
            {r.edited ? (
              <span className="flex-none rounded-[4px] border border-[color:var(--warning)] px-[5px] font-mono text-[10px] uppercase tracking-[0.08em] text-[color:var(--warning)]">
                {c.edited}
              </span>
            ) : null}
            <span
              className="flex-none font-mono text-[12px]"
              style={{ color: TONE_INK[tone] }}
            >
              {r.before === 0 ? c.newBadge : `×${r.before}`} → ×{r.after}
            </span>
          </li>
        ))}
      </ul>
      </div>
      {(all && list.total > list.rows.length) || (!all && list.rows.length > SHOWN) ? (
        <DeckBoxFoot>
          {all && list.total > list.rows.length ? (
            <p className="m-0 text-[12.5px] text-[color:var(--fg-muted)]">{c.capNote(list.rows.length, list.total)}</p>
          ) : null}
          {!all && list.rows.length > SHOWN ? (
            <button
              type="button"
              onClick={() => setAll(true)}
              className="self-start min-h-[44px] text-[13px] text-[color:var(--accent-text)] underline underline-offset-2 md:min-h-[30px]"
            >
              {c.showAll(list.rows.length)}
            </button>
          ) : null}
        </DeckBoxFoot>
      ) : null}
    </DeckBox>
  );
}
