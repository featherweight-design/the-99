"use client";
// The admin preview's Announced stage (Set release addendum R2, A4): before the street date there is no release page,
// so under the bar it draws the shipped doors a reader meets that day, with their own components: What's new's Commander
// decklists item (drawn as the lead story it is when it is the newest unseen item; otherwise What's new draws it as a
// row), then the set in Precons' Announced group, in the group's rows view as the board draws it (the list opens on
// tiles unless the reader picked rows), then the line that says when the page opens. The admin's own feed choices,
// dismissals and seen sets apply. Nothing here writes: the lead story's ✕ is not offered, and the row is the group's
// own disclosure.

import type { ReactNode } from "react";
import { LeadStory } from "../home/lead-story";
import { CardDetailProvider } from "../cards/card-detail-provider";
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
      {view.post ? <LeadStory item={view.post} now={now} /> : <p className={NOTE}>{view.failed.post ? c.failed : c.noPost}</p>}
      <p className={CAPTION}>{c.precons}</p>
      {view.matches.length > 0 ? (
        // The group's own list and card modal, so a row draws and opens as it does on Precons.
        <CardDetailProvider>
          <ul className="m-0 flex list-none flex-col gap-[8px] p-0">
            {view.matches.map((m) => <AnnouncedRow key={m.set.code} match={m} today={today} isNew={false} identity={matchIdentity(m)} />)}
          </ul>
        </CardDetailProvider>
      ) : <p className={NOTE}>{view.failed.matches ? c.failed : c.noRow}</p>}
      <p className="m-0 text-[13.5px] leading-[1.5] text-[color:var(--fg-body)]">{c.line(opens)}</p>
    </div>
  );
}
