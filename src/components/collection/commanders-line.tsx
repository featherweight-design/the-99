// The first import's receipt: how many commanders the new collection can build, and the way to see them (landing PR 7b).
// A server component, drawn inside a Suspense on the receipt page so the receipt shows at once and the line fills in: after an
// upload the stored scores no longer match, so the ranked list recomputes (the Commanders place needs the same read next, and
// this warms it). The count is the one `buildableCount` definition. A failed or empty read draws nothing, never a zero.

import { cardAssignmentsCopy as copy } from "../../lib/copy/card-assignments";
import { requestFlags } from "../../lib/flags/request";
import { buildableCount } from "../../lib/recs/buildable";
import { getRankedList } from "../../lib/recs/ranked-list";
import { GhostButton } from "../ui/button";
import { reportSurvived } from "../../lib/sentry/survived";

/**
 * Upload confirmation R1b: the line draws at once, with its button. `counting` is the Suspense fallback: the same box at the
 * same height, the status in the count's place and the 2px sweep along its foot, so the count lands in place. `null` (the read failed, or
 * counted none) keeps the box and the button with a line that says where the button goes, so the receipt never shrinks.
 */
export function CommandersLineView({ count }: { count: number | "counting" | null }) {
  const counting = count === "counting";
  return (
    <div data-commanders-line="" className="mt-[16px] flex flex-col gap-[12px] sm:flex-row sm:items-center">
      <p
        role={counting ? "status" : undefined}
        className={`relative m-0 flex min-h-[41px] items-center overflow-hidden sm:min-w-[330px] gap-[10px] rounded-[10px] border border-solid px-[12px] py-[10px] text-[13.5px] ${
          typeof count === "number"
            ? "border-[color:color-mix(in_oklab,var(--accent)_45%,transparent)] bg-[color:color-mix(in_oklab,var(--accent)_10%,transparent)] text-[color:var(--fg)]"
            : counting
              ? "border-[color:color-mix(in_oklab,var(--accent)_30%,transparent)] bg-[color:color-mix(in_oklab,var(--accent)_6%,transparent)] text-[color:var(--fg-muted)]"
              : "border-[color:var(--border)] bg-[color:var(--surface)] text-[color:var(--fg-body)]"
        }`}
      >
        {typeof count === "number" ? copy.summary.buildable(count) : counting ? copy.summary.counting : copy.summary.buildableUnknown}
        {/* A 2px bar along the box's foot that creeps and never fills, as the credits return band's does. */}
        {counting ? (
          <span aria-hidden className="absolute inset-x-0 bottom-0 h-[2px] overflow-hidden bg-[color:var(--border)]">
            <i className="anim-creep block h-full bg-[color:var(--accent)]" />
          </span>
        ) : null}
      </p>
      <GhostButton href="/commanders" className="min-h-[44px] self-start px-[18px] py-[9px] text-[13.5px]">{copy.summary.seeCommanders}</GhostButton>
    </div>
  );
}

export async function CommandersLine({ userId }: { userId: string }) {
  let count: number | null = null;
  try {
    count = buildableCount(await getRankedList(userId, await requestFlags(userId)));
  } catch (error) {
    reportSurvived("collection.commander-count", error);
    count = null;
  }
  return <CommandersLineView count={count !== null && count > 0 ? count : null} />;
}
