"use client";
// "Strategies for this commander" on the commander page (`design/design_handoff_the99_commander_strategies/`, 1 to 3): how most
// people play it first, then up to three less obvious strategies, each closed to a sentence and its cards.

import Link from "next/link";
import { useId, useState, type ReactNode } from "react";
import type { CommanderStrategiesView, IdeaView, StrategyCardView, TypicalView } from "../../lib/commander-strategies/types";
import { strategyIdeasCopy as copy } from "../../lib/copy/strategy-ideas";
import { priceCopy } from "../../lib/copy/price";
import { drawsMarker } from "../../lib/decks/availability";
import { formatPriceFigure, priceState } from "../../lib/decks/price";
import { CardDetailTrigger, toSibling, type Sibling } from "../cards/card-detail-context";
import { DeckBox, DeckBoxBand, DeckBoxFoot } from "../decks/deck-box";
import { AiLabel } from "../ui/ai-label";
import { AvailabilityMarker } from "../ui/availability-marker";
import { ArrowLabel, Chevron } from "../ui/chevron";
import { OwnershipDot } from "../ui/ownership-dot";
import { TOUCH_HIT_INLINE } from "../ui/touch-hit";
import { PendingReporter } from "../shell/pending-reporter";

const LABEL = "font-mono text-[10px] font-medium uppercase leading-[1.35] tracking-[0.14em] text-[color:var(--fg-faint)]";
const TEXT = "m-0 text-[13px] leading-[1.6] text-[color:var(--fg-body)] [text-wrap:pretty]";
const LINK = `${TOUCH_HIT_INLINE} inline-flex cursor-pointer items-center gap-[7px] border-0 bg-transparent p-0 font-sans text-[13px] text-[color:var(--accent-text)]`;
const PRESS = "inline-flex min-h-[44px] items-center rounded-[8px] border border-solid border-[color:var(--border-strong)] bg-transparent px-[14px] font-sans text-[13px] font-semibold text-[color:var(--fg)] no-underline transition-colors hover:border-[color:var(--accent)] hover:text-[color:var(--accent-hover)] md:min-h-[36px]";
const CARD = "flex flex-col gap-[10px] rounded-[10px] border border-solid p-[12px] md:p-[14px]";
const LOOK = {
  page: "border-[color:var(--border)] bg-[color:var(--surface-sunken)]",
  sheet: "border-[color:var(--border-strong)] bg-[color:var(--surface)]",
  picked: "border-[color:var(--accent)] bg-[color:color-mix(in_oklab,var(--accent)_10%,var(--surface))]",
};

/** How many cards a closed strategy shows, and how many rows an open one starts with. */
const STRIP = 5;
const ROWS = 6;

function Face({ imageUri, className }: { imageUri: string | null; className: string }) {
  return imageUri
    // eslint-disable-next-line @next/next/no-img-element -- a card face from the catalog's own CDN, as the deck rows draw it
    ? <img src={imageUri} alt="" loading="lazy" className={`block rounded-[4px] bg-[color:var(--elevated)] object-cover ${className}`} />
    : <span aria-hidden className={`block rounded-[4px] bg-[color:var(--elevated)] ${className}`} />;
}

/** A row's right-hand end: owned, with a mark where no copy is free, or what a copy costs. */
function Holding({ id, card, newestAsOf }: { id: string; card: StrategyCardView; newestAsOf: Date | null }) {
  const state = priceState(card.price, newestAsOf);
  const figure = state === "soldOut" ? priceCopy.tag.soldOut : card.price && formatPriceFigure(card.price, state);
  return (
    <span id={id} className="ml-auto flex flex-none items-center gap-[6px] font-mono text-[11px] text-[color:var(--fg-muted)]">
      <OwnershipDot owned={card.owned} size={6} className="block" />
      {!card.owned
        ? figure ?? <><span aria-hidden>{copy.noPrice}</span><span className="sr-only">{copy.noPriceAria}</span></>
        : drawsMarker(card)
          ? <AvailabilityMarker availability={card.availability} nameless seam="var(--surface-sunken)" className="flex-none font-mono text-[11px]" />
          : copy.owned}
    </span>
  );
}

/** A card that opens its details on a page, and is only drawn in a sheet, which has no details of its own to open. */
function Opens({ card, siblings, describedBy, className, children }: {
  card: StrategyCardView; siblings: readonly Sibling[] | null; describedBy?: string; className: string; children: ReactNode;
}) {
  if (siblings === null) return <span className={className}>{children}</span>;
  return (
    <CardDetailTrigger oracleId={card.oracleId} name={card.name} siblings={siblings} imageUri={card.imageUri} preview describedBy={describedBy} className={`cursor-pointer p-0 ${className}`}>
      {children}
    </CardDetailTrigger>
  );
}

