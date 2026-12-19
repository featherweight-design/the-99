"use client";

import { hideCommanderCopy } from "../../lib/copy/commander-explained";
import { MutationError } from "../ui/mutation-error";
import { TOUCH_HIT_INLINE } from "../ui/touch-hit";

/**
 * A refused hide or unhide, under the row that came back (error placement W3): the one error line and Try again beside
 * it. Try again is a small text button: its ring hugs the words (focus rule), its hit is the pseudo-element.
 */
export function RefusalLine({ message, onRetry, slug }: { message: string; onRetry: () => void; slug?: string }) {
  return (
    <div data-refusal-line={slug ?? ""} className="flex flex-wrap items-baseline gap-x-[10px] px-[2px]">
      <MutationError message={message} />
      <button
        type="button"
        onClick={onRetry}
        className={`${TOUCH_HIT_INLINE} cursor-pointer rounded-[3px] border-0 bg-transparent p-0 text-[12px] font-semibold text-[color:var(--accent-text)] underline underline-offset-2`}
      >
        {hideCommanderCopy.retry}
      </button>
    </div>
  );
}
