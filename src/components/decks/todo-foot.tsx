"use client";

// The to-do card's foot (handoff `deck_messages`, `To-do Card.dc.html`'s `.ft` and the left column of
// `Next Steps.dc.html`, whose last panel opens it): the deck's status as one mono line, segments in a
// fixed order, version · proxies · provenance ▾ · other drafts ▾. Plain facts are text. Provenance
// is a disclosure that opens INSIDE the card, under the line, for the visit only (state, never
// stored); other drafts opens the pass sheet's other-drafts form (deck messages PR 3). With nothing to do the foot stands alone as the quiet strip
// (R1's "v3 · committed Oct 2, 2026"), drawn by `TodoCard` around it.
//
// The version segment is where a commit or a discard lands focus, which `PendingBanner` did before
// the foot replaced it.

import { Fragment, type ReactNode, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { availabilityCopy } from "../../lib/copy/availability";
import { combosCloseCopy } from "../../lib/copy/combos-close";
import { deckVersioningCopy } from "../../lib/copy/deck-versioning";
import { proxyCopy } from "../../lib/copy/proxies";
import { tokensCopy } from "../../lib/copy/tokens";
import { topOffCopy } from "../../lib/copy/top-off";
import { formatDeckDate, formatPlayed } from "../../lib/decks/format";
import { mirrorUrl } from "../../lib/url/mirror";
import { ComboGlyph } from "../cards/combo-glyph";
import { BAR } from "../ui/tile-skeleton";
import { TOUCH_HIT } from "../ui/touch-hit";
import { TokenGlyph } from "./token-glyph";
import { COMMIT_RECEIPT_HASH, DISCARD_RECEIPT_HASH } from "./draft-announcer";
import { useZone } from "../zone-context";

const copy = deckVersioningCopy.todoCard;

export interface TodoFootFacts {
  /** The newest version, while the list matches it. The caller nulls it while the pending row shows. */
  version: { number: number; committedAt: Date } | null;
  /** A brew: no version was ever committed, so the card's foot says so (`No version yet`). Drawn in the card only; the
   *  quiet strip of a brew with nothing to do stays silent, as shipped. */
  noVersion?: boolean;
  /** `proxiedCardCount`. 0 draws nothing. */
  proxies: number;
  /** The deck's live auto copies and the ledger they open. Null when there are none. */
  provenance: { count: number; panel: ReactNode } | null;
  /** Cards here some other draft also wants (the soft count), and the press that opens the pass
   *  sheet on them. Null when there are none. */
  otherDrafts: { count: number; onOpen: () => void } | null;
  /** The combos this deck is one piece away from (combos close, `Deck-Page.dc.html` `.cbs`), and the
   *  press that opens their list. Null or absent when there are none: no segment at zero. */
  nearCombos?: { count: number; onOpen: () => void } | null;
  /** The combos are still being counted (`DeckStage`): their place in the line is held, so what follows does not move. */
  nearCombosWaiting?: boolean;
  /** The tokens this deck makes and the cards that make them (the read's `ok` state with at least one token), and the press
   *  that lands on the Tokens group. Null or absent otherwise: no segment at zero, none for an absent or failed read. */
  tokens?: { count: number; makers: number; onOpen: () => void } | null;
}

export function footHasSegments(f: TodoFootFacts, quiet: boolean): boolean {
  return (
    f.version !== null
    || (!quiet && f.noVersion === true)
    || f.nearCombosWaiting === true
    || hasNearCombos(f)
    || hasTokens(f)
    || f.proxies > 0
    || f.provenance !== null
    || f.otherDrafts !== null
  );
}

function hasNearCombos(f: TodoFootFacts): f is TodoFootFacts & { nearCombos: { count: number; onOpen: () => void } } {
  return f.nearCombos != null && f.nearCombos.count > 0;
}

function hasTokens(f: TodoFootFacts): f is TodoFootFacts & { tokens: { count: number; makers: number; onOpen: () => void } } {
  return f.tokens != null && f.tokens.count > 0;
}

export function TodoFoot({ facts, quiet }: { facts: TodoFootFacts; quiet: boolean }) {
  const zone = useZone();
  const [open, setOpen] = useState(false);
  const ids = useId();
  const rowRef = useLineStartDots(footHasSegments(facts, quiet));
  // A segment that leaves while open (the last auto card kept) takes its disclosure with it, so it
  // does not come back open. Adjusted during render, so the stale panel never paints.
  if (open && !facts.provenance) setOpen(false);
  if (!footHasSegments(facts, quiet)) return null;

  // Every item of the line carries the foot's vertical padding itself (the line has none), so a press
  // is as tall as the foot, and a wrapped row is a whole item tall: no two items' boxes overlap,
  // wrapped or not, and no negative margin hands one item's padding to its neighbour's line. One
  // row reads exactly as the board's `.ft` / `.sl` line: the same padding around one 1.7 line.
  const cell = quiet ? "py-[10px] md:py-[12px]" : "py-[9px]";
  // `d` is the provenance disclosure; without it, the other-drafts press, which opens a dialog (the
  // pass sheet). Both take the same item and padding rules.
  const segmentPress = (label: string, d: boolean, onPress: () => void) => (
    <button
      type="button"
      aria-expanded={d ? open : undefined}
      aria-controls={d ? `${ids}-provenance` : undefined}
      aria-haspopup={d ? undefined : "dialog"}
      onClick={onPress}
      // `.ds`: body ink and a dotted rule. Its hit area is its row's full height (`cell`), inside the
      // foot: the board's `.tap` (12px either way) would overflow the card foot's 9px.
      className={`${cell} bg-transparent border-0 px-0 cursor-pointer whitespace-nowrap font-mono text-[11px] leading-[1.7] ${
        d && open ? "text-[color:var(--fg)]" : "text-[color:var(--fg-body)]"
      }`}
    >
      <span className="inline-flex items-center [border-bottom:1px_dotted_var(--fg-faint)]">
        <span>{label}</span>
        {/* The card's foot sets the glyph in the label's ink (`.ft`); the quiet strip in R1's smaller,
            fainter caret (`.sl .ds .car`). */}
        <span aria-hidden className={quiet ? "ml-[4px] text-[9px] text-[color:var(--fg-faint)]" : "ml-[0.5ch]"}>
          {d && open ? copy.disclosureOpen : copy.disclosureClosed}
        </span>
      </span>
    </button>
  );

  const segments: { key: string; node: ReactNode }[] = [];
  if (facts.version) {
    segments.push({
      key: "version",
      node: <VersionSegment className={cell} full={deckVersioningCopy.pending.versionLine(facts.version.number, formatDeckDate(facts.version.committedAt, zone))} short={deckVersioningCopy.pending.versionLineShort(facts.version.number, formatPlayed(facts.version.committedAt, new Date(), zone))} />,
    });
  }
  else if (facts.noVersion && !quiet) segments.push({ key: "version", node: <span className={cell}>{copy.noVersion}</span> });
  if (hasNearCombos(facts)) {
    segments.push({ key: "combos", node: <NearCombosSegment className={cell} quiet={quiet} count={facts.nearCombos.count} onOpen={facts.nearCombos.onOpen} /> });
  }
  else if (facts.nearCombosWaiting) segments.push({ key: "combos", node: <NearCombosWaiting className={cell} quiet={quiet} /> });
  if (hasTokens(facts)) {
    segments.push({ key: "tokens", node: <TokensSegment className={cell} quiet={quiet} count={facts.tokens.count} makers={facts.tokens.makers} onOpen={facts.tokens.onOpen} /> });
  }
  if (facts.proxies > 0) segments.push({ key: "proxies", node: <span className={cell}>{proxyCopy.deckHeader.line(facts.proxies)}</span> });
  if (facts.provenance) {
    segments.push({
      key: "provenance",
      node: segmentPress(topOffCopy.ledger.header(String(facts.provenance.count)), true, () => setOpen((o) => !o)),
    });
  }
  if (facts.otherDrafts) {
    segments.push({
      key: "drafts",
      node: segmentPress(availabilityCopy.deckRollup.softFoot(facts.otherDrafts.count), false, facts.otherDrafts.onOpen),
    });
  }

  // The card's foot sits on its own ground under a rule; the quiet strip is that ground already.
  const ground = quiet ? "" : "bg-[color:color-mix(in_srgb,var(--bg)_40%,var(--surface-rail))]";
  const pad = quiet ? "px-[16px] md:px-[30px]" : "px-[14px] md:px-[16px]";
  const panel = `${ground} ${pad} pt-[4px] pb-[12px] [border-top:1px_solid_var(--border)]`;
  return (
    <>
      <div
        ref={rowRef}
        data-todo-foot
        className={`flex flex-wrap items-center gap-x-[5px] ${ground} ${pad} ${
          quiet ? "" : "[border-top:1px_solid_var(--border)]"
        } font-mono text-[11px] leading-[1.7] text-[color:var(--fg-faint)]`}
      >
        {/* Each segment after the first carries its own leading `·`, joined to it by a no-break space, and never
            breaks inside (Small items 7, addendum 7, `Dates.dc.html`), and a segment that wraps drops its dot (R1b,
            `useLineStartDots`), so no line starts or ends with one. The 5px before the dot is the row's
            column gap, which a wrapped line does not draw at its start. */}
        {segments.map((s, i) => (
          <Fragment key={s.key}>
          {i > 0 && <span aria-hidden data-foot-break className="h-0 basis-full" style={{ display: "none" }} />}
          <span data-foot-segment className="flex items-center whitespace-nowrap">
            {i > 0 && (
              <span aria-hidden data-foot-separator className={`${cell} text-[color:var(--fg-locked)]`}>
                {`${copy.footSeparator}\u00a0`}
              </span>
            )}
            {s.node}
          </span>
          </Fragment>
        ))}
      </div>
      {/* The ledger panel stays MOUNTED while closed, `hidden` (out of the accessibility tree and the tab
          order): the ledger holds each line's undo in flight and the refusal it reports, and a
          toggle that unmounted it would re-enable an Undo whose request is still running and drop
          that request's error. `aria-controls` always points at a mounted panel. */}
      {facts.provenance && (
        <div id={`${ids}-provenance`} hidden={!open} className={panel}>
          {facts.provenance.panel}
        </div>
      )}
    </>
  );
}

/**
 * R1b (Hugh, 2026-12-20): a segment that wraps to a new line drops its leading `·`; the dot only ever sits between two
 * items on the same line. Measured after layout, on every resize and whenever the segments change: every dot is shown
 * and every break hidden, then each segment's middle is read in order, and a segment whose middle sits lower than the
 * one before it drops its dot. If it would then fit back on the line above, its zero-height break (`data-foot-break`)
 * keeps it below, so the dot never decides the wrap. `present` is whether the row is drawn: the foot returns null with
 * no segments, and the observers attach when the row first mounts.
 */
function useLineStartDots(present: boolean) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const row = ref.current;
    if (!row) return;
    const place = () => {
      const segs = [...row.querySelectorAll<HTMLElement>("[data-foot-segment]")];
      const dots = segs.map((s) => s.querySelector<HTMLElement>("[data-foot-separator]"));
      const breaks = segs.map((s) => s.previousElementSibling as HTMLElement | null);
      dots.forEach((d) => { if (d) d.style.display = ""; });
      breaks.forEach((b) => { if (b?.dataset.footBreak !== undefined) b.style.display = "none"; });
      // In order, since each change moves the segments after it: a segment its dot pushes to a new
      // line drops the dot; if it would then fit back on the line above, a zero-height break keeps
      // it below, so the dot never decides the wrap and no line starts with one.
      // Segments differ in height (a glyph, a press's padding) and sit centred, so a line is read off
      // each segment's middle, not its top.
      const mid = (el: HTMLElement) => el.offsetTop + el.offsetHeight / 2;
      const below = (i: number) => mid(segs[i]) > mid(segs[i - 1]) + 4;
      for (let i = 1; i < segs.length; i++) {
        const d = dots[i];
        if (!d || !below(i)) continue;
        d.style.display = "none";
        const b = breaks[i];
        if (!below(i) && b?.dataset.footBreak !== undefined) b.style.display = "";
      }
    };
    place();
    const ro = new ResizeObserver(place);
    ro.observe(row);
    // Segments come and go with the facts (a version, a tokens line), which a resize does not see.
    const mo = new MutationObserver(place);
    mo.observe(row, { childList: true, subtree: true, characterData: true });
    return () => { ro.disconnect(); mo.disconnect(); };
  }, [present]);
  return ref;
}

