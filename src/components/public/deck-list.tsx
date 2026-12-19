"use client";
// The public deck page's list (public deck link L7, L8): the friend deck page's read-only groups by type, List and Cards,
// drawn from the public payload alone. A public surface (`check:public-reads`), so it borrows only pure parts (the group
// head, the cost pips, the tile shell and caption) and never the signed-in row or tile, which reach the deck's actions and
// the card details provider. Nothing about a reader: no ownership dot, own band, key or shares. A card press opens that
// card's public page (L8) while the public pages answer; with them off, a row is plain text and a tile plain art.

import { addPanelCopy } from "../../lib/copy/decks-builder";
import { preconsCopy } from "../../lib/copy/precons";
import { publicDeckCopy } from "../../lib/copy/public-deck";
import { viewToggleCopy } from "../../lib/copy/card-surfaces";
import { hasFrontFaceCost } from "../../lib/cards/faces";
import { groupByCardType, type CardTypeGroup } from "../../lib/decks/grouping";
import { isBasicType } from "../../lib/decks/basic-type";
import type { PublicDeckCard } from "../../lib/social/public-deck";
import { DecklistGroupHeader } from "../decks/decklist-group-header";
import { HoverPreviewProvider, usePreviewRow } from "../decks/hover-preview";
import { CardTileCaption, TILE_ART_CLIP_SCALED, TILE_ART_RATIO, TILE_FIELD, TILE_SHELL_SCALED } from "../ui/card-tile-caption";
import { COST_PIP_CAP, COST_PIP_SIZE, COST_TRACK, CostPips } from "../ui/cost-pips";
import { ROW_SHELL } from "../ui/row-shell";
import { useStoredView } from "../ui/use-stored-view";
import { ViewToggle, type ViewToggleOption } from "../ui/view-toggle";
import { printedNameOf } from "../../lib/cards/printed-name";
import { FadingImg } from "../ui/hydrated-art";
import { cardPagePath } from "./links";
import { NotLegalMark } from "../cards/not-legal-mark";
import { deckNoticesCopy } from "../../lib/copy/notices";

const RING = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--accent)]";

/** The type group the basics join (a group key from `groupByCardType`, drawn as its own header). */
const LANDS: CardTypeGroup = "Lands";

type View = "list" | "card";
const VIEWS: readonly [ViewToggleOption<View>, ViewToggleOption<View>] = [
  { value: "list", glyph: "≣", label: viewToggleCopy.deck.list },
  { value: "card", glyph: "▦", label: viewToggleCopy.deck.card },
];
const isView = (v: string): v is View => v === "list" || v === "card";
const VIEW_KEY = "the99:public:deckView";
const c = publicDeckCopy.page;


/** A card's name, linked to its public page while the public pages answer. */
function CardName({ card, links, className }: { card: PublicDeckCard; links: boolean; className: string }) {
  return links ? (
    <a href={cardPagePath(card.slug)} className={`${className} text-[color:var(--fg)] no-underline hover:underline ${RING}`}>{printedNameOf(card)}</a>
  ) : (
    <span className={`${className} text-[color:var(--fg)]`}>{printedNameOf(card)}</span>
  );
}

function Row({ card, links }: { card: PublicDeckCard; links: boolean }) {
  const cost = hasFrontFaceCost(card.manaCost) ? card.manaCost : null;
  // Desktop hover shows the deck's printing, with its film, as the friend page's rows do (L8).
  const preview = usePreviewRow(card.imageUri, card.foil);
  return (
    <li {...preview} data-public-deck-row className={`${ROW_SHELL} min-h-[34px] bg-[color:var(--surface-rail)] px-[9px] py-[7px] hover:bg-[color:var(--elevated-hover)]`}>
      <span className="flex min-w-0 flex-auto items-center gap-[6px]">
        <CardName card={card} links={links} className="min-w-0 overflow-hidden text-ellipsis whitespace-nowrap text-[13.5px]" />
        {card.quantity > 1 ? (
          <>
            <span aria-hidden className="flex-none font-mono text-[11px] tabular-nums text-[color:var(--fg-faint)]">{addPanelCopy.row.quantity(card.quantity)}</span>
            <span className="sr-only">{addPanelCopy.row.quantitySpoken(card.quantity)}</span>
          </>
        ) : null}
        {/* Not legal in Commander (banned mark handoff, C2), after the name. This page has no key and no card details, so
            the tooltip says it, on a tap too. */}
        {card.notLegal ? <NotLegalMark ground="--surface-rail" speak tapOnTouch /> : null}
      </span>
      {cost ? (
        <span className="flex flex-none items-center">
          <CostPips cost={cost} size={COST_PIP_SIZE} track={COST_TRACK} cap={COST_PIP_CAP} spoken />
        </span>
      ) : null}
    </li>
  );
}

