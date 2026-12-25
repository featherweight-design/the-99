"use client";
// The moment a credit lands (reward credits): the app's toast, dressed up for the occasion. A big diamond flips in over
// the pack band's rays with a burst of sparks, a cheer names what was done, and the new pips fill in the row of six.
// Several at once, as for a player whose past games and friends already count, are one toast. The motion is `.rwt` in
// globals.css; reduced motion draws the settled frame.

import { useRef, useState, type CSSProperties } from "react";
import Link from "next/link";
import { rewardsCopy } from "../../lib/copy/rewards";
import { DISCOVERIES, type Discovery } from "../../lib/rewards/rule";
import { ToastFrame, useToastClock } from "../collection/edit-toast";

const c = rewardsCopy;
/** Longer than a receipt: this one is meant to be seen, and nothing waits on it. */
const REWARD_TOAST_MS = 8000;
const ALL = DISCOVERIES.length;

// Sparks: where each ends (x, y from the diamond's middle), its turn, and its color.
const SPARKS = [
  [-34, -26, 200, "var(--accent)"], [-20, -40, -160, "var(--fg)"], [6, -44, 240, "var(--accent-text)"], [30, -36, -200, "var(--accent)"],
  [39, -16, 180, "var(--fg)"], [37, 22, -220, "var(--accent)"], [16, 40, 160, "var(--accent-text)"], [-14, 42, -180, "var(--accent)"],
  [-34, 26, 220, "var(--fg)"], [-42, -4, -140, "var(--accent-text)"],
] as const;

/** `earned`: how many of the six the player has now, the new ones included. */
export function RewardToast({ keys, earned, onDone }: { keys: readonly (Discovery | "week")[]; earned: number; onDone: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [held, setHeld] = useState(false);
  useToastClock(ref, keys.length > 0 && !held, onDone, REWARD_TOAST_MS);
  if (keys.length === 0) return null;
  const fresh = keys.filter((k) => k !== "week").length;
  const one = keys.length === 1 ? keys[0]! : null;
  const cheer = fresh > 0 && earned >= ALL ? c.cheerAll : one ? c.cheer[one] : c.cheerMany;
  return (
    <ToastFrame
      frameRef={ref}
      kind="reward"
      onDismiss={onDone}
      onHold={(_, on) => setHeld(on)}
      title={
        <span className="flex items-center gap-[16px]">
          <span aria-hidden className="rwt">
            <i className="rays" />
            <i className="glow" />
            {SPARKS.map(([x, y, turn, color]) => (
              <i key={`${x},${y}`} className="spark" style={{ "--x": `${x}px`, "--y": `${y}px`, "--r": `${turn}deg`, background: color } as CSSProperties} />
            ))}
            <i className="gem">
              <b>+{keys.length}</b>
            </i>
          </span>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="pr-[28px] font-display text-[19px] font-bold leading-[1.2] text-[color:var(--fg)]">{cheer}</span>
            <span className="mt-[4px] text-[13px] leading-[1.4] text-[color:var(--fg-body)] [text-wrap:pretty]">{one ? c.landedFor[one] : c.landedMany(keys.length)}</span>
            <span className="flex flex-wrap items-center justify-between gap-x-[12px]">
              {fresh > 0 ? (
                <span role="img" aria-label={c.progressAria(earned, ALL)} className="flex items-center gap-[7px]">
                  {DISCOVERIES.map((d, i) => (
                    <i key={d} className="rwt-pip" data-on={i < earned ? "" : undefined} data-new={i < earned && i >= earned - fresh ? "" : undefined} />
                  ))}
                  <span className="ml-[3px] font-mono text-[11px] text-[color:var(--fg-muted)]">{c.progress(earned, ALL)}</span>
                </span>
              ) : null}
              <Link href="/credits" className="flex min-h-[44px] items-center whitespace-nowrap text-[13px] font-semibold text-[color:var(--accent-text)] underline underline-offset-2">{c.see}</Link>
            </span>
          </span>
        </span>
      }
    />
  );
}