/**
 * `∞ 5 combos one piece away ›` (combos close, call 1; `Deck-Page.dc.html` `.sl .cbs`): the glyph at
 * 13px in `--fact` with its glow, the words in body ink, a faint caret, one dotted rule under all
 * three. Its own drawing, not `segmentPress`'s: the board sets it apart from the shipped segments,
 * which keep theirs. The press opens a dialog (the list sheet). On a coarse pointer the hit is 44px
 * tall: in the quiet strip by `TOUCH_HIT`, past the line without growing it; in the to-do card's
 * foot by real padding (`CARD_FOOT_TOUCH`), because the card clips (`overflow-hidden`) and would cut
 * a hit that reaches past its edge. The card's foot grows by those few pixels on touch alone.
 */
// 11px at line-height 1.7 is ~18.7px; 13px above and below makes the button itself 44 tall.
const CARD_FOOT_TOUCH = "[@media(pointer:coarse)]:py-[13px]";
/** The short form below `md`, the full wording from `md` up: chosen by CSS, so the server and the browser print the same markup. */
function ShortOrFull({ short, full }: { short: string; full: string }) {
  return (
    <>
      <span className="md:hidden">{short}</span>
      <span className="hidden md:inline">{full}</span>
    </>
  );
}

function LinkSegment({ glyph, label, short, caret, onOpen, className, quiet, marker, popup }: { glyph: ReactNode; label: string; short: string; caret: string; onOpen: () => void; className: string; quiet: boolean; marker: string; popup?: boolean }) {
  return (
    <button
      type="button"
      aria-haspopup={popup ? "dialog" : undefined}
      // The short form is all a phone draws, so the full sentence is the press's accessible name on both.
      aria-label={label}
      onClick={onOpen}
      {...{ [marker]: "" }}
      className={`${className} ${quiet ? TOUCH_HIT : CARD_FOOT_TOUCH} inline-flex items-center bg-transparent border-0 px-0 cursor-pointer whitespace-nowrap font-mono text-[11px] leading-[1.7] text-[color:var(--fg-body)]`}
    >
      <span className="inline-flex items-center gap-[6px] whitespace-nowrap [border-bottom:1px_dotted_var(--fg-faint)]">
        {glyph}
        <span><ShortOrFull short={short} full={label} /></span>
        <span aria-hidden className="ml-[2px] text-[color:var(--fg-faint)]">{caret}</span>
      </span>
    </button>
  );
}

