// Card of the week, one week's piece (Lore handoff A1–A4). Props only: `/lore/[slug]` draws it, and Admin › Lore's
// Preview draws it from the unsaved draft. The story is Wizards'; the page retells it short in The 99's words and sends
// the reader to Wizards for the rest. The reader's own lines come in as nodes: `owned` (You own) and `yours` (cards by this artist),
// a signed-in island, absent signed out and in Preview.

import type { ReactNode } from "react";
import type { LoreArcView, LorePieceData } from "../../lib/lore/view";
import { loreCopy as copy } from "../../lib/copy/lore";
import { IdentityPips } from "../commanders/commander-art";
import { DeckBox, DeckBoxBand, DeckBoxFoot } from "../decks/deck-box";
import { ExternalLink } from "../ui/external-link";
import { cardPagePath, scryfallArtistUrl } from "../public/links";

const MONO = "font-mono text-[10.5px] font-medium uppercase tracking-[.14em]";
const BODY = "m-0 text-[15px] leading-[1.7] text-[color:var(--fg-body)] md:text-[16px]";
const H2 = "m-0 flex items-center gap-[9px] font-display text-[17px] font-semibold leading-[1.2] text-[color:var(--fg)]";

function Diamond() {
  return <span aria-hidden className="h-[7px] w-[7px] flex-none rotate-45 bg-[color:var(--accent)]" />;
}

function CardFace({ piece, w }: { piece: LorePieceData; w: number }) {
  if (!piece.card?.image) return null;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- card art is a remote Scryfall image
    <img
      src={piece.card.image}
      alt={piece.card.name}
      style={{ width: w, height: Math.round((w * 88) / 63) }}
      className="block flex-none -rotate-2 rounded-[4.75%/3.5%] shadow-[0_14px_30px_rgba(0,0,0,.55)]"
    />
  );
}

function OpenCard({ piece }: { piece: LorePieceData }) {
  if (!piece.card?.slug) return null;
  return (
    <a href={cardPagePath(piece.card.slug)} className="self-start text-[13px] font-medium text-[color:var(--fg)] no-underline">
      {copy.openCard} ›
    </a>
  );
}

function ArtistBox({ piece, yours }: { piece: LorePieceData; yours?: ReactNode }) {
  const artist = piece.card?.artist;
  if (!artist) return null;
  return (
    <DeckBox className="mt-0! md:mt-0!">
      <DeckBoxBand title={copy.artistHead} />
      <div className="flex flex-col gap-[6px] px-[14px] py-[12px] md:px-[16px]">
        <p className="m-0 font-display text-[16px] font-semibold text-[color:var(--fg)]">{artist}</p>
        <p className="m-0 text-[13px] leading-[1.5] text-[color:var(--fg-muted)]">{copy.artistLine}</p>
        {yours}
      </div>
      <DeckBoxFoot>
        <ExternalLink href={scryfallArtistUrl(artist)} label={copy.artistSearch(artist)} className="text-[13px] font-medium" />
      </DeckBoxFoot>
    </DeckBox>
  );
}

function Sources({ piece }: { piece: LorePieceData }) {
  if (piece.sources.length === 0) return null;
  return (
    <DeckBox className="mt-0! md:mt-0!" aria-labelledby="lore-sources">
      <DeckBoxBand id="lore-sources" title={copy.sourcesHead} />
      <p className="m-0 px-[14px] pt-[12px] text-[13.5px] leading-[1.55] text-[color:var(--fg-body)] md:px-[16px]">{copy.sourcesLead}</p>
      <ul className="m-0 flex list-none flex-col p-0 px-[14px] py-[6px] md:px-[16px]">
        {piece.sources.map((s) => (
          <li key={s.url} className="flex min-h-[52px] items-center justify-between gap-[14px] py-[8px] [&+&]:[border-top:1px_solid_var(--border)]">
            <span className="flex min-w-0 flex-col gap-[2px]">
              <span className="text-[14px] font-medium text-[color:var(--fg)] [overflow-wrap:anywhere]">{s.title}</span>
              {s.by && <span className="font-mono text-[11px] text-[color:var(--fg-muted)]">{s.by}</span>}
            </span>
            <ExternalLink href={s.url} label={s.kind === "listen" ? copy.listen : copy.read} className="flex-none text-[13px] font-medium whitespace-nowrap" />
          </li>
        ))}
      </ul>
    </DeckBox>
  );
}

