"use client";
// Suggested changes for a player whose credits cannot start a run (Hugh, 2026-12-25): the tool's tile is inert and says so,
// and the panel draws this in the form's place, so nobody fills in a form they cannot send. Both name the way to more
// credits and the free tool that also finds cards (Consider).

import Link from "next/link";
import { createContext, useContext } from "react";

import { suggestedChangesV2Copy } from "../../lib/copy/suggested-changes-v2";
import type { Allowance } from "../../lib/model/allowance-rule";
import { creditShortStanding } from "../../lib/model/credit-line";
import { runHold } from "../../lib/tuning/v2/hold";
import { PendingReporter } from "../shell/pending-reporter";
import { ArrowLabel } from "../ui/chevron";
import { BUY_HREF } from "../ui/get-more-link";
import { CreditsText } from "../ui/credits-text";

const copy = suggestedChangesV2Copy.hold;

/** What the Tuning hub knows for the panel: the allowance its tile is held on, so the panel's first paint is already the
 *  hold rather than the form's loading shape, and the press that opens Consider. */
const HubHoldContext = createContext<{ held: Allowance | null; openConsider: (() => void) | null }>({ held: null, openConsider: null });
export const HubHoldProvider = HubHoldContext.Provider;
export const useHubHold = () => useContext(HubHoldContext);

const LINK = "inline-flex min-h-[44px] w-fit items-center font-mono text-[11.5px] text-[color:var(--accent-text)] underline decoration-[color:var(--accent-shadow)] underline-offset-[4px] md:min-h-[32px]";

/** What the player holds, then the ways on. */
export function HoldWays({ allowance, onConsider }: { allowance: Allowance; onConsider: (() => void) | null }) {
  const credits = allowance.weekly ? (allowance.payments ? copy.getOrEarn : copy.earn) : allowance.payments ? copy.get : null;
  return (
    <>
      <span data-sc-hold-standing="" className="font-mono text-[10.5px] leading-[1.6]" style={{ color: "var(--fg-faint)" }}>
        <CreditsText text={creditShortStanding(allowance)} />
      </span>
      <span className="flex flex-wrap gap-x-[18px]">
        {credits ? (
          <Link href={BUY_HREF} data-sc-hold-credits="" className={LINK}>
            <ArrowLabel>{credits}</ArrowLabel>
            <PendingReporter href={BUY_HREF} />
          </Link>
        ) : null}
        {onConsider ? (
          <button type="button" data-sc-hold-consider="" onClick={onConsider} className={LINK}>
            <ArrowLabel>{copy.consider}</ArrowLabel>
          </button>
        ) : null}
      </span>
    </>
  );
}

/** In the form's place, in the tool's own panel: a shortcut to the tool, or `New run` from a run's results. */
export function SuggestedHold({ allowance }: { allowance: Allowance }) {
  const { openConsider } = useHubHold();
  const hold = runHold(allowance);
  if (hold === null) return null;
  return (
    <div data-sc-hold={hold} className="mt-[10px] flex flex-col gap-[6px]">
      <p className="text-[13px] leading-[1.55] md:text-[13.5px]" style={{ color: "var(--fg-body)", textWrap: "pretty" }}>
        {copy.line[hold]}{openConsider ? ` ${copy.free}` : ""}
      </p>
      <HoldWays allowance={allowance} onConsider={openConsider} />
    </div>
  );
}
