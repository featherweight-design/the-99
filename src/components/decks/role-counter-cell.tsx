// Role Counter Cell — §Role Counter Strip — the cell IS the control (#184).
//
// A cell under target is a button that opens that role's shelf; a cell that has
// met its target is a figure with no action and no caption, unless it counts
// cards (small items 11, item 1): then it reads `cards →` and opens the list of
// them. A met cell with zero cards stays that figure. The nested anchor
// and the per-cell rationale disclosure are both gone: rationale moved up to
// one strip-level panel, which is what freed the cell face to be the target.
// 44px arrives for free from the cell height (62px phone / 72px desktop), so
// the caption can stay at 9-10px where it reads as a hint.
"use client";

import { roleCellState } from "../../lib/decks/mix";
import { addPanelCopy } from "../../lib/copy/decks-builder";
import { tuningHubShortcutsCopy } from "../../lib/copy/tuning-hub-shortcuts";
import { deckVersioningCopy } from "../../lib/copy/deck-versioning";
import { momentsCopy } from "../../lib/copy/moments";
import { useMomentAnchor } from "../moments/moments-provider";
import { ArrowLabel } from "../ui/chevron";

interface RoleCounterCellProps {
  label: string;
  /** The current count, or `null` when the count is not yet known (A3
   *  in-flight treatment). `0` is a real known zero and keeps the ordinary
   *  short-cell treatment.
   *
   *  No caller passes `null` today: the strip derives its counts from
   *  `computeRoleCounts`, which always resolves to a number. The treatment is
   *  built ahead of its consumer because any path that hands the cell an
   *  unknown count needs it, and drawing a zero there would be a real bar
   *  standing for no data. */
  have: number | null;
  target: number;
  advisory: boolean;
  /** Absent when there is no shelf to send the user to, which is a cell that
   *  has met its target or one that is short of a role Consider built no shelf
   *  for. */
  onSeeShelf?: () => void;
  /** Small items 11, item 1: open the cards this cell counts. The strip passes it only for a role AT or OVER its
   *  target with cards in it; an under-target cell keeps its shelf or suggest, and the land cell its balance press. */
  onSeeCards?: () => void;
  /** The land cell's other action (Tuning hub R3, `Land cell — balance mana`): open Mana Balance.
   *  `onSeeShelf` takes precedence, so a cell carries one action at most. */
  onBalanceMana?: () => void;
  /** N1 (discovery R3): open Suggested changes from a short cell with no shelf, on a deck at its body size. The
   *  slot's third claim: a shelf's `consider →` and the land cell's `balance mana →` both take it first. */
  onSuggest?: () => void;
  /** M4 (discovery R1): the deck is at its size, so `balance mana →` is Mana Balance's moment while it is drawn. */
  balanceMoment?: boolean;
  /** True when the deck was just filled (`deck.filled && autoCount > 0`). A
   *  short cell in this state takes `border-border-strong` in place of the
   *  default `border-border`. A met cell is unaffected. */
  justFilled?: boolean;
  /** The figure this role held in the newest committed version, when a draft has
   *  moved it. Takes the bottom-left slot the recommendation otherwise holds —
   *  and only when the figure actually moved, because "was 10" beside a 10 is a
   *  sentence that says nothing. The strip decides that; the cell just draws. */
  was?: number;
}

