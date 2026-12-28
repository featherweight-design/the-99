// Global Degraded Banner (§Global Degraded Banner).
// Amber left-border banner shown when degraded===true.
// Desktop: flex row with the warning mark, text block, Retry button.
// Mobile: flex row with the warning mark, text column, no separate button slot.
// Retry action: <form action={retryRecs}> secondary button.

import { retryRecs } from "../../app/commanders/actions";
import { availabilityCopy } from "../../lib/copy/availability";
import { commandersCopy } from "../../lib/copy/commanders";
import { RetryGhost, RetryLink } from "./retry-submit";
import { WarningMark } from "../ui/warning-mark";

/**
 * `synergy` is EDHREC down, `availability` the deck read, `both` the pair.
 *
 * There is never more than one banner. Two failures stack into `both` rather
 * than rendering twice, because to the player they are one "try again" and
 * `retryRecs` already re-runs the whole page.
 */
export type DegradedVariant = "synergy" | "availability" | "both";

/**
 * The synergy variant's lines are `commandersCopy.degradedSynergy`, the other
 * variants' `availabilityCopy.degraded`. Its two widths carry DIFFERENT body copy
 * and button words, each under its own key.
 */
export function DegradedBanner({
  variant = "synergy",
  partial = false,
  held = false,
}: {
  variant?: DegradedVariant;
  /** True when only some of the listed commanders lost their synergy data. The
      banner is raised when any row is degraded, so the sentence names how many. */
  partial?: boolean;
  /** Drawn on the admin's preview screens: Retry has no action, so a press before hydration cannot clear the admin's own scores. */
  held?: boolean;
}) {
  const { degraded } = availabilityCopy;
  // Every per-variant choice below keys off `variant` and never off whether
  // some other string came back non-empty. Copy is data: an editor emptying one
  // key should blank that line, not silently switch a button's label.
  const synergy = variant === "synergy";
  // The heading is the deck-read failure in both new variants, because that is
  // the one the player can see a control change for: `What's free` goes struck
  // and unselectable, while EDHREC being unreachable changes no affordance.
  const heading = synergy ? commandersCopy.degradedSynergy.heading : degraded.heading;
  const bothBody = partial ? degraded.bodyWithSomeSynergy : degraded.bodyWithSynergy;
  const mobileBody = synergy
    ? partial
      ? commandersCopy.degradedSynergy.bodySome
      : commandersCopy.degradedSynergy.body
    : variant === "both"
      ? bothBody
      : degraded.body;
  const desktopBody = synergy
    ? partial
      ? commandersCopy.degradedSynergy.bodyWideSome
      : commandersCopy.degradedSynergy.bodyWide
    : variant === "both"
      ? bothBody
      : degraded.body;
  const mobileRetry = synergy ? commandersCopy.degradedSynergy.retry : degraded.retry;
  const desktopRetry = synergy ? commandersCopy.degradedSynergy.retryNow : degraded.retry;

  return (
    <>
      {/* ── Mobile ── */}
      <div
        className="sm:hidden flex items-start gap-[10px] rounded-[10px] p-[11px_13px]"
        style={{
          background: "var(--elevated-hover)",
          border: "1px solid var(--border-strong)",
          borderLeft: "3px solid var(--warning)",
        }}
      >
        <WarningMark className="text-[12.5px] leading-[1.5]" />

        <div className="flex-1 min-w-0">
          <p className="m-0" style={{ fontSize: 12.5, lineHeight: 1.5, color: "var(--fg)", fontWeight: 500 }}>
            {heading}
          </p>
          <div
            className="m-0"
            style={{ fontSize: 11.5, color: "var(--fg-muted)", lineHeight: 1.5, marginTop: 2 }}
          >
            {mobileBody}{" "}
            <form action={held ? undefined : retryRecs} className="inline">
              <RetryLink fontSize={11.5}>{mobileRetry}</RetryLink>
            </form>
          </div>
        </div>
      </div>

      {/* ── Desktop ── */}
      <div
        className="hidden sm:flex items-start gap-[12px] rounded-[12px] p-[16px_20px]"
        style={{
          margin: "20px 34px 0",
          background: "var(--elevated-hover)",
          border: "1px solid var(--border-strong)",
          borderLeft: "3px solid var(--warning)",
        }}
      >
        <WarningMark className="text-[15px] leading-[1.5]" />

        {/* Text block */}
        <div className="flex-1 min-w-0">
          <p className="m-0" style={{ fontSize: 15, lineHeight: 1.5, color: "var(--fg)", fontWeight: 600 }}>
            {heading}
          </p>
          <p
            className="m-0"
            style={{ fontSize: 13, color: "var(--fg-body)", lineHeight: 1.55, marginTop: 3 }}
          >
            {desktopBody}
          </p>
        </div>

        {/* Retry button */}
        <form action={held ? undefined : retryRecs}>
          {/* brand focus-visible outline treatment inherited from globals.css */}
          <RetryGhost className="flex-none text-[13px] p-[10px_18px]">{desktopRetry}</RetryGhost>
        </form>
      </div>
    </>
  );
}
