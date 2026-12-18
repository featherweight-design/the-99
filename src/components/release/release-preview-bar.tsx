"use client";
// Set release R17: the admin preview bar on `/release/{code}/preview` (staging and production, admins only). It pins the
// page to a stage, and so to a date, so a release can be checked before its street date and before EDHREC has the set.
// The stage is a search param (C7): choosing one navigates, so the page under the bar is the server's page for that day.
// The Announced stage joins once its addendum is approved (Gap 1); Play the takeover joins with the takeover itself.

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { SegmentedSwitch } from "../ui/segmented-switch";
import { releaseCopy } from "../../lib/copy/release";
import type { PreviewStage } from "../../lib/releases/preview";

const c = releaseCopy.preview;
const STAGES: { value: PreviewStage; label: string }[] = [
  { value: "day0", label: c.stages.day0 },
  { value: "day14", label: c.stages.day14 },
];

export function ReleasePreviewBar({ code, stage, asOf, onTakeover }: {
  code: string;
  stage: PreviewStage;
  /** The date the page is drawn as of, e.g. `Feb 5, 2027`. */
  asOf: string;
  onTakeover?: () => void;
}) {
  const router = useRouter();
  const [, start] = useTransition();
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
      {onTakeover ? (
        <button type="button" onClick={onTakeover} className="h-[34px] rounded-[8px] border border-solid border-[color:var(--border-strong)] bg-transparent px-[12px] font-sans text-[13px] text-[color:var(--fg)] max-md:w-full">
          {c.takeover}
        </button>
      ) : null}
    </div>
  );
}