/**
 * The arc: every week, the current one marked; later weeks by label and date only until they are out (Q4). An out week
 * that is not the current one links to its page when the read knows its address.
 * - `thisWeek`: the marked week is this week's piece, so it reads "This week"; an older piece (or an off week) gives its date.
 * - `here`: the marked week is the page being read (a piece page), so it is the current page for assistive tech.
 */
export function ArcStrip({ arc, current, thisWeek, here }: { arc: LoreArcView; current: number | null; thisWeek: boolean; here: boolean }) {
  const six = arc.weeks > 5;
  const head = `lore-arc-${arc.id}`;
  return (
    <DeckBox className="mt-0! md:mt-0!" aria-labelledby={head}>
      <DeckBoxBand id={head} title={arc.name} count={copy.weeks(arc.weeks).toUpperCase()} />
      <p className="m-0 px-[14px] pt-[12px] text-[13.5px] leading-[1.55] text-[color:var(--fg-body)] md:px-[16px]">{arc.line}</p>
      <ol className={`m-0 grid list-none grid-cols-1 gap-[8px] p-[12px_14px_14px] md:p-[12px_16px_16px] ${six ? "md:grid-cols-6" : "md:grid-cols-5"}`}>
        {arc.parts.map((p) => {
          const now = p.week === current;
          const href = !now && p.out && p.slug ? `/lore/${p.slug}` : null;
          const body = (
            <>
              {p.art ? (
                // eslint-disable-next-line @next/next/no-img-element -- card art is a remote Scryfall image
                <img src={p.art} alt="" className="block h-[40px] w-[56px] flex-none rounded-[6px] object-cover md:h-[72px] md:w-full" />
              ) : (
                <span aria-hidden className="flex h-[40px] w-[56px] flex-none items-center justify-center rounded-[6px] bg-[color:var(--surface-sunken)] md:h-[72px] md:w-full">
                  {p.colors.length > 0 && <IdentityPips colorIdentity={[...p.colors]} size={9} gap={4} />}
                </span>
              )}
              <span className="flex min-w-0 flex-col gap-[2px]">
                <span className={`${MONO} text-[9.5px] ${now ? "text-[color:var(--accent-text)]" : "text-[color:var(--fg-muted)]"}`}>{now && thisWeek ? copy.partNow(p.week) : copy.partWhen(p.week, p.date)}</span>
                <span className="text-[13px] leading-[1.35] font-medium text-[color:var(--fg)]">{p.card ? p.card.split(",")[0] : p.label}</span>
                {p.card ? <span className="text-[12px] text-[color:var(--fg-muted)]">{p.label}</span> : !p.out && <span className="text-[12px] text-[color:var(--fg-faint)]">{copy.notOut}</span>}
              </span>
            </>
          );
          const box = `flex flex-row items-center gap-[10px] rounded-[10px] p-[10px] md:flex-col md:items-start ${now ? "[border:1px_solid_var(--accent)] bg-[color:var(--surface-rail)]" : "[border:1px_solid_var(--border)]"}`;
          return (
            <li key={p.week} className="flex">
              {href ? (
                <a href={href} className={`${box} w-full no-underline hover:[border-color:var(--fg-faint)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--accent)]`}>{body}</a>
              ) : (
                <div className={`${box} w-full`} aria-current={now && here ? "page" : undefined}>{body}</div>
              )}
            </li>
          );
        })}
      </ol>
    </DeckBox>
  );
}

/** The story: plain paragraphs, the card's flavor text as the pull quote after the second (or last, if fewer). */
function Story({ piece }: { piece: LorePieceData }) {
  const at = Math.min(2, piece.body.length);
  const flavor = piece.card?.flavorText;
  const quote = flavor && piece.card ? (
    <blockquote className="m-0 flex flex-col gap-[6px] [border-left:3px_solid_var(--accent)] py-[4px] pl-[18px]">
      <p className="m-0 font-sans text-[18px] leading-[1.5] whitespace-pre-line text-[color:var(--fg)] italic md:text-[21px]">“{flavor}”</p>
      <cite className="font-mono text-[11px] text-[color:var(--fg-muted)] not-italic">{copy.flavorCite(piece.card.name)}</cite>
    </blockquote>
  ) : null;
  return (
    <div className="flex max-w-[680px] flex-col gap-[16px]">
      {piece.body.slice(0, at).map((p, i) => <p key={i} className={`${BODY} whitespace-pre-line`}>{p}</p>)}
      {quote}
      {piece.body.slice(at).map((p, i) => <p key={at + i} className={`${BODY} whitespace-pre-line`}>{p}</p>)}
    </div>
  );
}