export function RoleCounterCell({
  label,
  have,
  target,
  advisory,
  onSeeShelf,
  onSeeCards,
  onBalanceMana,
  onSuggest,
  balanceMoment = false,
  justFilled = false,
  was,
}: RoleCounterCellProps) {
  const balance = onSeeShelf ? undefined : onBalanceMana;
  const suggest = onSeeShelf || balance ? undefined : onSuggest;
  const seeCards = onSeeShelf || balance || suggest ? undefined : onSeeCards;
  const manaMoment = useMomentAnchor("mana-balance", { eligible: balanceMoment, copy: momentsCopy.manaBalance, target: false }); // a shortcut, not the tool's target
  // A3: `have === null` means count is not yet known — in-flight treatment.
  // `have === 0` is a real known zero and follows the ordinary short path.
  const inFlight = have === null;
  const { figureColor, barColor, pct } = inFlight
    ? { figureColor: "var(--border-strong)", barColor: "", pct: 0 }
    : roleCellState({ have, target });
  const met = !inFlight && have >= target;

  /*
    §Role counter cell container
    mobile:  bg --surface-sunken, border 1px --border, br 7px, p 7px 2px 6px,
             text-center, min-height 62px
    desktop: br 9px, p 11px 14px, 72px tall
    Hover and pressed are drawn on the short cell only, because the met cell is
    not a control — they arrive as classes rather than inline style so the
    caption inside can follow the cell through group-hover / group-active.
  */
  // A4: a short cell in a just-filled deck takes border-border-strong at phone
  // only — desktop stays on the default border-border so the stronger hairline
  // reads as a phone-only affordance. The conditional replaces border-border
  // entirely so the original class does not linger beside the stronger one.
  const borderClass =
    !met && justFilled ? "border-border-strong md:border-border" : "border-border";
  const shell =
    "group flex-1 min-w-0 min-h-[62px] md:min-h-[72px] rounded-[7px] md:rounded-[9px] " +
    "pt-[7px] px-0 pb-[6px] md:px-[14px] md:py-[11px] text-center md:text-left " +
    `bg-surface-sunken border ${borderClass}`;
  const interactive =
    " cursor-pointer hover:bg-elevated-hover hover:border-border-strong " +
    "active:bg-bg active:border-accent-shadow transition-colors";

  const face = (
    <>
      {/* §Role counter cell — label.
          A3: drops to --fg-locked so the strip reads as not-yet rather than
          as five failed roles. */}
      <p
        className={
          "font-mono uppercase truncate overflow-hidden text-ellipsis " +
          "text-[8.5px] md:text-[10px] tracking-[0.06em] md:tracking-[0.1em] " +
          (inFlight ? "text-fg-locked" : "text-fg-faint")
        }
      >
        {label}
      </p>

      {/* §Role counter cell — current-count figure. The `/ target` denominator
          is desktop only; the phone cell carries the target on its `rec N`
          line instead, where there is room for it.
          A3: numerator is an em dash; denominator stays so the dash reads as
          pending rather than broken. */}
      <p
        className="font-mono font-semibold text-[13px] md:text-[16px] mt-[2px] md:mt-[3px]"
        style={{ color: figureColor }}
      >
        {inFlight ? "—" : have}
        {/* In flight the denominator drops to --border-dashed so the whole
            figure reads as not-yet rather than 0/target. */}
        <span
          className={
            "hidden md:inline font-normal text-[11px] " +
            (inFlight ? "text-border-dashed" : "text-fg-faint")
          }
        >
          {" "}
          / {target}
        </span>
      </p>

      {/* §Role counter cell — fill bar track (desktop only).
          A3: replaced by a dashed rule at height 0, carrying the margins the
          design specifies for it rather than the live track's. A rule is not a
          container, so there is nothing for a fill to be measured against. */}
      {inFlight ? (
        <div
          aria-hidden
          className="hidden md:block mt-[10px] mb-[11px]"
          style={{ height: 0, borderTop: "1px dashed var(--border-strong)" }}
        />
      ) : (
        <div
          className="hidden md:block rounded-full overflow-hidden mt-[8px] h-[5px] bg-elevated"
        >
          <div
            className="h-full rounded-full"
            style={{ width: `${pct}%`, background: barColor }}
          />
        </div>
      )}

      {/* §Role counter cell — caption row. Desktop sets `rec N` and the caption
          on one baseline; the phone stacks them. */}
      <div className="md:flex md:items-baseline md:justify-between md:gap-[8px] md:mt-[6px]">
        {/* In flight both widths drop to --border-dashed so the rec line is
            consistent with the em-dash numerator above it. */}
        <span
          className={
            "block font-mono text-[8px] md:text-[9px] " +
            (inFlight ? "text-border-dashed" : "text-fg-locked md:text-fg-faint")
          }
        >
          {was !== undefined
            ? deckVersioningCopy.pending.mixCellWas(was)
            : !inFlight && have > target
              ? addPanelCopy.strip.cellOver(have - target)
              : addPanelCopy.strip.rec(target, advisory)}
        </span>
        {onSeeShelf ? (
          <span className="block font-mono text-[9px] md:text-[10px] mt-[3px] md:mt-0 text-accent-text group-hover:text-accent-hover group-active:text-accent-mid transition-colors">
            <ArrowLabel tightOnPhone>{addPanelCopy.strip.cellLink}</ArrowLabel>
          </span>
        ) : balance ? (
          <span className="block font-mono text-[9px] md:text-[10px] mt-[3px] md:mt-0 text-accent-text group-hover:text-accent-hover group-active:text-accent-mid transition-colors">
            <span className="hidden md:inline"><ArrowLabel tightOnPhone>{tuningHubShortcutsCopy.balanceMana}</ArrowLabel></span>
            <span className="md:hidden"><ArrowLabel tightOnPhone>{tuningHubShortcutsCopy.balanceManaShort}</ArrowLabel></span>
          </span>
        ) : seeCards && !inFlight ? (
          <span className="block font-mono text-[9px] md:text-[10px] mt-[3px] md:mt-0 text-accent-text group-hover:text-accent-hover group-active:text-accent-mid transition-colors">
            <ArrowLabel tightOnPhone>{addPanelCopy.strip.cardsLink}</ArrowLabel>
          </span>
        ) : suggest && !inFlight ? (
          <span className="block font-mono text-[9px] md:text-[10px] mt-[3px] md:mt-0 text-accent-text group-hover:text-accent-hover group-active:text-accent-mid transition-colors">
            <span className="hidden md:inline"><ArrowLabel tightOnPhone>{addPanelCopy.strip.suggestLink}</ArrowLabel></span>
            <span className="md:hidden"><ArrowLabel tightOnPhone>{addPanelCopy.strip.suggestLinkShort}</ArrowLabel></span>
          </span>
        ) : (
          /* Whenever the cell is not a control — met, short with no shelf built
             for it, or handed no handler at all — the caption goes and a dash
             stands in its place, so the row keeps its rhythm and nothing offers
             a shelf it cannot open. The two widths disagree on the dash's tone;
             both are as drawn. */
          <span
            aria-hidden
            className="block font-mono text-[9px] md:text-[10px] mt-[3px] md:mt-0 text-border-strong md:text-border-dashed"
          >
            —
          </span>
        )}
      </div>
    </>
  );

  // The `was N` caption above is the only place the cell says a draft moved this
  // figure, and a caption inside a figure or a button is not part of its
  // accessible name. Both names take it so the move is spoken, not just seen.
  const named = (base: string) =>
    was !== undefined ? deckVersioningCopy.pending.mixCellWasA11y(base, was) : base;

  if (!onSeeShelf && balance) {
    return (
      <button
        type="button"
        onClick={balance}
        data-shortcut="balance-mana"
        {...manaMoment}
        aria-label={named(tuningHubShortcutsCopy.balanceManaAria(have ?? 0, target))}
        // The shipped interactive cell's border (design table, `Land cell — balance mana`).
        className={shell.replace(`border ${borderClass}`, "border border-border-strong") + interactive}
      >
        {face}
      </button>
    );
  }

  if (!onSeeShelf && suggest && !inFlight) {
    return (
      <button
        type="button"
        onClick={suggest}
        data-shortcut="suggested-changes"
        aria-label={named(addPanelCopy.strip.suggestAria(label, have ?? 0, target))}
        // The shipped interactive cell's border, as the land cell's `balance mana →` draws it (R3 design table, N1).
        className={shell.replace(`border ${borderClass}`, "border border-border-strong") + interactive}
      >
        {face}
      </button>
    );
  }

  if (!onSeeShelf && seeCards && !inFlight) {
    return (
      <button
        type="button"
        onClick={seeCards}
        data-shortcut="role-cards"
        aria-label={named(addPanelCopy.strip.cardsAria(label, have ?? 0, target))}
        className={shell.replace(`border ${borderClass}`, "border border-border-strong") + interactive}
      >
        {face}
      </button>
    );
  }

  if (!onSeeShelf) {
    return (
      <div
        role="figure"
        aria-label={named(addPanelCopy.strip.cellStaticAria(label, have, target))}
        className={shell}
      >
        {face}
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={onSeeShelf}
      aria-label={named(addPanelCopy.strip.cellLinkAria(label, have, target))}
      className={shell + interactive}
    >
      {face}
    </button>
  );
}