/** A tile; a basic land's is the friend page's dashed tile, with no "not counted" tag (L7). */
function Tile({ card, links, basic = false }: { card: PublicDeckCard; links: boolean; basic?: boolean }) {
  const art = (
    <>
      {card.imageUri ? (
        // `FadingImg` marks the art's arrival, which the foil film waits on (globals.css holds a film beside an unmarked img).
        <FadingImg src={card.imageUri} alt="" decoding="async" loading="lazy" className="absolute inset-0 h-full w-full object-cover object-center" />
      ) : (
        <span className="flex h-full items-center justify-center text-center font-mono text-[9px] leading-[1.4] text-[color:var(--fg-locked)]">{addPanelCopy.tile.noArt}</span>
      )}
      {/* The foil film (foil handoff R1): the deck's printing is foil, and only over art. */}
      <span aria-hidden data-foil={card.imageUri && card.foil ? card.foil : undefined} className="pointer-events-none absolute inset-0 rounded-[inherit] shadow-[inset_0_0_0_1px_rgba(0,0,0,0.25)]" />
    </>
  );
  const artClass = `relative block w-full overflow-hidden ${TILE_ART_CLIP_SCALED}`;
  const artStyle = { aspectRatio: TILE_ART_RATIO, background: "var(--surface-sunken)" };
  return (
    <li data-public-deck-tile className={`flex flex-col ${TILE_FIELD}`}>
      <div className={`${TILE_SHELL_SCALED} relative ${basic ? "[border:1px_dashed_var(--border-dashed)] bg-transparent" : "bg-[color:var(--surface)] [border:1px_solid_var(--border)] transition-colors md:hover:[border:1px_solid_var(--border-strong)]"}`}>
        {links ? (
          <a href={cardPagePath(card.slug)} aria-label={`${printedNameOf(card)}${card.quantity > 1 ? `, ${addPanelCopy.row.quantitySpoken(card.quantity)}` : ""}${card.notLegal ? `, ${deckNoticesCopy.card.spoken}` : ""}`} className={`${artClass} ${RING}`} style={artStyle}>{art}</a>
        ) : (
          <span className={artClass} style={artStyle}>{art}</span>
        )}
        <CardTileCaption
          meta={
            card.quantity > 1 || card.notLegal ? (
              <>
                {card.quantity > 1 ? <span aria-hidden className="flex-none text-[color:var(--fg-body)]">{addPanelCopy.row.quantity(card.quantity)}</span> : null}
                {/* Spoken by the art link's label; with the public pages off, by the mark itself. */}
                {card.notLegal ? <NotLegalMark ground="--surface" speak={!links} tapOnTouch /> : null}
              </>
            ) : null
          }
          name={printedNameOf(card)}
          nameHidden={links}
        />
      </div>
    </li>
  );
}

