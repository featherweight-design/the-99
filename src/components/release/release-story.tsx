// The release page's story (lore boost R1, B1–B6): second on the page, under the hero, full width. The lead is the
// /lore page's "Latest" panel (accent edge, art left, kicker, title, one filled press); under it the arc's shipped
// ArcStrip, every Monday with its date. Before the arc's first Monday the lead is the arc itself, pressing out to
// Wizards' story; from it, the newest piece out. One mono line under the press says how the reader hears of the next.

import Link from "next/link";
import type { ReleaseStoryView } from "../../lib/releases/story";
import { NEWS_SETTINGS_HREF } from "../../lib/feed/kinds";
import { ArcStrip } from "../lore/lore-piece";
import { PrimaryButton } from "../ui/button";
import { PendingReporter } from "../shell/pending-reporter";
import { TOUCH_HIT_INLINE } from "../ui/touch-hit";
import { releaseCopy as c } from "../../lib/copy/release";

const MONO = "font-mono text-[10.5px] font-medium uppercase tracking-[.14em]";
const DOOR = `${TOUCH_HIT_INLINE} rounded-[3px] text-[color:var(--fg-muted)] underline decoration-1 underline-offset-[2px] decoration-[color-mix(in_srgb,var(--fg-muted)_50%,transparent)] hover:text-[color:var(--fg)]`;
const PRESS = "flex h-[44px] items-center justify-center rounded-[10px] px-[16px] text-[14px] sm:inline-flex sm:h-[34px] sm:rounded-[8px] sm:text-[13px]";

/** `push`: the reader's Card of the week push (`loadLorePush`): on, off, or null where push cannot work. */
export function ReleaseStory({ story, push }: { story: ReleaseStoryView; push: boolean | null }) {
  const { arc, lead } = story;
  if (!arc || !lead) return null;
  const href = lead.kind === "piece" ? `/lore/${lead.slug}` : story.url;
  return (
    <div className="flex flex-col gap-[14px]">
      <section aria-labelledby="release-story-lead" className="relative flex flex-col overflow-hidden rounded-[14px] [border:1px_solid_var(--accent)] bg-[color:var(--surface-rail)] md:flex-row">
        {lead.art ? (
          // eslint-disable-next-line @next/next/no-img-element -- card art is a remote Scryfall image
          <img src={lead.art} alt="" className="block h-[180px] w-full object-cover object-[50%_30%] md:h-auto md:min-h-[260px] md:w-[46%]" />
        ) : null}
        <div className="flex flex-col gap-[8px] p-[16px] md:justify-center md:p-[24px_28px]">
          <p className={`m-0 ${MONO} text-[color:var(--accent-text)]`}>
            {lead.kind === "soon" ? c.story.soonKicker(lead.startsOn) : c.story.pieceKicker(lead.thisWeek, arc.name, lead.week, arc.weeks)}
          </p>
          <h3 id="release-story-lead" className="m-0 font-display text-[20px] leading-[1.2] font-bold text-[color:var(--fg)] md:text-[26px]">
            {lead.kind === "soon" ? c.story.soonTitle(story.plane) : lead.title}
          </h3>
          <p className="m-0 text-[13.5px] leading-[1.55] text-[color:var(--fg-body)]">{lead.kind === "soon" ? c.story.soonLine(arc.line, arc.weeks) : lead.hook}</p>
          {lead.kind === "piece" ? <p className="m-0 font-mono text-[11px] text-[color:var(--fg-muted)]">{lead.byline}</p> : null}
          <div className="flex flex-col gap-[10px] pt-[6px] sm:flex-row sm:items-center sm:gap-[16px]">
            {lead.kind === "piece" ? (
              <>
                <PrimaryButton href={href} className={PRESS}>{c.story.readPiece}<PendingReporter href={href} /></PrimaryButton>
                <a href={story.url} target="_blank" rel="noopener" className="self-start font-sans text-[13px] font-medium text-[color:var(--fg-muted)] md:hover:text-[color:var(--accent-text)] sm:self-auto">{c.story.wizardsShort}</a>
              </>
            ) : (
              <a href={href} target="_blank" rel="noopener" className={`${PRESS} bg-[color:var(--accent)] font-sans font-semibold text-[color:var(--bg)] no-underline`}>{c.story.wizardsPress}</a>
            )}
          </div>
          <p className="m-0 pt-[4px] font-mono text-[11px] leading-[1.6] text-[color:var(--fg-muted)]">
            {push ? c.story.pushOn(story.next) : (
              <>
                {c.story.pushOffLead(story.next)}
                {push === false ? (
                  <>
                    <span aria-hidden="true">{" · "}</span>
                    <Link href={NEWS_SETTINGS_HREF} className={DOOR}>{c.story.pushOffDoor}<PendingReporter href={NEWS_SETTINGS_HREF} /></Link>
                  </>
                ) : null}
              </>
            )}
          </p>
        </div>
      </section>
      <ArcStrip arc={arc} current={lead.kind === "piece" ? lead.week : null} thisWeek={lead.kind === "piece" && lead.thisWeek} here={false} />
    </div>
  );
}
