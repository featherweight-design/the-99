"use client";
// The release page (Set release R1–R8, R16). Signed in; one page per release, a main set and its Commander set as one.
// Every block is a shipped pattern: Home's section head, the deck tabs' DeckBox, the set grid's SetCell at the set grid's
// tracks (with `showcase`: full art, R16), the precons list's PreconTile. A block with nothing for this reader is left
// out rather than drawn empty (C10), so a reader with no decks sees the hero, the commanders, the precons and the story.
//
// Two days matter (C13): release day, when a deck's box lists the release's new cards inside its colours, and from
// `edhrecOn` (about 14 days on), when the same box lists EDHREC's new-cards picks for its commander and New commanders
// gain Build around.

import Link from "next/link";
import { useEffect, useMemo, type ReactNode } from "react";
import { HomeSectionHead } from "../home/home-section-head";
import { DeckBox, DeckBoxBand, DeckBoxFoot } from "../decks/deck-box";
import { SetCell } from "../sets/set-cell";
import { PreconTile } from "../decks/precons/precon-tile";
import { Face } from "../social/face";
import { BuyPrecon } from "../stores/buy-precon";
import { PANEL } from "../social/section-panel";
import { CARD_GRID_TRACKS } from "../ui/card-grid";
import { CardDetailProvider, useCardDetailIfAny } from "../cards/card-detail-provider";
import { ReleaseHero } from "./release-hero";
import { releaseCopy as c } from "../../lib/copy/release";
import { parseAsOf, type PriceFact } from "../../lib/decks/price";
import type { Cell } from "../../lib/sets/completion";
import type { ReleaseFriend, ReleaseView } from "../../lib/releases/page";
import { PersonText } from "../../lib/person-name";
import { PendingReporter } from "../shell/pending-reporter";
import { captureEngagement } from "../../lib/analytics/posthog";
import { releaseCode } from "../../lib/analytics/engagement-events";

const LINK = "font-sans text-[13px] font-medium whitespace-nowrap text-[color:var(--fg-muted)] md:hover:text-[color:var(--accent-text)]";
const ACCENT_LINK = "font-sans text-[13.5px] font-semibold whitespace-nowrap text-[color:var(--accent-text)]";
const CAPTION = "m-0 font-mono text-[10px] uppercase tracking-[0.12em] text-[color:var(--fg-faint)]";

function Block({ id, title, count, children }: { id: string; title: string; count?: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} data-release-block={id} className="flex flex-col gap-[14px]">
      <HomeSectionHead id={id} count={count}>{title}</HomeSectionHead>
      {children}
    </section>
  );
}

type Grid = { prices: Map<string, PriceFact>; newest: Date | null; onOpen?: (oracleId: string) => void };

function Cells({ cells, foot, cap = false, prices, newest, onOpen }: Grid & { cells: Cell[]; foot?: (cell: Cell) => ReactNode; cap?: boolean }) {
  return (
    <div className={`grid ${CARD_GRID_TRACKS} gap-x-[8px] gap-y-[18px] md:gap-x-[20px]`}>
      {cells.map((cell, i) => (
        // A deck box keeps to one row on a phone (three); six from md, then the foot links the rest (R3).
        <div key={cell.scryfallId} data-release-cell="" className={`flex min-w-0 flex-col gap-[8px] ${cap && i >= 3 ? "max-md:hidden" : ""}`}>
          <SetCell showcase cell={cell} price={prices.get(cell.scryfallId) ?? null} newestAsOf={newest} onOpen={onOpen} />
          {foot ? foot(cell) : null}
        </div>
      ))}
    </div>
  );
}

/**
 * The page in its own card modal (as the set page's grid): a cell opens the card. A printing picked there shows on the
 * next visit: the page's payload is cached and the pick's cache drop runs after the write returns, so an immediate
 * refresh would only redraw the old pick.
 */
export function ReleasePage(props: { view: ReleaseView; friends?: ReleaseFriend[]; preview?: ReactNode }) {
  return (
    <CardDetailProvider>
      <ReleaseBody {...props} />
    </CardDetailProvider>
  );
}

