"use client";

// The launch note (reward credits): the tester note's frame with Hugh's thank-you and what changes about free credits,
// set out in a box so it can't be missed. Once per account.

import { useEffect, useRef, useState } from "react";
import { spendLaunchNoteAction } from "../../../app/launch-note-actions";
import { captureClientError } from "../../../lib/sentry/capture-client";
import { launchNoteCopy as copy } from "../../../lib/copy/launch-note";
import { BONUS_BASE, BONUS_MOST } from "../../../lib/rewards/rule";
import { NoteBody } from "./tester-note";

/** The note over Home: spent as it opens, so a tab that loses the claim closes it. `preview`: an admin's look, which spends nothing. */
export function LaunchNoteOnHome({ weekly, bonus, preview = false }: { weekly: boolean; bonus: number; preview?: boolean }) {
  const [open, setOpen] = useState(true);
  const spent = useRef(false);
  useEffect(() => {
    if (spent.current || preview) return;
    spent.current = true;
    spendLaunchNoteAction()
      .then((answer) => {
        if (!answer.claimed) setOpen(false);
      })
      .catch((e) => captureClientError("rewards.launch-note-spend", e));
  }, [preview]);
  return open ? <LaunchNote weekly={weekly} bonus={bonus} onClose={() => setOpen(false)} /> : null;
}

/** `weekly`: this reader's own free credit becomes weekly. A group that sets its own credits keeps them, so the line is left out. */
export function LaunchNote({ weekly, bonus, onClose }: { weekly: boolean; bonus: number; onClose: () => void }) {
  const lead = copy.facts.bonus(bonus, BONUS_BASE, BONUS_MOST);
  const facts = weekly ? [lead, copy.facts.weekly, copy.facts.earn] : [lead, copy.facts.earn];
  return (
    <NoteBody
      letter={copy}
      button={copy.done}
      onClose={onClose}
      facts={
        <ul className="m-0 mb-[16px] list-none rounded-[12px] border border-solid border-[color:var(--accent-dim)] bg-[color:var(--surface)] p-0">
          {facts.map((f, i) => (
            <li key={f.head} className={`flex items-center gap-[12px] px-[14px] py-[8px] ${i ? "border-t border-t-solid border-t-[color:var(--border)]" : ""}`}>
              <span aria-hidden className="flex h-[34px] w-[34px] flex-none items-center justify-center">
                <i className="flex h-[24px] w-[24px] rotate-45 items-center justify-center rounded-[3px] border-[1.5px] border-solid border-[color:var(--accent)] bg-[color:color-mix(in_srgb,var(--accent)_12%,var(--surface))] not-italic">
                  <b className="-rotate-45 font-display text-[11px] font-bold leading-none text-[color:var(--accent-text)]">{f.mark}</b>
                </i>
              </span>
              <span className="flex min-w-0 flex-col gap-[1px]">
                <b className="text-[14.5px] font-semibold leading-[1.35] text-[color:var(--fg)]">{f.head}</b>
                <span className="text-[13px] leading-[1.45] text-[color:var(--fg-muted)]">{f.sub}</span>
              </span>
            </li>
          ))}
        </ul>
      }
    />
  );
}
