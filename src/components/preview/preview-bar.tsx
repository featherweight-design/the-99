"use client";
// The bar over each of the admin's preview screens: back to the list, the screen's name, and its states as links, so each
// state has an address to come back to. Drawn as the release preview's bar is (`release/release-preview-bar.tsx`).
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useTransition } from "react";
import { previewScreensCopy as copy } from "../../lib/copy/preview-screens";
import { DRAWN, SCREENS_PATH, differsOnceOpen, screenHref, type DrawnScreen } from "../../lib/preview/screens";
import { PendingReporter } from "../shell/pending-reporter";
import { SegmentedSwitch } from "../ui/segmented-switch";
import { StatePill } from "./state-pill";

export function PreviewBar({ screen, state, open }: { screen: DrawnScreen; state: string; open: boolean }) {
  const router = useRouter();
  const [, start] = useTransition();
  const states = DRAWN[screen].states;
  const row = useRef<HTMLElement>(null);
  // The state on screen is brought into the phone's line. Only the line moves: `scrollIntoView` would move the page.
  useEffect(() => {
    const on = row.current?.querySelector<HTMLElement>('[aria-current="page"]');
    if (row.current && on) row.current.scrollLeft = on.offsetLeft - (row.current.clientWidth - on.offsetWidth) / 2;
  }, [screen, state]);
  return (
    <div className="px-[16px] pt-[12px] md:px-[28px]">
      <div data-preview-bar="" className="flex flex-col gap-[10px] rounded-[10px] border border-dashed border-[color:var(--fg-locked)] bg-[color:var(--surface-sunken)] p-[10px_12px] md:p-[10px_14px]">
        <div className="flex flex-wrap items-center gap-x-[14px] gap-y-[10px]">
          <span className="flex min-w-0 flex-col gap-[2px]">
            <Link href={SCREENS_PATH} className="-my-[6px] py-[6px] font-mono text-[10px] uppercase tracking-[0.12em] text-[color:var(--accent-text)] no-underline">
              ‹ {copy.back}
              <PendingReporter href={SCREENS_PATH} />
            </Link>
            <span className="text-[14px] font-semibold text-[color:var(--fg)]">{copy.screens[screen]}</span>
            <span className="font-mono text-[10.5px] text-[color:var(--fg-muted)]">{copy.note}</span>
          </span>
          {differsOnceOpen(screen) && (
            <span className="max-md:w-full md:ml-auto">
              <SegmentedSwitch
                kind="radio"
                ariaLabel={copy.signUpLabel}
                segments={[{ value: "invite", label: copy.signUp.invite }, { value: "open", label: copy.signUp.open }]}
                value={open ? "open" : "invite"}
                onChange={(v) => start(() => router.push(screenHref(screen, state, v === "open"), { scroll: false }))}
                fill
              />
            </span>
          )}
        </div>
        {states.length > 1 && (
          // One scrolling line on a phone, so the bar leaves the screen under it in view; every state at once from `md`.
          <nav ref={row} aria-label={copy.statesLabel} className="relative -mx-[12px] -my-[4px] flex gap-[6px] overflow-x-auto px-[12px] py-[4px] [scrollbar-width:none] md:mx-0 md:flex-wrap md:gap-y-[8px] md:overflow-visible md:px-0">
            {states.map((s) => <StatePill key={s} href={screenHref(screen, s, open)} label={copy.states[s]} on={s === state} />)}
          </nav>
        )}
      </div>
    </div>
  );
}
