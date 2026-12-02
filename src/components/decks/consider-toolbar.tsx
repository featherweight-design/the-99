"use client";
// ConsiderToolbar — Sort plus the provenance line, per design table §1 and §2.
//
// One component with two mount points rather than two copies: on desktop it
// rides the tab row pushed right, on phone it draws as its own row above the
// shelves. The strings exist once, so the two widths cannot drift.

import { addPanelCopy } from "../../lib/copy/decks-builder";
import { OrderMenu } from "./deck-sort-menu";

export type SortKey = "gaps" | "edhrec" | "cheapest";

const SORT_ORDER: readonly SortKey[] = ["gaps", "edhrec", "cheapest"];
const SORT_LABELS: Readonly<Record<SortKey, string>> = {
  gaps: addPanelCopy.consider.sortGaps,
  edhrec: addPanelCopy.consider.sortEdhrec,
  cheapest: addPanelCopy.consider.sortCheapest,
};

interface ConsiderToolbarProps {
  sort: SortKey;
  onSortChange: (sort: SortKey) => void;
  ownedCount: number;
  /** The EDHREC staples getDeckSuggestions appends that the collection lacks. */
  unownedCount: number;
  /** With EDHREC down the provenance line claims a pedigree the shelves lack. */
  degraded: boolean;
}

export function ConsiderToolbar({
  sort, onSortChange, ownedCount, unownedCount, degraded,
}: ConsiderToolbarProps) {
  return (
    <>
      {/* The provenance line names EDHREC as a source. With EDHREC down the
          banner speaks for the state instead and only Sort remains. */}
      {!degraded && (
        <p
          // Phone splits the row sort-left / provenance-right; desktop reads
          // provenance then sort, so the order flips at the breakpoint.
          className="font-mono text-[10px] md:text-[10.5px] order-2 md:order-1"
          style={{ color: "var(--fg-faint)" }}
        >
          {/* The two-sided form only once there is a second side to state. */}
          {unownedCount > 0
            ? addPanelCopy.consider.provenanceWithUnowned(ownedCount, unownedCount)
            : addPanelCopy.consider.provenance(ownedCount)}
        </p>
      )}
      <div className="order-1 md:order-2">
        <OrderMenu
          value={sort}
          order={SORT_ORDER}
          labels={SORT_LABELS}
          triggerLabel={(label) => `${addPanelCopy.consider.sortLabel}: ${label}`}
          heading={addPanelCopy.consider.sortAria}
          onChange={onSortChange}
          pill={{
            trigger:
              "inline-flex min-h-[44px] cursor-pointer items-center gap-[8px] rounded-[8px] border border-solid border-[color:var(--border-strong)] bg-[color:var(--elevated)] px-[11px] text-[13px] font-medium text-[color:var(--fg)] md:min-h-[32px] md:px-[12px] md:text-[12.5px] pointer-coarse:min-h-[44px]",
            menu: "left-0 md:left-auto md:right-0",
          }}
        />
      </div>
    </>
  );
}
