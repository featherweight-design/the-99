"use client";

// The launch note (reward credits): the tester note's frame with Hugh's thank-you and what changes about free credits,
// set out in a box so it can't be missed. Once per account.

import { launchNoteCopy as copy } from "../../../lib/copy/launch-note";
import { NoteBody } from "./tester-note";

/** `weekly`: this reader's own free credit becomes weekly. A group that sets its own credits keeps them, so the line is left out. */
export function LaunchNote({ weekly, onClose }: { weekly: boolean; onClose: () => void }) {
  const facts = weekly ? [copy.facts.weekly, copy.facts.earn, copy.facts.kept] : [copy.facts.earn, copy.facts.kept];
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
