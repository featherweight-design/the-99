"use client";
// Home's Earn free credits (reward credits): the list in Home's own section, until all six are earned or the reader hides
// it. The weekly credit then lives on /credits alone, with the same rows.

import { useState } from "react";
import { rewardsCopy } from "../../lib/copy/rewards";
import { HomeSectionHead } from "../home/home-section-head";
import { REWARD_ORDER, RewardRows, rewardsLeft, type RewardsState } from "./rewards-list";

const c = rewardsCopy;

export function HomeRewards({ state, className = "" }: { state: RewardsState; className?: string }) {
  const [hidden, setHidden] = useState(false);
  if (hidden || rewardsLeft(state) === 0) return null;
  return (
    <section aria-labelledby="home-rewards-head" data-home-rewards="" className={`flex flex-col gap-[10px] ${className}`}>
      <div className="mt-[10px] flex items-center justify-between gap-[12px]">
        <HomeSectionHead id="home-rewards-head" count={c.count(REWARD_ORDER.length - rewardsLeft(state), REWARD_ORDER.length)}>{c.head}</HomeSectionHead>
        <button type="button" aria-label={c.hideAria} onClick={() => setHidden(true)} className="-my-[10px] min-h-[44px] cursor-pointer border-0 bg-transparent py-0 pl-[12px] pr-[2px] text-[12.5px] text-[color:var(--fg-muted)] hover:text-[color:var(--fg)]">{c.hide}</button>
      </div>
      <p className="m-0 text-[12.5px] leading-[1.45] text-[color:var(--fg-muted)]">{c.sub}</p>
      <div className="overflow-hidden rounded-[14px] border border-solid border-[color:var(--border)] bg-[color:var(--surface-inset)]">
        <RewardRows state={state} />
      </div>
    </section>
  );
}
