"use client";
// The six one-time rewards and the weekly one (reward credits), on Home and on /credits. A row not done yet is a link to
// where it is done; a done one is a plain line with a ✓, so the list checks off in place and never reorders. The box is the
// setup group's (hairline rows in one frame), the slot the first-run Friends row's.

import Link from "next/link";
import { useCreditsModal } from "../credits/credits-modal";
import { rewardsCopy } from "../../lib/copy/rewards";
import { DISCOVERIES, TOOLS_NEEDED, type Discovery } from "../../lib/rewards/rule";
import { PendingReporter } from "../shell/pending-reporter";

const c = rewardsCopy;

export type RewardsState = {
  done: readonly Discovery[];
  /** Different smart tools tried so far, for the row that needs three. */
  toolsTried: number;
  weekDone: boolean;
};

/** Quickest first, so the top of the list is always something to do today. */
export const REWARD_ORDER: readonly Discovery[] = ["tools", "scan", "friend", "tracker", "trade", "feedback"];

const HREF: Record<Discovery, string> = {
  tools: "/credits",
  scan: "/collection?add=scan",
  friend: "/friends",
  tracker: "/play",
  trade: "/friends",
  feedback: "/feedback",
};

const SLOT = "box-border flex h-[20px] w-[20px] flex-none items-center justify-center rounded-[6px]";
const ROW = "flex min-h-[44px] items-center gap-[11px] px-[14px] py-[7px] text-[13.5px] leading-[1.35] no-underline";

function Slot({ done }: { done: boolean }) {
  return done ? (
    <span aria-hidden className={`${SLOT} border border-solid border-[color:color-mix(in_srgb,var(--success)_55%,transparent)] bg-[color:color-mix(in_srgb,var(--success)_14%,transparent)] text-[11px] text-[color:var(--success)]`}>✓</span>
  ) : (
    <span aria-hidden className={`${SLOT} border border-solid border-[color:var(--border-strong)]`} />
  );
}

/** The credit mark: the pack card's diamond, with what the row is worth. */
function Plus() {
  return (
    <span className="flex flex-none items-center gap-[6px] font-mono text-[11.5px] font-medium text-[color:var(--accent-text)]">
      <i aria-hidden className="block h-[6px] w-[6px] rotate-45 bg-[color:var(--accent)]" />
      {c.plus}
    </span>
  );
}

function Row({ title, sub, done, doneWord, href, onPress, busy }: { title: string; sub?: string; done: boolean; doneWord: string; href: string; onPress?: () => void; busy?: boolean }) {
  if (done)
    return (
      <div className={`${ROW} text-[color:var(--fg-muted)]`}>
        <Slot done />
        <span className="min-w-0 flex-1">{title}</span>
        <span className="flex-none font-mono text-[11px] text-[color:var(--fg-faint)]">{doneWord}</span>
      </div>
    );
  const cls = `${ROW} text-[color:var(--fg)] hover:bg-[color:var(--elevated)]`;
  const inner = (
    <>
      <Slot done={false} />
      <span className="min-w-0 flex-1">
        {title}
        {sub ? <span className="ml-[8px] whitespace-nowrap font-mono text-[11px] text-[color:var(--fg-muted)]">{sub}</span> : null}
      </span>
      <Plus />
      <span aria-hidden className="text-[16px] leading-none text-[color:var(--fg-faint)]">›</span>
    </>
  );
  if (onPress) return <button type="button" aria-haspopup="dialog" aria-busy={busy || undefined} onClick={onPress} className={`${cls} w-full cursor-pointer border-0 bg-transparent text-left font-sans`}>{inner}</button>;
  return (
    <Link href={href} className={cls}>
      <PendingReporter href={href} />
      {inner}
    </Link>
  );
}

/** The rows alone. `columns` lays the six two across from `md` (/credits); Home's rail keeps one. */
export function RewardRows({ state, columns = false }: { state: RewardsState; columns?: boolean }) {
  // Three smart tools: the row opens the list of them, Where credits work.
  const tools = useCreditsModal("rewards", { onCreditsPage: columns });
  const line = "border-t border-solid border-t-[color:var(--border)]";
  return (
    <>
      <ul role="list" className={`m-0 list-none p-0 ${columns ? "md:grid md:grid-cols-2" : ""}`}>
        {REWARD_ORDER.map((k, i) => {
          const done = state.done.includes(k);
          return (
            <li key={k} data-reward={k} data-done={done || undefined} className={`${i > 0 ? line : ""} ${columns ? `${i === 1 ? "md:border-t-0" : ""} ${i % 2 === 1 ? "md:border-l md:border-solid md:border-l-[color:var(--border)]" : ""}` : ""}`}>
              <Row title={c.rows[k]} sub={k === "tools" && !done && state.toolsTried > 0 ? c.toolsSoFar(state.toolsTried, TOOLS_NEEDED) : undefined} done={done} doneWord={c.earned} href={HREF[k]} onPress={k === "tools" && tools.available ? tools.press : undefined} busy={tools.pending} />
            </li>
          );
        })}
      </ul>
      {tools.status}
      {tools.modal}
      <div data-reward="week" className="border-t border-solid border-t-[color:var(--border-strong)] bg-[color:var(--surface-rail)]">
        <p className="m-0 px-[14px] pt-[9px] font-mono text-[10px] uppercase tracking-[0.14em] text-[color:var(--fg-faint)]">{c.week}</p>
        <Row title={c.weekRow} done={state.weekDone} doneWord={c.weekDone} href="/play" />
      </div>
    </>
  );
}

export const rewardsLeft = (state: RewardsState): number => DISCOVERIES.filter((k) => !state.done.includes(k)).length;