function NearCombosSegment({ count, onOpen, className, quiet }: { count: number; onOpen: () => void; className: string; quiet: boolean }) {
  return <LinkSegment glyph={<ComboGlyph size={13} />} label={combosCloseCopy.segment(count)} short={combosCloseCopy.segmentShort(count)} caret={combosCloseCopy.caret} onOpen={onOpen} className={className} quiet={quiet} marker="data-combos-close" popup />;
}

/** The segment's glyph and a shape for its words, in the segment's own box. */
function NearCombosWaiting({ className, quiet }: { className: string; quiet: boolean }) {
  return (
    <span aria-hidden data-combos-waiting="" className={`${className} ${quiet ? "" : CARD_FOOT_TOUCH} anim-skeleton inline-flex items-center gap-[6px]`}>
      <ComboGlyph size={13} />
      <span className={`${BAR} inline-block h-[9px] w-[70px] md:w-[158px]`} />
      {"\u00a0"}
    </span>
  );
}

/**
 * `◎ 4 tokens from 7 cards ›`: after the combos, drawn like them (`LinkSegment`). A link, not a figure: its press
 * lands on the Tokens group (`landOnDeckTokens`) from any panel, and it moves no count or status.
 */
function TokensSegment({ count, makers, onOpen, className, quiet }: { count: number; makers: number; onOpen: () => void; className: string; quiet: boolean }) {
  return <LinkSegment glyph={<TokenGlyph />} label={tokensCopy.statusLine.segment(count, makers)} short={tokensCopy.statusLine.segmentShort(count)} caret={tokensCopy.statusLine.caret} onOpen={onOpen} className={className} quiet={quiet} marker="data-tokens-segment" />;
}

/** The committed version line, and where a commit lands. Focusable but not a tab stop
 *  (`tabIndex={-1}`): a statement, not a control, reachable programmatically once, the paint after
 *  the commit sheet or a discard navigated here. See `COMMIT_RECEIPT_HASH` for why that matters. */
function VersionSegment({ full, short, className }: { full: string; short: string; className: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const hash = window.location.hash;
    if (hash !== COMMIT_RECEIPT_HASH && hash !== DISCARD_RECEIPT_HASH) return;
    // The shell has just put the page at its top (`builder-shell.tsx`): focus names the line without moving the page off it.
    ref.current?.focus({ preventScroll: true });
    // `replaceState`, so the receipt does not become an entry the reader can go back to and re-fire.
    mirrorUrl(`${window.location.pathname}${window.location.search}`);
  }, []);
  return (
    <span ref={ref} tabIndex={-1} className={`${className} outline-none`}>
      <ShortOrFull short={short} full={full} />
    </span>
  );
}