export function LorePieceView({ piece, owned, yours, everyWeekHref = "/lore" }: { piece: LorePieceData; owned?: ReactNode; yours?: ReactNode; everyWeekHref?: string | null }) {
  const card = piece.card;
  const by = copy.byline(piece.writer, piece.dateLabel, piece.readMinutes);
  return (
    <article className="mx-auto flex w-full max-w-[1180px] flex-col px-[16px] pb-[40px] md:px-[34px]">
      <p className="m-0 pt-[16px] font-mono text-[11px] text-[color:var(--fg-faint)]">
        {everyWeekHref ? <a href={everyWeekHref} className="text-[color:var(--fg-muted)] no-underline">{copy.crumb}</a> : copy.crumb} › {piece.arc.name}
      </p>
      <header className="flex flex-col gap-[8px] pt-[18px] md:pt-[22px]">
        <p className={`m-0 ${MONO} text-[color:var(--accent-text)]`}>{copy.kicker(piece.week, piece.arc.weeks)}</p>
        <h1 className="m-0 font-display text-[27px] leading-[1.15] font-bold text-[color:var(--fg)] md:text-[38px]">{piece.title}</h1>
        {piece.hook && <p className="m-0 text-[15px] leading-[1.55] text-[color:var(--fg-body)] md:max-w-[680px] md:text-[17px]">{piece.hook}</p>}
        <p className="m-0 font-mono text-[11px] text-[color:var(--fg-muted)]">
          {by.by} <span className="text-[color:var(--fg)]">{by.writer}</span>{by.rest}
        </p>
      </header>

      <div className="mt-[18px] grid grid-cols-1 gap-[28px] md:mt-[24px] min-[1000px]:grid-cols-[minmax(0,1fr)_288px] min-[1000px]:gap-[44px]">
        <div className="flex min-w-0 flex-col gap-[22px]">
          {card?.art && (
            <figure className="m-0 flex flex-col gap-[8px]">
              {/* eslint-disable-next-line @next/next/no-img-element -- card art is a remote Scryfall image */}
              <img src={card.art} alt="" className="block h-[220px] w-full rounded-[12px] object-cover object-[50%_30%] md:h-[380px]" />
              {card.artist && <figcaption className="font-mono text-[11px] text-[color:var(--fg-muted)]">{copy.artBy(card.artist, card.name)}</figcaption>}
            </figure>
          )}

          {card && (
            <div className="flex items-center gap-[16px] min-[1000px]:hidden">
              <CardFace piece={piece} w={104} />
              <div className="flex min-w-0 flex-col gap-[6px]">
                <p className="m-0 font-display text-[15px] font-semibold text-[color:var(--fg)]">{card.name}</p>
                <p className="m-0 font-mono text-[10.5px] text-[color:var(--fg-muted)]">{copy.setLine(card.setName, card.collectorNumber)}</p>
                {owned}
                <OpenCard piece={piece} />
              </div>
            </div>
          )}

          <Story piece={piece} />

          {piece.artNote && (
            <section className="flex max-w-[680px] flex-col gap-[12px]" aria-labelledby="lore-art">
              <h2 id="lore-art" className={H2}><Diamond />{copy.artHead}</h2>
              <p className={BODY}>{piece.artNote}</p>
            </section>
          )}

          <div className="min-[1000px]:hidden"><ArtistBox piece={piece} yours={yours} /></div>
          <Sources piece={piece} />
          <ArcStrip arc={piece.arc} current={piece.week} thisWeek={piece.thisWeek ?? true} here />
          <p className="m-0 text-[12px] leading-[1.55] text-[color:var(--fg-muted)] md:max-w-[680px]">
            {copy.foot(piece.writer)}
            {everyWeekHref && <>{" "}<a href={everyWeekHref} className="text-[color:var(--fg)] no-underline">{copy.everyWeek}</a></>}
          </p>
        </div>
        {card && (
          <aside className="hidden min-[1000px]:flex min-[1000px]:flex-col min-[1000px]:gap-[16px]">
            <div className="flex justify-center py-[6px]"><CardFace piece={piece} w={244} /></div>
            <div className="flex flex-col gap-[4px]">
              <p className="m-0 font-display text-[16px] font-semibold text-[color:var(--fg)]">{card.name}</p>
              <p className="m-0 font-mono text-[11px] text-[color:var(--fg-muted)]">{copy.setLine(card.setName, card.collectorNumber)}</p>
              {owned}
            </div>
            <OpenCard piece={piece} />
            <ArtistBox piece={piece} yours={yours} />
          </aside>
        )}
      </div>
    </article>
  );
}
