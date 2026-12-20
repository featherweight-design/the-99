"use client";

// "When each deck last played" (decks stats R1, L1–L6; was handoff R2 RecencyCard). What the card is for is the decks
// you have not played, or not lately (Hugh, 2026-12-10), so it reads stalest first: Never played, then each played deck
// in the group its last game falls in (over 3 months, 1 to 3 months, last 30 days, last 7 days), an empty group left
// out. A deck's games are its own row of Results beads, the deck Stats tab's Results card's look, oldest to newest, so
// W and L never share a timeline with another deck's. Results are raw, with the pod size each game had (ruling 4).

import Link from "next/link";
import { decksStatsCopy } from "../../../lib/copy/decks-stats";
import { PendingReporter } from "../../shell/pending-reporter";
import { recencyGroups, type Recency } from "../../../lib/lineup/figures";
import { Bead } from "../deck-stats-results";
import { DeckName } from "./deck-link";
import { NinetyNineFan } from "../ninety-nine-fan";

const copy = decksStatsCopy.recency;

/** Games, with no filter on. */
const GAMES_VIEW_HREF = "/decks?view=games";
const DAY = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
const MONTH_YEAR = new Intl.DateTimeFormat("en-US", { month: "short", year: "numeric", timeZone: "UTC" });
/** The most beads a row draws, phone then desktop; older games are counted in a `+N` ahead of them (L4). */
const BEADS = { phone: 8, wide: 12 } as const;

/** `Jul to Oct 2026`, from the axis's own two ends. */
export function spanText(from: string, to: string): string {
  const a = MONTH_YEAR.format(new Date(from));
  const b = MONTH_YEAR.format(new Date(to));
  return copy.span(a, b, a.slice(-4) === b.slice(-4));
}

function Beads({ beads, max, className }: { beads: Recency["lanes"][number]["beads"]; max: number; className: string }) {
  const shown = beads.slice(-max);
  const more = beads.length - shown.length;
  return (
    <span aria-hidden="true" className={`items-center gap-[4px] ${className}`}>
      {more > 0 ? <span className="pr-[2px] font-mono text-[10px] text-[color:var(--fg-faint)]">{copy.moreBeads(more)}</span> : null}
      {shown.map((b, i) => <Bead key={i} result={b.result} className="h-[18px] w-[18px] rounded-[4px] text-[9.5px] md:h-[20px] md:w-[20px] md:text-[10px]" />)}
    </span>
  );
}

/** The card's foot band: the one door to the cross-deck Games view (game history R1c call 1). Only once a game exists. */
export function RecencyFoot() {
  return (
    <Link href={GAMES_VIEW_HREF} data-stats-every-game className="ml-auto inline-flex min-h-[44px] items-center text-[13px] font-medium leading-[normal] text-[color:var(--accent-text)] md:min-h-[28px]">
      {copy.everyGame}
      <PendingReporter href={GAMES_VIEW_HREF} />
    </Link>
  );
}

export function RecencyBody({ r, total }: { r: Recency; total: number }) {
  const groups = recencyGroups(r.lanes);
  return (
    <>
      {r.axis ? (
        <div className="flex flex-wrap items-baseline gap-x-[14px] gap-y-[6px]">
          <span className="font-mono text-[22px] font-semibold leading-none text-[color:var(--fg)]">{copy.won(r.wins, r.games)}</span>
          <span className="font-mono text-[11px] text-[color:var(--fg-faint)]">{copy.games(r.games, r.pods, spanText(r.axis.from, r.axis.to))}</span>
        </div>
      ) : (
        <div className="flex items-center gap-[14px] md:gap-[18px]">
          <NinetyNineFan small />
          <div className="flex min-w-0 flex-col gap-[6px]">
            <span className="text-[14px] text-[color:var(--fg-body)]">{copy.noGames}</span>
            <span className="text-[12.5px] leading-[1.55] text-[color:var(--fg-faint)] [text-wrap:pretty]">{copy.noGamesSub}</span>
          </div>
        </div>
      )}
      {r.never.length > 0 ? (
        <div data-stats-never className="flex flex-col gap-[8px] rounded-[10px] border border-[color:var(--border)] bg-[color:var(--surface-rail)] px-[14px] pt-[11px] pb-[12px]">
          <div className="flex flex-wrap items-baseline gap-x-[10px]">
            <span className="text-[13.5px] font-semibold text-[color:var(--fg)]">{copy.never}</span>
            <span className="font-mono text-[11px] text-[color:var(--fg-muted)]">{copy.neverCount(r.never.length, total)}</span>
          </div>
          <div className="flex flex-wrap gap-x-[16px] gap-y-[4px]">
            {r.never.map((d) => (
              <span key={d.id} className="inline-flex min-h-[30px] max-w-full items-center"><DeckName id={d.id} name={d.name} identity={d.identity} small /></span>
            ))}
          </div>
        </div>
      ) : null}
      {groups.map(({ group, lanes }) => (
        <div key={group} data-stats-age={group} className="flex flex-col">
          {/* The deck refresh's group head (Your deck's All groups): diamond, display face, mono count; the rows' hairlines follow. */}
          <h4 className="m-0 flex items-center gap-[9px] pb-[6px] font-display text-[15px] font-semibold leading-[1.2] text-[color:var(--fg)] md:text-[16px]">
            <span aria-hidden className="text-[8px] leading-none text-[color:var(--accent-text)]">◆</span>
            {copy.groups[group]}
            <span className="font-mono text-[11px] font-normal tracking-[.08em] text-[color:var(--accent-text)]">{copy.groupCount(lanes.length)}</span>
          </h4>
          {lanes.map((lane) => (
            <div
              key={lane.deck.id}
              data-stats-lane={lane.deck.id}
              className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-[10px] gap-y-[5px] border-b border-b-[color:var(--border)] py-[8px] [grid-template-areas:'n_f'_'b_r'] last:border-b-0 md:min-h-[44px] md:grid-cols-[minmax(0,1fr)_auto_104px] md:gap-[14px] md:py-[4px] md:[grid-template-areas:'n_b_f']"
            >
              <span className="min-w-0 [grid-area:n]"><DeckName id={lane.deck.id} name={lane.deck.name} identity={lane.deck.identity} /></span>
              <span className="flex min-w-0 items-center gap-[8px] [grid-area:b]">
                <Beads beads={lane.beads} max={BEADS.phone} className="flex md:hidden" />
                <Beads beads={lane.beads} max={BEADS.wide} className="hidden md:flex" />
              </span>
              <span className="flex flex-col items-end gap-[1px] [grid-area:f]">
                <span className="whitespace-nowrap font-mono text-[11.5px] text-[color:var(--fg)]">{copy.ago(lane.ago)}</span>
                <span className="hidden whitespace-nowrap font-mono text-[10px] text-[color:var(--fg-faint)] md:block">{copy.won(lane.wins, lane.games)}</span>
              </span>
              {/* Phone: the record under the date, right of the beads. Desktop: under the date in the same column. */}
              <span className="whitespace-nowrap text-right font-mono text-[10px] text-[color:var(--fg-faint)] [grid-area:r] md:hidden">{copy.won(lane.wins, lane.games)}</span>
              <span className="sr-only">{copy.deckResult(lane.wins, lane.games, lane.pods)}. {copy.gamesAria(lane.beads.map((b) => ({ result: b.result, date: DAY.format(new Date(b.playedAt)) })))}</span>
            </div>
          ))}
        </div>
      ))}
    </>
  );
}
