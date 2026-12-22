"use client";
// The bottom sheet, once.
//
// Four surfaces drew this same chrome independently — `filter-panel.tsx`, the
// commander rack's filter sheet, the deck filter sheet and the collection filter
// sheet — and two of them drew it without the gesture. `DeckFilterSheet` and
// `CollectionFilterSheet` drew a handle that did nothing, so the same control on
// two routes answered a drag differently — dismissing on `/commanders`, inert on
// `/decks` and `/collection`. The gesture is the whole of what they were
// missing; both already held the page, through `useDialogA11y`. That is the
// divergence a reader feels on a phone and a diff cannot show.
//
// WHAT THIS OWNS: the scrim, the panel and its box, and the drag handle with its
// 80px dismissal. A caller renders its own body and footer.
//
// NOT the scroll lock, though an earlier draft of this took it. Every caller
// already holds the page — the deck and collection sheets through
// `useDialogA11y`, which locks by default, and the rack and `filter-panel`
// through `useScrollLock` directly, both having their own focus policy — so a
// lock here was a SECOND counted lock per sheet rather than a fix. The locks are counted,
// so nothing visibly broke; it was simply an owner too many, and the claim that
// two routes gained the behaviour was wrong. One owner, and it is the a11y
// layer that already had it.
//
// WHAT IT ALSO DOES NOT OWN, FOR NOW: the box. Two vocabularies are in the
// tree — `filter-panel` and the rack draw 16px on `--surface-rail`,
// while the deck and collection sheets draw 22px on `--surface-inset` —
// and the chassis handoff specifies only the ANCHORED panel (280px,
// `--surface-rail`, 16px), never the sheet. So the difference is an undrawn
// detail answered twice rather than a spec violation, and picking one here
// would repaint two routes on my own authority. `panelClassName` and
// `scrimClassName` let a caller keep what it draws today; the default is the
// handoff's panel vocabulary, since the sheet and the panel are two forms of
// one control. Collapsing the two is a design ruling, not a refactor.
//
// WHAT IT DELIBERATELY DOES NOT OWN: focus. The three sheets each keep a
// different, documented focus policy — the rack traps focus itself because it
// owns its Escape and its drag dismissal, `FilterPanel` holds DOM focus on its
// search field by design, and the collection sheet takes `useDialogA11y`
// wholesale. A shell that imposed one would break at least one of them, so it
// takes the `panelRef` and `onKeyDown` a caller has already decided on.
//
// THE KEYBOARD (Hugh's modal rule, part D). Every open sheet frames the VISIBLE window on the phone
// (`useVisualViewportFrame`, ui/visual-viewport.ts), not only those whose body holds a field. The seat picker,
// the deck filter sheet and the issue inspector carry a search, and a field could arrive in any body later; with
// no keyboard the visual viewport is the layout one, so the framing draws nothing different, and its cost is
// two listeners while the sheet is open. Opting in per caller would leave the next sheet to grow a field with its
// actions behind the keyboard. The default panel is lifted to the visual viewport's bottom (`VV_BOTTOM`) and
// capped by it; a caller's frame is made the visible window (`VV_FRAME`) and its panel keeps its own cap.
import { useState, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import { inertExemptProps, useInertPage } from "@/lib/a11y/inert-page";
import { FLOOR_DESKTOP, FLOOR_PHONE, HELD_NARROW, HELD_PHONE } from "./held-height";
import { DRAG_DISMISS_PX, useSheetDrag } from "./sheet-drag";
import { useSheetHost } from "./sheet-host";
import { TOUCH_HIT } from "./touch-hit";
import { useVisualViewportFrame, VV_BOTTOM, VV_FRAME } from "./visual-viewport";

const PANEL_AT = `fixed inset-x-0 bottom-0 ${VV_BOTTOM} z-50`;
const PANEL_LOOK =
  "rounded-t-[16px] border-x-0 border-b-0 border-t border-solid border-[color:var(--border-strong)] bg-[color:var(--surface-rail)] shadow-[0_-20px_50px_rgba(0,0,0,0.5)] anim-sheet-in";

/** Exported for a caller whose board redraws the box's radius, ink or shadow (`twMerge` over it). */
export const PANEL =
  `${PANEL_AT} flex max-h-[78dvh] max-md:max-h-[min(78dvh,calc(var(--vv-h,100dvh)*0.78))] flex-col ${PANEL_LOOK}`;

/** The same box at one held height (`hold`): 52px below the top on a phone, 640px where a sheet still draws past `md`. */
const PANEL_HELD = `${PANEL_AT} flex ${HELD_PHONE} ${HELD_NARROW} flex-col ${PANEL_LOOK}`;

const SCRIM = "fixed inset-0 z-40 bg-[color-mix(in_oklab,var(--bg)_72%,transparent)]";

const HANDLE = "flex touch-none justify-center pt-[9px] pb-[4px]";
const HANDLE_BAR = "h-[4px] w-[36px] rounded-full bg-[color:var(--border-strong)]";

export type SheetProps = {
  open: boolean;
  /** Dismiss. The scrim, the ✕, the handle drag and Escape are one action. */
  onDismiss: () => void;
  /** The panel's name. Omit only when `ariaLabelledBy` names it from an element the sheet draws. */
  ariaLabel?: string;
  /** Names the panel from an element inside it (a head that already says what the sheet is about). Wins over `ariaLabel`. */
  ariaLabelledBy?: string;
  /** The panel's id, for a trigger's `aria-controls`. */
  id?: string;
  /** The scrolling body, for a caller that measures or watches its scroll (a capped list's fade). */
  bodyRef?: RefObject<HTMLDivElement | null>;
  /**
   * The row above the body. A slot rather than a title string: the sheets
   * legitimately differ here — `filter-panel` draws a count badge and a ✕, while
   * the rack, the deck sheet and the collection sheet each draw a live match
   * sentence and keep their one dismiss control in the footer — and each is
   * specified copy. `SheetHeader` below is the badge-and-✕ form, for the one
   * surface whose design calls for it.
   */
  header?: ReactNode;
  /** The caller's panel ref, so its own focus policy still reaches the panel. */
  panelRef?: RefObject<HTMLDivElement | null>;
  onKeyDown?: (event: React.KeyboardEvent) => void;
  /**
   * Mark the panel inert. For a sheet that opens a second `aria-modal` surface
   * over itself: its controls stay mounted for layout, and a focus trap that
   * collects by query would otherwise reach the ones underneath.
   */
  inert?: boolean;
  children: ReactNode;
  /** Pinned below the body, outside the scroll region. */
  footer?: ReactNode;
  /** Override the panel's box. See the note above on the two vocabularies. */
  panelClassName?: string;
  /** Override the scrim's ink. Same reason. */
  scrimClassName?: string;
  /** Override the handle's wrapper — its padding is what sets content offset. */
  handleClassName?: string;
  /** Override the handle bar itself. The routes differ: 36px round, 38px 2px. */
  handleBarClassName?: string;
  /** Wraps scrim and panel — for a caller that gates the sheet on a breakpoint. */
  frameClassName?: string;
  /**
   * Portal the sheet out of wherever it was opened from (collection surfaces E1). Opt-in: a
   * sheet opened from a STICKY head is fixed inside that head's stacking context, and the tab
   * bar paints over it. See `sheet-host.ts`.
   */
  portal?: boolean;
  /**
   * Rendered as a SIBLING of the panel, inside the frame. For a second
   * `aria-modal` surface stacked over this one: nested inside an `inert` panel
   * it would be taken out of the accessibility tree, unreachable by the very
   * readers the trap exists for.
   */
  beside?: ReactNode;
  /**
   * Let the HEADER start a drag as well as the handle. Off by default, so
   * every sheet that does not ask keeps a handle-only gesture.
   *
   * Not done by stretching the handle's wrapper over the header: that wrapper
   * is `aria-hidden`, and a header inside it would take the title and every
   * control in it out of the accessibility tree. The header gets its own
   * `touch-none` wrapper with the same pointer handlers instead, and a press
   * that lands on an interactive element inside it (see `NO_DRAG`) is left to
   * that element, so a ✕, a tab or a field in the header still works.
   */
  headerDrag?: boolean;
  /**
   * A HELD height, in px, that the caller has measured. The sheet takes this
   * height and keeps it whatever its body does afterwards; `undefined` (the
   * default) leaves the panel sized by its content as every other sheet is.
   *
   * The caller measures rather than the sheet because only the caller knows
   * what "the content" is: the issues inspector holds the height of the LONGER
   * of two tabs, one of which is not on screen when it opens.
   */
  height?: number;
  /**
   * One height from open to close, for a sheet whose content can change: a search, a list that loads
   * (docs/agents/sheet-height.md, S1). For the default panel; a caller with its own `panelClassName` puts the held class
   * in it.
   */
  hold?: boolean;
};

export function Sheet({
  open,
  onDismiss,
  ariaLabel,
  ariaLabelledBy,
  id,
  bodyRef,
  header,
  panelRef,
  onKeyDown,
  inert,
  children,
  footer,
  hold = false,
  panelClassName = hold ? PANEL_HELD : PANEL,
  scrimClassName = SCRIM,
  handleClassName = HANDLE,
  handleBarClassName = HANDLE_BAR,
  frameClassName,
  portal = false,
  beside,
  headerDrag = false,
  height,
}: SheetProps) {
  // Called on every render, open or not: a hook cannot sit behind the `open` early return.
  const host = useSheetHost(portal && open);
  // The page behind a modal sheet is inert while it is open (`lib/a11y/inert-page.ts`); it starts from the scrim, and the scrim and the panel (siblings) are exempt as one unit.
  const [scrimEl, setScrimEl] = useState<HTMLElement | null>(null);
  useInertPage(scrimEl, open);
  // The visible window, while open: on the caller's frame when it has one, else on the panel (above).
  const visible = useVisualViewportFrame(open);
  // The handle's gesture and its 80px dismissal are `useSheetDrag`'s, shared with every surface that draws a handle.
  const drag = useSheetDrag(open, onDismiss);

  // Closed returns null rather than hiding: a hidden duplicate would put a
  // second copy of every control in the accessibility tree, which is the rule
  // the rack's sheet states first and the one most easily lost in a rewrite.
  if (!open) return null;

  const panelStyle: React.CSSProperties | undefined =
    height === undefined && !drag.gestured && (frameClassName || !visible)
      ? undefined
      : {
          ...(frameClassName ? null : visible),
          ...(height !== undefined ? { height: `${height}px` } : null),
          ...drag.style,
        };

  const body = (
    <>
      <div ref={setScrimEl} role="presentation" onClick={onDismiss} className={scrimClassName} {...inertExemptProps} />
      <div
        ref={panelRef}
        {...inertExemptProps}
        role="dialog"
        aria-modal="true"
        tabIndex={-1}
        id={id}
        aria-label={ariaLabelledBy ? undefined : ariaLabel}
        aria-labelledby={ariaLabelledBy}
        onKeyDown={onKeyDown}
        inert={inert}
        // The minimum every sheet has (docs/agents/sheet-height.md, M1), here so a caller's own box has it too.
        className={`${panelClassName} ${FLOOR_PHONE} ${FLOOR_DESKTOP}`}
        // The drag offset is per-pixel and only exists mid-gesture, so it cannot
        // be a class. Not colour or border — the inline-style rule is about
        // styles that outrank hover: utilities.
        // Truthiness, not `> 0`: the clamp above is the one place the drag is
        // bounded, and a second guard here would mask it — an upward drag that
        // reached this with a negative offset would be silently ignored rather
        // than caught.
        // `animation: none` while dragging. The default panel arrives under
        // `anim-sheet-in`, which animates `transform` for a beat and then `--motion-duration` — and a CSS
        // animation outranks a normal inline transform, so a drag begun inside
        // that window updated `dragY` while the panel sat still. Neither current
        // adopter uses the default class, so this is a trap set for the next one.
        style={panelStyle}
      >
        {/* Drag handle. `aria-hidden` and unfocusable on purpose: the ✕ below is
            the one accessible close control, and two identically-labelled
            buttons in a row is a defect. */}
        <div
          aria-hidden
          {...drag.handle}
          className={handleClassName}
        >
          <span className={handleBarClassName} />
        </div>

        {headerDrag && header !== undefined ? (
          // NOT aria-hidden, unlike the handle: this wraps the title.
          <div
            {...drag.head}
            className="touch-none"
            data-sheet-drag="header"
          >
            {header}
          </div>
        ) : (
          header
        )}

        {/* `overscroll-contain` (Hugh, 2026-10-03): without it, scrolling this region to
            either end lets the gesture chain into the page behind the sheet — the shared
            body wrapper for every `Sheet` consumer, so one fix here covers them all. */}
        <div ref={bodyRef} className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain">{children}</div>
        {footer}
      </div>
      {/* A second modal stacked over this sheet: a sibling of the panel, so it is exempt like the panel (`inert-page.ts`). */}
      {beside ? (
        <div {...inertExemptProps} className="contents">
          {beside}
        </div>
      ) : null}
    </>
  );

  const node = frameClassName ? (
    <div className={`${frameClassName} ${VV_FRAME}`} style={visible} data-sheet-frame="">
      {body}
    </div>
  ) : (
    body
  );
  if (!portal) return node;
  // The host exists on the client from the first render; it is null only on the server,
  // which never opens a sheet.
  return host ? createPortal(node, host) : null;
}

export { DRAG_DISMISS_PX };

/**
 * The badge-and-✕ header, for the sheets whose design calls for one.
 *
 * Separate from `Sheet` so a sheet with a different header — the deck sheet's
 * match sentence, for instance — is not forced to grow a second close control.
 * Two identically-purposed dismiss controls in one row is a defect, which is
 * also why the drag handle is `aria-hidden`.
 */
export function SheetHeader({
  title,
  badge,
  closeLabel,
  onDismiss,
}: {
  title: string;
  /** Active-filter count beside the title. Hidden when 0. */
  badge?: number;
  closeLabel: string;
  onDismiss: () => void;
}) {
  return (
    <div className="flex items-center justify-between px-[16px] pt-[4px] pb-[10px]">
      <h2 className="m-0 font-display text-[18px] font-semibold text-[color:var(--fg)]">
        {title}
        {badge !== undefined && badge > 0 && (
          <span className="ml-[8px] rounded-full bg-[color:var(--accent)] px-[8px] py-px align-middle font-mono text-[12px] font-semibold text-[color:var(--bg)]">
            {badge}
          </span>
        )}
      </h2>
      <button
        type="button"
        onClick={onDismiss}
        aria-label={closeLabel}
        // The 30px plate keeps the handoff's size; a coarse pointer gets its 44px hit past it.
        className={`${TOUCH_HIT} flex h-[30px] w-[30px] items-center justify-center rounded-full border border-solid border-[color:var(--border-strong)] bg-[color:var(--surface-raised)] text-[13px] text-[color:var(--fg-muted)]`}
      >
        ✕
      </button>
    </div>
  );
}
