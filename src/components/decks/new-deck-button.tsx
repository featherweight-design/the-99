"use client";

import { PrimaryButton } from "@/components/ui/button";
import { momentsCopy } from "../../lib/copy/moments";
import { refreshCopy } from "../../lib/copy/refresh";
import { useMomentAnchor } from "../moments/moments-context";

/**
 * The one filled button on the Decks surface. `PrimaryButton` renders a next/link
 * here rather than a button, because it is given an `href`.
 *
 * Phone puts it first in a full-width pair under the header row at the 44px
 * touch floor; desktop puts it last in the header row at 32px. The page draws
 * both and one shows, so each is its own anchor for the Guided build moment (M18),
 * and never its target: New deck is the way in, not the tool's own control.
 */
export function NewDeckButton({ moment = false }: { moment?: boolean }) {
  const guidedMoment = useMomentAnchor("guided-build", { eligible: moment, copy: momentsCopy.guidedBuild, target: false });
  return (
    <PrimaryButton
      {...guidedMoment}
      href="/decks/new"
      className="flex h-[44px] flex-auto items-center justify-center rounded-[10px] text-[14px] sm:h-[32px] sm:flex-none sm:justify-start sm:rounded-[8px] sm:px-[14px] sm:text-[12.5px]"
    >
      {refreshCopy.decks.newDeck}
    </PrimaryButton>
  );
}
