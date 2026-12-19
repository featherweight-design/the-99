"use client";
// A refusal raised inside an open sheet (W1, error-placement.md): drawn in the sheet, under what was pressed, as the one
// MutationError line, with its Try again beside it when the write can be asked again. Never a toast over the sheet.
import { PersonText } from "../../lib/person-name";
import type { SocialToastState } from "./social-toast";
import { TOUCH_HIT_INLINE } from "../ui/touch-hit";

export function SheetLine({ line, className = "" }: { line: SocialToastState | null | undefined; className?: string }) {
  if (!line) return null;
  return (
    <div data-sheet-line className={`flex flex-wrap items-baseline gap-x-[10px] ${className}`}>
      {/* MutationError's look, drawn here because the text may name someone (PersonText). Keyed on the line's id, so
          a second failure with the same words is a new alert and is heard again. */}
      <p key={line.id} role="alert" className="mt-[6px] text-[11px] leading-[1.45] md:text-[11.5px]" style={{ color: "var(--warning)" }}>
        <PersonText text={line.text} />
        {line.detail ? (
          <>
            {" "}
            <PersonText text={line.detail} />
          </>
        ) : null}
      </p>
      {line.retry ? (
        <button
          type="button"
          onClick={line.retry.run}
          className={`${TOUCH_HIT_INLINE} cursor-pointer border-0 bg-transparent p-0 text-[11px] font-semibold leading-[1.45] text-[color:var(--fg)] underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--accent)] md:text-[11.5px]`}
        >
          {line.retry.label}
        </button>
      ) : null}
    </div>
  );
}
