"use client";
// Home's Earn free credits (reward credits): the list in Home's own section, until all six are earned or the reader hides
// it. The weekly credit then lives on /credits alone, with the same rows.

import { useState } from "react";
import { hideRewardsAction } from "../../app/reward-actions";
import { captureClientError } from "../../lib/sentry/capture-client";
import { HOME_HEADING_ID } from "../home/home-heading";
import { rewardsCopy } from "../../lib/copy/rewards";
import { HomeSectionHead } from "../home/home-section-head";
import type { RewardsState } from "../../lib/rewards/rule";
import { REWARD_ORDER, RewardRows, rewardsLeft } from "./rewards-list";

const c = rewardsCopy;

/**
 * Hidden by a press in this document, as the welcome strip's ✕ is remembered: a client navigation back to Home draws the
 * payload the router already holds. A write that fails takes it back out. Only ever written by a press.
 */
let hiddenHere = false;
/** Tests only: forget a press made in an earlier test. */
export function resetRewardsHidden(): void {
  hiddenHere = false;
}

/** `preview`: the admin's preview screens, where Hide writes nothing. */
export function HomeRewards({ state, className = "", preview = false }: { state: RewardsState; className?: string; preview?: boolean }) {
  const [hidden, setHidden] = useState(!preview && hiddenHere);
  if (hidden || rewardsLeft(state) === 0) return null;
  const hide = () => {
    setHidden(true);
    if (preview) return;
    hiddenHere = true;
    document.getElementById(HOME_HEADING_ID)?.focus();
    // Gone on the press; a write that fails leaves the list for the next load.
    void hideRewardsAction().catch((e) => {
      captureClientError("rewards.hide", e);
      hiddenHere = false;
    });
  };
  return (
    <section aria-labelledby="home-rewards-head" data-home-rewards="" className={`flex flex-col gap-[10px] ${className}`}>
      <div className="mt-[10px] flex items-center justify-between gap-[12px]">
        <HomeSectionHead id="home-rewards-head" count={c.count(REWARD_ORDER.length - rewardsLeft(state), REWARD_ORDER.length)}>{c.head}</HomeSectionHead>
        <button type="button" aria-label={c.hideAria} onClick={hide} className="-my-[10px] min-h-[44px] cursor-pointer border-0 bg-transparent py-0 pl-[12px] pr-[2px] text-[12.5px] text-[color:var(--fg-muted)] hover:text-[color:var(--fg)]">{c.hide}</button>
      </div>
      <p className="m-0 text-[12.5px] leading-[1.45] text-[color:var(--fg-muted)]">{c.sub}</p>
      <div className="overflow-hidden rounded-[14px] border border-solid border-[color:var(--border)] bg-[color:var(--surface-inset)]">
        <RewardRows state={state} />
      </div>
    </section>
  );
}