function ReleaseBody({ view, friends = [], preview }: { view: ReleaseView; friends?: ReleaseFriend[]; preview?: ReactNode }) {
  const edhrec = view.fit === "edhrec";
  // The admin preview (its bar in `preview`) captures nothing (C29): it is the admin checking a stage, not a reader.
  const live = !preview;
  const code = releaseCode(view.code);
  useEffect(() => {
    if (live && code) captureEngagement("release_viewed", { code, stage: view.fit === "edhrec" ? "day14" : "day0" });
  }, [live, code, view.fit]);
  const deckOpen = live ? () => captureEngagement("release_deck_open", { fit: view.fit }) : undefined;
  const detail = useCardDetailIfAny();
  const prices = useMemo(() => {
    const byId = new Map<string, PriceFact>();
    for (const p of view.prices) {
      byId.set(p.scryfallId, { cents: p.cents, foilCents: p.foilCents, etchedCents: p.etchedCents, asOf: parseAsOf(p.asOf), ...(p.soldOut && { soldOut: true as const }) });
    }
    return byId;
  }, [view.prices]);
  const g: Grid = { prices, newest: view.newestAsOf ? parseAsOf(view.newestAsOf) : null, onOpen: detail ? (id) => detail.open(id) : undefined };
  const premium = view.precons.filter((p) => p.twinName !== null).length;
  return (
    <div className="mx-auto flex w-full max-w-[1180px] flex-col gap-[36px] px-[16px] pt-[16px] pb-[48px] md:gap-[44px] md:px-[34px] md:pt-[28px]">
      {preview}
      <ReleaseHero code={view.code} theme={view.theme} name={view.name} iconSvgUri={view.iconSvgUri} stage={view.stage} line={view.line} date={view.date} cards={view.hero} />

      {view.decks.length > 0 ? (
        <Block id="release-decks" title={c.sections.forDecks} count={c.decks.count(view.decks.length)}>
          <div className="flex flex-col gap-[20px] md:gap-[28px]">
            {view.decks.map((d) => (
              <DeckBox key={d.id} aria-labelledby={`release-deck-${d.id}`} className="!mt-0">
                <DeckBoxBand
                  id={`release-deck-${d.id}`}
                  title={d.name}
                  truncate
                  aside={<Link href={`/decks/${d.id}?tab=consider`} onClick={deckOpen} className={`flex min-h-[44px] flex-none items-center ${LINK} md:min-h-0`}>{`${c.decks.consider} ›`}<PendingReporter href={`/decks/${d.id}?tab=consider`} /></Link>}
                />
                <div className="flex flex-col gap-[12px] p-[12px] md:p-[16px]">
                  <p className={CAPTION}>
                    {edhrec ? c.decks.edhrec(d.commander) : <>{c.decks.colours}<span className="before:mx-[7px] before:content-['·']">{c.decks.coloursWait(view.edhrecOn)}</span></>}
                  </p>
                  <Cells cells={d.cells} cap {...g} />
                </div>
                {/* The rest on the set page filtered to this deck: past three on a phone, past six from md. */}
                {d.morePhone > 0 || d.more > 0 ? (
                  <DeckBoxFoot className={d.more > 0 ? "" : "md:hidden"}>
                    {d.morePhone > 0 ? <Link href={`/collection/sets/${view.code}?deck=${d.id}`} onClick={deckOpen} className={`${LINK} self-start md:hidden`}>{c.decks.more(d.morePhone)}<PendingReporter href={`/collection/sets/${view.code}?deck=${d.id}`} /></Link> : null}
                    {d.more > 0 ? <Link href={`/collection/sets/${view.code}?deck=${d.id}`} onClick={deckOpen} className={`${LINK} self-start max-md:hidden`}>{c.decks.more(d.more)}<PendingReporter href={`/collection/sets/${view.code}?deck=${d.id}`} /></Link> : null}
                  </DeckBoxFoot>
                ) : null}
              </DeckBox>
            ))}
          </div>
        </Block>
      ) : null}

      {view.commanders.length > 0 ? (
        <Block id="release-commanders" title={c.sections.commanders} count={String(view.commanders.length)}>
          {edhrec ? null : <p className="m-0 text-[13.5px] leading-[1.5] text-[color:var(--fg-body)]">{c.commanders.wait(view.edhrecOn)}</p>}
          <Cells
            cells={view.commanders}
            {...g}
            foot={edhrec ? (cell) => (
              <span className="flex min-w-0 flex-wrap items-baseline gap-x-[8px] gap-y-[2px] px-[2px]">
                <Link href={`/decks/new?commander=${cell.oracleId}`} onClick={live ? () => captureEngagement("release_build_around", {}) : undefined} className={ACCENT_LINK}>{c.commanders.build}<PendingReporter href={`/decks/new?commander=${cell.oracleId}`} /></Link>
                <span className="font-mono text-[10.5px] text-[color:var(--fg-muted)]">{c.commanders.cost}</span>
              </span>
            ) : undefined}
          />
        </Block>
      ) : null}

      {view.precons.length > 0 ? (
        <Block id="release-precons" title={c.sections.precons} count={String(view.precons.length)}>
          <p className="m-0 text-[13.5px] leading-[1.5] text-[color:var(--fg-body)]">{c.precons.line(view.precons.length, premium)}</p>
          <ul className={`m-0 grid list-none gap-x-[8px] gap-y-[18px] p-0 ${CARD_GRID_TRACKS} md:gap-x-[20px]`}>
            {view.precons.map((row) => (
              <PreconTile key={row.fileName} row={row} href={`/decks/precons/${encodeURIComponent(row.fileName)}`} eager />
            ))}
          </ul>
          <BuyPrecon query={`${view.decksName} Commander Deck`} set={view.decksName} track={live} />
        </Block>
      ) : null}

      <div className="grid gap-[36px] md:grid-cols-2 md:gap-[28px]">
        <Block id="release-story" title={c.sections.story}>
          <div className={`${PANEL} !mt-0 flex flex-col`}>
            <a href={view.story.url} target="_blank" rel="noopener" className="flex min-h-[56px] flex-col justify-center gap-[2px] px-[14px] py-[10px] no-underline md:px-[16px]">
              <span className={ACCENT_LINK}>{c.story.wizards}</span>
              <span className="text-[12.5px] text-[color:var(--fg-muted)]">{c.story.wizardsLine}</span>
            </a>
            {view.story.pieces.map((p) => (
              <Link key={p.n} href={p.href} className="flex min-h-[56px] flex-col justify-center gap-[2px] px-[14px] py-[10px] no-underline [border-top:1px_solid_var(--border)] md:px-[16px]">
                <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[color:var(--fg-faint)]">{c.story.piece(p.arc, p.n, p.of)}</span>
                <span className="text-[14px] font-semibold text-[color:var(--fg)]">{p.title}</span>
                <PendingReporter href={p.href} />
              </Link>
            ))}
            {view.story.next ? (
              <DeckBoxFoot><span className="font-mono text-[10.5px] text-[color:var(--fg-muted)]">{c.story.nextOn(view.story.next)}</span></DeckBoxFoot>
            ) : null}
          </div>
        </Block>

        <div className="flex flex-col gap-[36px] md:gap-[28px]">
          <Block id="release-set" title={c.sections.yourSet}>
            <div className={`${PANEL} !mt-0 flex min-h-[56px] items-center justify-between gap-[12px] px-[14px] py-[10px] md:px-[16px]`}>
              <span className="text-[14px] text-[color:var(--fg)]">{c.yourSet.own(view.yourSet.owned, view.yourSet.of)}</span>
              <Link href={`/collection/sets/${view.code}`} className={ACCENT_LINK}>{c.yourSet.checklist}<PendingReporter href={`/collection/sets/${view.code}`} /></Link>
            </div>
          </Block>

          {friends.length > 0 ? (
            <Block id="release-friends" title={c.sections.friends} count={String(friends.length)}>
              <ul className={`${PANEL} !mt-0 m-0 flex list-none flex-col p-0`}>
                {friends.map((f, i) => (
                  <li key={f.publicId} className={`flex min-h-[56px] items-center gap-[12px] px-[14px] py-[8px] md:px-[16px] ${i > 0 ? "[border-top:1px_solid_var(--border)]" : ""}`}>
                    <Face name={f.name} commander={f.art ? { artCropUri: f.art } : null} size={36} />
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="text-[14px] font-semibold text-[color:var(--fg)]"><PersonText text={f.name} /></span>
                      <span className="text-[12.5px] text-[color:var(--fg-muted)]">{c.friends.spares(f.spares)}</span>
                    </span>
                    <Link href={`/friends/${f.publicId}/spares`} className={ACCENT_LINK}>{c.friends.trade}<PendingReporter href={`/friends/${f.publicId}/spares`} /></Link>
                  </li>
                ))}
              </ul>
            </Block>
          ) : null}
        </div>
      </div>
    </div>
  );
}