/** `siblings` null: the cards don't open (`Opens`). */
function KeyCards<C extends StrategyCardView>({ cards, siblings, newestAsOf, says }: {
  cards: readonly C[]; siblings: readonly Sibling[] | null; newestAsOf: Date | null; says: (card: C) => string | null;
}) {
  const [all, setAll] = useState(false);
  const id = useId();
  return (
    <div className="flex flex-col gap-[8px]">
      <span className={LABEL}>{copy.cards}</span>
      <ul id={id} className="m-0 grid list-none gap-x-[22px] gap-y-[10px] p-0 md:grid-cols-2">
        {(all ? cards : cards.slice(0, ROWS)).map((c) => (
          <li key={c.oracleId}>
            <Opens card={c} siblings={siblings} describedBy={`${id}-${c.oracleId}-own ${id}-${c.oracleId}-says`} className="flex w-full items-start gap-[10px] text-left font-sans">
              <Face imageUri={c.imageUri} className="h-[50px] w-[36px] flex-none" />
              <span className="flex min-w-0 flex-1 flex-col gap-[2px]">
                <span className="flex items-center gap-[8px]">
                  <span className="min-w-0 truncate text-[13px] font-semibold leading-[1.35] text-[color:var(--fg)]">{c.name}</span>
                  <Holding id={`${id}-${c.oracleId}-own`} card={c} newestAsOf={newestAsOf} />
                </span>
                {says(c) !== null && <span id={`${id}-${c.oracleId}-says`} className="text-[12.5px] leading-[1.5] text-[color:var(--fg-muted)]">{says(c)}</span>}
              </span>
            </Opens>
          </li>
        ))}
      </ul>
      {cards.length > ROWS && (
        <button type="button" aria-expanded={all} aria-controls={id} onClick={() => setAll(!all)} className={`${LINK} my-[13px] self-start md:my-[6px] underline underline-offset-2`}>
          {all ? copy.showFewer : copy.showAll(cards.length)}
        </button>
      )}
    </div>
  );
}

