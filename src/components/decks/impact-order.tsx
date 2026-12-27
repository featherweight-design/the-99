import { suggestedChangesV2Copy } from "../../lib/copy/suggested-changes-v2";

/** Says a list is in the order of what each card would do for the deck: on both of Suggested changes' lists and on Proposed cuts'. */
export function ImpactOrder() {
  return (
    <span className="inline-flex items-center gap-[6px] whitespace-nowrap text-[12.5px] font-semibold" style={{ color: "var(--accent-text)" }}>
      <svg aria-hidden width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
        <path d="M1.5 2.5h11M1.5 7h7.5M1.5 11.5h4" />
      </svg>
      {suggestedChangesV2Copy.results.order}
    </span>
  );
}
