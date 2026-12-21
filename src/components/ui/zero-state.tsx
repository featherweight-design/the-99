"use client";
// The app's one filtered-empty state: a list the reader narrowed to nothing,
// under a filter chassis that is still on screen. Both commanders lanes and
// /collection draw it (small items 2, item 6a: the commanders geometry won).
// Each surface keeps its own words; this owns only the shape.
//
// Not `EmptyState` (./empty-state.tsx): that is the token-only shell for a
// page with nothing in it at all (an empty collection, a set page, the error
// notice), whose surfaces size their own type. This one fixes its geometry, because
// sharing that geometry is the point.

import type { ReactNode } from "react";
import { DiamondRule } from "./diamond-rule";

/** The shared shape: rule, heading, one sentence, and at most two affordances.
    The buttons stack full-width at 48px on the phone and sit side by side at
    32px from `sm:` up — one element per button with responsive classes, so each
    sentence and each label exists exactly once in the document. */
export function ZeroState({
  heading,
  body,
  primary,
  secondary,
  mark,
  foot,
}: {
  heading: string;
  body: ReactNode;
  primary?: ReactNode;
  secondary?: ReactNode;
  /** In place of the diamond rule, for a list that is empty rather than filtered to nothing (Collection › History). */
  mark?: ReactNode;
  /** A quiet line under the presses, at every width (a held state's `1 match, 0 shown`). */
  foot?: ReactNode;
}) {
  return (
    // `flex-1` + centred: the state grows into whatever the viewport left after
    // the rack, so it sits in the middle of a tall screen rather than clinging
    // to the controls with the page empty below it.
    <div className="flex flex-1 flex-col items-center justify-center gap-[12px] px-[22px] pt-[40px] pb-[40px] text-center sm:pt-[34px] sm:pb-[38px]">
      {mark ?? <DiamondRule />}
      <h2 className="font-display m-0 text-[19px] font-semibold text-[color:var(--fg)]">
        {heading}
      </h2>
      <p className="m-0 text-[13.5px] leading-[1.6] text-[color:var(--fg-muted)] sm:max-w-[520px]">
        {body}
      </p>
      {primary || secondary ? (
        <div className="mt-[6px] flex w-full flex-col gap-[9px] self-stretch sm:mt-[4px] sm:w-auto sm:flex-row sm:self-auto">
          {primary}
          {secondary}
        </div>
      ) : null}
      {foot}
    </div>
  );
}

/** Shared button geometry: 48px full-width on the phone, 32px hugging its label
    from `sm:` up. The primitives own fill, border and type family; height,
    padding and size are the caller's, which is what these two constants are. */
export const ZERO_PRIMARY =
  "inline-flex items-center justify-center h-[48px] rounded-[10px] text-[14px] " +
  "sm:h-[32px] sm:rounded-[8px] sm:px-[14px] sm:text-[12.5px]";
export const ZERO_SECONDARY =
  "inline-flex items-center justify-center h-[48px] rounded-[10px] text-[14px] " +
  "sm:h-[32px] sm:rounded-[8px] sm:px-[14px] sm:text-[12.5px]";
