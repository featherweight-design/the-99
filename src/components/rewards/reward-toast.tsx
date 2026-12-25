"use client";
// The moment a credit lands (reward credits): the app's own toast, with the credit's diamond turning in once. Several at
// once, as for a player whose past games and friends already count, are one toast.

import { useRef, useState } from "react";
import Link from "next/link";
import { rewardsCopy } from "../../lib/copy/rewards";
import type { Discovery } from "../../lib/rewards/rule";
import { ToastFrame, useToastClock } from "../collection/edit-toast";

const c = rewardsCopy;

export function RewardToast({ keys, onDone }: { keys: readonly (Discovery | "week")[]; onDone: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [held, setHeld] = useState(false);
  useToastClock(ref, keys.length > 0 && !held, onDone);
  if (keys.length === 0) return null;
  return (
    <ToastFrame
      frameRef={ref}
      kind="reward"
      onDismiss={onDone}
      onHold={(_, on) => setHeld(on)}
      title={
        <span className="flex items-center gap-[14px]">
          <i aria-hidden className="reward-mark flex h-[24px] w-[24px] flex-none rotate-45 items-center justify-center rounded-[4px] border-[1.5px] border-solid border-[color:var(--accent)] bg-[color:color-mix(in_srgb,var(--accent)_16%,var(--surface))] not-italic">
            <b className="-rotate-45 font-display text-[12px] font-bold leading-none text-[color:var(--accent-text)] [font-variant-numeric:lining-nums] [text-box:trim-both_cap_alphabetic]">{keys.length}</b>
          </i>
          <span className="flex min-w-0 flex-col gap-[2px]">
            <span className="font-semibold">{c.landed(keys.length)}</span>
            <span className="text-[12.5px] text-[color:var(--fg-muted)]">{keys.length === 1 ? c.landedFor[keys[0]!] : c.landedMany}</span>
          </span>
        </span>
      }
      actions={
        <Link href="/credits" className="flex min-h-[44px] items-center whitespace-nowrap px-[8px] text-[13px] font-semibold text-[color:var(--accent-text)] underline underline-offset-2">{c.see}</Link>
      }
    />
  );
}
