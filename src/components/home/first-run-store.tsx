"use client";
// The first-run store row (store choice handoff, call 2 / Q1, Onboarding O1 to O4): unnumbered, in Home's setup group
// above step 1 between the signature and news rows (discovery r5), so the kicker stays Step 1 of 3 and nothing waits on
// it (Mana Pool is already chosen). The group draws its frame; the row keeps the News row's accent diamond; the stores are the
// shipped SegmentedSwitch, saved on press with the Settings section's write (`useStoreChoice`), so a failed write puts
// the last store back and raises the same toast. Once the player has cards the checklist goes, and Settings' Store
// section and Change store remain.

import { storeCopy } from "../../lib/copy/store";
import { STORE_INFO } from "../../lib/stores/info";
import { STORES, type Store } from "../../lib/stores/rows";
import { SocialToast } from "../social/social-toast";
import { useStoreChoice } from "../stores/use-store-choice";
import { SegmentedSwitch } from "../ui/segmented-switch";

const c = storeCopy.firstRun;
// While a write is in flight the chosen segment says so (`aria-busy` and the switch's pending pip), and a further press
// waits for it, as Settings holds its rows.
const segments = (saving: boolean, on: Store) =>
  STORES.map((id) => ({ value: id, label: STORE_INFO[id].name, data: { "data-store-segment": id } as const, busy: saving && id === on }));

export function FirstRunStoreRow({ store }: { store: Store }) {
  const { on, saving, save, toast, clearToast } = useStoreChoice(store);
  return (
    <section
      aria-labelledby="first-run-store-title"
      data-first-run-store=""
      className="flex flex-col gap-[12px] p-[14px_15px] font-sans sm:p-[15px_18px]"
    >
      <div className="flex items-center gap-[12px] sm:gap-[14px]">
        <span aria-hidden className="flex h-[22px] w-[22px] flex-none items-center justify-center rounded-[6px] [border:1.5px_solid_var(--accent-shadow)]">
          <span className="h-[6px] w-[6px] rotate-45 bg-[color:var(--accent)]" />
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-[3px]">
          <b id="first-run-store-title" className="font-display text-[15px] font-semibold text-[color:var(--fg)] sm:text-[16px]">
            {c.title}
          </b>
          <span className="text-[12px] leading-[1.45] text-[color:var(--fg-muted)]">{c.line}</span>
        </span>
      </div>
      {/* Indented under the title from xl, where the group runs across; full width in the stack below it (r5 gap c). */}
      <div className="xl:pl-[36px]">
        <SegmentedSwitch
          kind="radio"
          size="compact"
          fill
          ariaLabel={storeCopy.settings.groupLabel}
          segments={segments(saving, on)}
          value={on}
          onChange={save}
        />
      </div>
      <SocialToast toast={toast} onDone={clearToast} />
    </section>
  );
}
