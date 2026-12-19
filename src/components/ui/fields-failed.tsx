"use client";
// The draw-fields batch the reader is waiting on failed past its last pause (`use-withheld-fields.ts`). W3: a failed
// read stays in its surface, one MutationError line with Try again beside it, never a toast. The list above keeps the
// rows already drawn; pressing Try again asks again and the list goes back to aria-busy at full opacity.
import { MutationError } from "./mutation-error";
import { TOUCH_HIT_INLINE } from "./touch-hit";

export function FieldsFailed({ message, retryLabel, onRetry, className = "" }: { message: string; retryLabel: string; onRetry: () => void; className?: string }) {
  return (
    <div data-testid="fields-failed" className={`flex flex-wrap items-baseline gap-x-[10px] ${className}`}>
      <MutationError message={message} />
      <button
        type="button"
        onClick={onRetry}
        className={`${TOUCH_HIT_INLINE} cursor-pointer border-0 bg-transparent p-0 text-[11px] md:text-[11.5px] leading-[1.45] font-semibold text-[color:var(--fg)] underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--accent)]`}
      >
        {retryLabel}
      </button>
    </div>
  );
}
