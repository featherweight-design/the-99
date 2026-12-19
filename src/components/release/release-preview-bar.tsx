"use client";
// Set release R17: the admin preview bar on `/release/{code}/preview` (staging and production, admins only). It pins the
// page to a stage, and so to a date, so a release can be checked before its street date and before EDHREC has the set.
// The stage is a search param (C7): choosing one navigates, so the page under the bar is the server's page for that day.
// The Announced stage (addendum R2, A4) comes first; it has no release page, so it draws no takeover. *Play the takeover* runs the release-day takeover
// again over this page, as often as asked, and never touches anyone's seen state (R17): its press only closes it.

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { SegmentedSwitch } from "../ui/segmented-switch";
import { releaseCopy } from "../../lib/copy/release";
import { PREVIEW_STAGES, type PreviewStage } from "../../lib/releases/preview";
import type { ReleaseTakeoverView } from "../../lib/releases/takeover";
import { ReleaseTakeover } from "./release-takeover";

const c = releaseCopy.preview;
const STAGES: { value: PreviewStage; label: string }[] = PREVIEW_STAGES.map((value) => ({ value, label: c.stages[value] }));

export function ReleasePreviewBar({ code, stage, asOf, takeover = null }: {
  code: string;
  stage: PreviewStage;
  /** The date the page is drawn as of, e.g. `Feb 5, 2027`. */
  asOf: string;
  /** What the takeover draws for this admin; null leaves the button out. */
  takeover?: ReleaseTakeoverView | null;
}) {
  const router = useRouter();
  const [, start] = useTransition();
  // A new key each press, so a replay starts the moment from the top.
  const [playing, setPlaying] = useState(0);
  return (
    <div data-release-preview="" className="flex flex-wrap items-center gap-x-[14px] gap-y-[10px] rounded-[10px] border border-dashed border-[color:var(--fg-locked)] bg-[color:var(--surface-sunken)] p-[10px_12px] md:p-[10px_14px]">
      <span className="flex min-w-0 flex-col gap-[2px]">
        <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[color:var(--accent-text)]">{c.kicker}</span>
        <span className="font-mono text-[10.5px] text-[color:var(--fg-muted)]">{c.asOf(asOf)}</span>
      </span>
      <span className="max-md:w-full md:ml-auto">
        <SegmentedSwitch
          kind="radio"
          ariaLabel={c.stageAria}
          segments={STAGES}
          value={stage}
          onChange={(v) => start(() => router.push(`/release/${code}/preview?stage=${v}`))}
          fill
        />
      </span>
      {takeover ? (
        <button type="button" data-release-preview-takeover="" onClick={() => setPlaying((n) => n + 1)} className="h-[34px] rounded-[8px] border border-solid border-[color:var(--border-strong)] bg-transparent px-[12px] font-sans text-[13px] text-[color:var(--fg)] max-md:w-full">
          {c.takeover}
        </button>
      ) : null}
      {takeover && playing > 0 ? <ReleaseTakeover key={playing} view={takeover} href={null} onClose={() => setPlaying(0)} /> : null}
    </div>
  );
}