/** What both kinds of card share: the words beside the cards, how many the reader owns, and the rest behind How it works. */
function StrategyCard({ name, over, line, owns, cards, siblings, look = "page", press, children }: {
  name: string | null; over?: ReactNode; line: string | null; owns: string;
  cards: readonly StrategyCardView[]; siblings: readonly Sibling[] | null; look?: keyof typeof LOOK; press: ReactNode; children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const spoken = name ?? copy.typical;
  return (
    <article className={`${CARD} ${LOOK[look]}`}>
      <div className="flex flex-col gap-[10px] md:flex-row md:items-start md:justify-between md:gap-[20px]">
        <div className="flex min-w-0 flex-1 flex-col gap-[5px]">
          {over}
          {name !== null && <h4 className="m-0 font-sans text-[15px] font-semibold leading-[1.3] text-[color:var(--fg)]">{name}</h4>}
          {line !== null && <p className={TEXT}>{line}</p>}
        </div>
        {cards.length > 0 && (
          <div className="flex flex-none flex-col gap-[7px] md:items-end">
            <div className="flex gap-[5px]">
              {cards.slice(0, STRIP).map((c) => (
                <Opens key={c.oracleId} card={c} siblings={siblings} className="flex-none rounded-[4px]">
                  <Face imageUri={c.imageUri} className={look === "page" ? "h-[67px] w-[48px] md:h-[84px] md:w-[60px]" : "h-[59px] w-[42px]"} />
                </Opens>
              ))}
            </div>
            <span className="font-mono text-[11px] leading-[1.4] text-[color:var(--fg-muted)]">{owns}</span>
          </div>
        )}
      </div>
      <div id={id} hidden={!open} className={open ? "flex flex-col gap-[14px] border-0 border-t border-solid border-t-[color:var(--border)] pt-[12px]" : undefined}>
        {open && children}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-[16px]">
        <button type="button" aria-expanded={open} aria-controls={id} aria-label={open ? copy.shutAria(spoken) : copy.howAria(spoken)} onClick={() => setOpen(!open)} className={LINK}>
          {open ? copy.shut : copy.how}<Chevron kind="disclosure" open={open} />
        </button>
        {press}
      </div>
    </article>
  );
}

function BuildLink({ href, name }: { href: string; name: string }) {
  return (
    <Link href={href} aria-label={copy.buildAria(name)} className={PRESS}>
      <ArrowLabel>{copy.build}</ArrowLabel>
      <PendingReporter href={href} />
    </Link>
  );
}

const ownedOf = (cards: readonly StrategyCardView[]) => cards.filter((c) => c.owned).length;

function TypicalCard({ typical, href, newestAsOf }: { typical: TypicalView; href: string; newestAsOf: Date | null }) {
  const siblings = typical.cards.map(toSibling);
  return (
    <StrategyCard name={typical.name} line={typical.line} owns={copy.ownTypical(ownedOf(typical.cards), typical.cards.length)} cards={typical.cards} siblings={siblings} press={<BuildLink href={href} name={typical.name ?? copy.typical} />}>
      {typical.themes.length > 0 && (
        <div className="flex flex-col gap-[8px]">
          <span className={LABEL}>{copy.themes}</span>
          <ul className="m-0 flex list-none flex-wrap gap-[6px] p-0">
            {typical.themes.map((t) => (
              <li key={t.label} className="flex items-baseline gap-[7px] rounded-full border border-solid border-[color:var(--border-strong)] px-[11px] py-[5px] text-[12.5px] leading-[1.3] text-[color:var(--fg)]">
                {t.label}<span className="font-mono text-[10.5px] text-[color:var(--fg-muted)]">{t.count.toLocaleString("en-US")}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {typical.cards.length > 0 && (
        <KeyCards cards={typical.cards} siblings={siblings} newestAsOf={newestAsOf} says={(c) => (c.inclusionPct === null ? null : copy.inclusion(c.inclusionPct))} />
      )}
    </StrategyCard>
  );
}

/** A less obvious strategy: on the commander's page it builds a deck (`href`); in Guided build it is picked for one (`pick`), and counts the copies that are free for it. */
export function IdeaCard({ idea, newestAsOf, ...way }: { idea: IdeaView; newestAsOf: Date | null } & ({ href: string } | { pick: { on: boolean; free: number; press: () => void } })) {
  const pick = "pick" in way ? way.pick : null;
  const siblings = pick ? null : idea.cards.map(toSibling);
  return (
    <StrategyCard
      name={idea.name} line={idea.pitch} owns={copy.own(pick ? pick.free : ownedOf(idea.cards), idea.cards.length)} cards={idea.cards} siblings={siblings}
      look={pick === null ? "page" : pick.on ? "picked" : "sheet"}
      press={"pick" in way
        ? <button type="button" aria-label={copy.guided.pressAria(way.pick.on ? "remove" : idea.kind, idea.name)} onClick={way.pick.press} className={`${PRESS} cursor-pointer`}>{copy.guided.press[way.pick.on ? "remove" : idea.kind]}</button>
        : <BuildLink href={way.href} name={idea.name} />}
      over={(
        <span className="font-mono text-[10.5px] leading-[1.4]">
          <span className="text-[color:var(--accent-text)]">{copy.kind[idea.kind]}</span>
          <span className="text-[color:var(--fg-muted)]"> · {copy.role[idea.role]}</span>
        </span>
      )}
    >
      <div className="flex flex-col gap-[4px]"><span className={LABEL}>{copy.why}</span><p className={TEXT}>{idea.why}</p></div>
      <KeyCards cards={idea.cards} siblings={siblings} newestAsOf={newestAsOf} says={(c) => c.job} />
      <div className="grid gap-[14px] md:grid-cols-2 md:gap-[22px]">
        <div className="flex flex-col gap-[4px]"><span className={LABEL}>{copy.early}</span><p className={TEXT}>{idea.early}</p></div>
        <div className="flex flex-col gap-[4px]">
          <span className={LABEL}>{copy.stops}</span>
          <p className={TEXT}>
            {idea.hinge !== null && <strong className="font-semibold text-[color:var(--fg)]">{copy.hinge(idea.hinge)} </strong>}
            {idea.catch}
          </p>
        </div>
      </div>
    </StrategyCard>
  );
}

/** Role coverage's group head (commander page R1, K4): the small diamond, the display name, the mono count, a quiet figure at the end. */
function GroupHead({ title, count, end, first = false }: { title: string; count?: number; end?: string; first?: boolean }) {
  return (
    <div className={`flex items-center gap-[9px] ${first ? "pt-[2px]" : "pt-[10px]"}`}>
      <h3 className="m-0 flex items-center gap-[9px] font-display text-[15px] font-semibold leading-[1.2] text-[color:var(--fg)] md:text-[16px]">
        <span aria-hidden className="text-[8px] leading-none text-[color:var(--accent-text)]">◆</span>{title}
      </h3>
      {count !== undefined && <span className="font-mono text-[11px] text-[color:var(--accent-text)]">{count}</span>}
      {end !== undefined && <span className="ml-auto font-mono text-[11px] text-[color:var(--fg-faint)]">{end}</span>}
    </div>
  );
}

export function StrategyIdeas({ strategies: { typical, ideas }, commanderOracleId, newestAsOf }: {
  strategies: CommanderStrategiesView; commanderOracleId: string; newestAsOf: Date | null;
}) {
  if (typical === null && ideas.length === 0) return null;
  const href = (strategy?: string) => `/decks?${new URLSearchParams({ commander: commanderOracleId, ...(strategy ? { strategy } : {}) })}`;
  return (
    <DeckBox className="!mt-0" data-testid="commander-strategies">
      <DeckBoxBand title={copy.heading} after={typical?.line != null || ideas.length > 0 ? <AiLabel /> : null} />
      <div className="flex flex-col gap-[12px] px-[14px] py-[14px] md:px-[16px]">
        {typical !== null && <GroupHead first title={copy.typical} end={copy.decks(typical.decks)} />}
        {typical !== null && <TypicalCard typical={typical} href={href()} newestAsOf={newestAsOf} />}
        {ideas.length > 0 && <GroupHead first={typical === null} title={copy.less} count={ideas.length} />}
        {ideas.map((i) => <IdeaCard key={i.id} idea={i} href={href(i.id)} newestAsOf={newestAsOf} />)}
      </div>
      <DeckBoxFoot><p className="m-0 font-mono text-[11px] leading-[1.5] text-[color:var(--fg-muted)]">{copy.buildNote}</p></DeckBoxFoot>
    </DeckBox>
  );
}