function Group({ label, cards, view, links, basics = [] }: { label: string; cards: PublicDeckCard[]; view: View; links: boolean; basics?: PublicDeckCard[] }) {
  // The basics count with Lands here, as on the friend page (L7: the list is the deck, nothing is "not counted").
  const count = [...cards, ...basics].reduce((n, x) => n + x.quantity, 0);
  return (
    <section className="mb-[16px] md:mb-[20px]">
      <DecklistGroupHeader label={label} count={count} diamond />
      {view === "card" ? (
        <ul className="m-0 grid list-none grid-cols-2 gap-[12px] p-0 md:grid-cols-[repeat(auto-fill,minmax(178px,1fr))] md:gap-[20px]">
          {cards.map((x) => <Tile key={x.oracleId} card={x} links={links} />)}
          {basics.map((x) => <Tile key={x.oracleId} card={x} links={links} basic />)}
        </ul>
      ) : (
        <>
          {/* The deck row grid: a phone column, two columns on desktop (`DecklistGroup`'s). */}
          <ul className="m-0 flex list-none flex-col gap-[3px] p-0 md:grid md:gap-x-[20px] md:gap-y-[4px]" style={{ gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr)" }}>
            {cards.map((x) => <Row key={x.oracleId} card={x} links={links} />)}
          </ul>
          {basics.length > 0 ? <BasicsLine basics={basics} /> : null}
        </>
      )}
    </section>
  );
}

/** The basics on one line under Lands, in the friend page's dashed box, with no "not counted" tag (L7). */
function BasicsLine({ basics }: { basics: PublicDeckCard[] }) {
  return (
    <p className="m-0 mt-[4px] flex flex-wrap items-baseline gap-x-[8px] rounded-[7px] border border-dashed border-[color:var(--border-dashed)] p-[8px_9px]">
      <span className="text-[13px] text-[color:var(--fg-muted)]">{basics.map((b) => `${printedNameOf(b)} ${addPanelCopy.row.quantity(b.quantity)}`).join(" · ")}</span>
    </p>
  );
}

export function PublicDeckList({ commanders, cards, links }: { commanders: PublicDeckCard[]; cards: PublicDeckCard[]; links: boolean }) {
  const [stored, store] = useStoredView(VIEW_KEY, isView);
  const view: View = stored ?? "list";
  const basics = cards.filter((x) => isBasicType(x.typeLine));
  const listed = cards.filter((x) => !isBasicType(x.typeLine));
  const groups = groupByCardType(listed);
  return (
    <div data-testid="public-deck-list" className="flex min-w-0 flex-col">
      <div className="flex items-center justify-between gap-[12px] pb-[6px]">
        <p className="m-0 min-w-0 font-mono text-[10.5px] text-[color:var(--fg-faint)] md:hidden">{c.listNotePhone}</p>
        <p className="m-0 hidden min-w-0 font-mono text-[10.5px] text-[color:var(--fg-faint)] md:block">{c.listNote}</p>
        <ViewToggle options={VIEWS} value={view} onChange={store} />
      </div>
      <HoverPreviewProvider className="flex flex-col pt-[8px]">
        <Group label={commanders.length === 1 ? preconsCopy.group.commander : preconsCopy.group.commanders} cards={commanders} view={view} links={links} />
        {groups.map(([label, group]) => (
          <Group key={label} label={label} cards={group} view={view} links={links} basics={label === LANDS ? basics : []} />
        ))}
        {/* A deck whose only lands are basics still lists them under Lands. */}
        {basics.length > 0 && !groups.some(([label]) => label === LANDS) ? <Group label={LANDS} cards={[]} view={view} links={links} basics={basics} /> : null}
      </HoverPreviewProvider>
    </div>
  );
}

/**
 * A linked catalog card for the commander page's lists (alignment S5): name, art, its page's address, and what ends its
 * row. The address comes precomputed: this is a client module and the page that draws it is a server one, so no function
 * crosses between them.
 */
export type PublicLinkCard = { oracleId: string; name: string; href: string; imageUri: string | null; end?: string | null };

function LinkRow({ card }: { card: PublicLinkCard }) {
  const preview = usePreviewRow(card.imageUri);
  return (
    <li {...preview} className="flex">
      {/* The whole row is the link, so the keyboard ring goes round the row (focus rule: the drawn shape, radius 7). */}
      <a href={card.href} className={`${ROW_SHELL} min-h-[34px] w-full min-w-0 bg-[color:var(--surface-rail)] px-[9px] py-[7px] text-[color:var(--fg)] no-underline hover:bg-[color:var(--elevated-hover)] ${RING}`}>
        <span className="min-w-0 flex-auto overflow-hidden text-ellipsis whitespace-nowrap text-[13.5px]">{card.name}</span>
        {card.end ? <span className="flex-none font-mono text-[11.5px] tabular-nums text-[color:var(--fg-muted)]">{card.end}</span> : null}
      </a>
    </li>
  );
}

/** S5: the deck list's rows (two columns from `md`, the art on hover), each opening the card's public page. */
export function PublicLinkRows({ cards, testId }: { cards: PublicLinkCard[]; testId?: string }) {
  return (
    <HoverPreviewProvider className="flex flex-col">
      <ul data-testid={testId} className="m-0 flex list-none flex-col gap-[3px] p-0 md:grid md:gap-x-[20px] md:gap-y-[4px]" style={{ gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr)" }}>
        {cards.map((x) => <LinkRow key={x.oracleId} card={x} />)}
      </ul>
    </HoverPreviewProvider>
  );
}

/** S5: the deck list's Cards-view tiles, each opening that commander's public page. The tile itself is the link. */
export function PublicLinkTiles({ cards, testId }: { cards: PublicLinkCard[]; testId?: string }) {
  return (
    <ul data-testid={testId} className="m-0 grid list-none grid-cols-2 gap-[12px] p-0 md:grid-cols-[repeat(auto-fill,minmax(178px,1fr))] md:gap-[20px]">
      {cards.map((card) => (
        <li key={card.oracleId} className={`flex flex-col ${TILE_FIELD}`}>
          <a href={card.href} aria-label={card.name} className={`${TILE_SHELL_SCALED} relative bg-[color:var(--surface)] no-underline [border:1px_solid_var(--border)] transition-colors md:hover:[border:1px_solid_var(--border-strong)] ${RING}`}>
            <span className={`relative block w-full overflow-hidden ${TILE_ART_CLIP_SCALED}`} style={{ aspectRatio: TILE_ART_RATIO, background: "var(--surface-sunken)" }}>
              {card.imageUri ? <FadingImg src={card.imageUri} alt="" decoding="async" loading="lazy" className="absolute inset-0 h-full w-full object-cover object-center" /> : null}
              <span aria-hidden className="pointer-events-none absolute inset-0 rounded-[inherit] shadow-[inset_0_0_0_1px_rgba(0,0,0,0.25)]" />
            </span>
            <CardTileCaption meta={null} name={card.name} nameHidden />
          </a>
        </li>
      ))}
    </ul>
  );
}
