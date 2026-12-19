"use client";
// The admin preview's Announced stage (Set release addendum R2, A4): before the street date there is no release page,
// so under the bar it draws what a reader meets that day, unchanged from where it ships: What's new's Commander
// decklists item, then the set's row from Precons' Announced group, then the line that says when the page opens.
// Nothing here writes: the lead story's ✕ is not offered, and the row is the group's own disclosure.

import type { ReactNode } from "react";
import { LeadStory } from "../home/lead-story";
import { AnnouncedRow } from "../decks/precons/announced-row";
import { matchIdentity } from "../decks/precons/announced-parts";
import { releaseCopy } from "../../lib/copy/release";
import type { AnnouncedPreview } from "../../lib/releases/announced-preview";

const c = releaseCopy.preview.announced;
const CAPTION = "m-0 font-mono text-[10px] uppercase tracking-[0.12em] text-[color:var(--fg-faint)]";
const NOTE = "m-0 text-[13.5px] leading-[1.5] text-[color:var(--fg-muted)]";

export function ReleaseAnnouncedPreview({ bar, view, today, now, opens }: {
  bar: ReactNode;
  view: AnnouncedPreview;
  /** The pinned day, `YYYY-MM-DD` (the rows' countdown). */
  today: string;
  /** The pinned moment, ISO (the item's age). */
  now: string;
  /** The street date as words, `Feb 5, 2027`. */
  opens: string;
}) {
  return (
    <div data-release-announced="" className="mx-auto flex w-full max-w-[1180px] flex-col gap-[16px] px-[16px] pt-[16px] pb-[48px] md:px-[34px] md:pt-[28px]">
      {bar}
      <p className={CAPTION}>{c.feed}</p>
      {view.post ? <LeadStory item={view.post} now={now} /> : <p className={NOTE}>{c.noPost}</p>}
      <p className={CAPTION}>{c.precons}</p>
      {view.matches.length > 0 ? (
        <div className="flex flex-col gap-[10px]">
          {view.matches.map((m) => <AnnouncedRow key={m.set.code} match={m} today={today} isNew={false} identity={matchIdentity(m)} />)}
        </div>
      ) : <p className={NOTE}>{c.noRow}</p>}
      <p className="m-0 text-[13.5px] leading-[1.5] text-[color:var(--fg-body)]">{c.line(opens)}</p>
    </div>
  );
}
