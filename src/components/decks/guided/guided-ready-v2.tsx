"use client";

// Guided build v2's Ready parts (handoff addendum-ready-trust, R1b): the Themes fact (R4), What we weighed (R2) and What's in the 99
// (R3), and Key cards with its role sheets (addendum-ready-cards). A draft run that stored its themes draws the Themes fact; What we weighed needs its facts, What's in the 99 its roles. A v1 run
// never reaches them.
import { useId, useState, type ReactNode } from "react";
import { BRACKET_NAMES } from "../../../lib/copy/deck-analysis";
import { guidedBuildCopy } from "../../../lib/copy/guided-build";
import { avgText, keyCards, roleTiles, TOLD_ROLES, WIN_CARD_COUNT, type GuidedFacts, type ReadyCard, type ReadyRole, type ReadyTheme } from "../../../lib/guided/ready-v2";
import type { StrategyKey } from "../../../lib/strategy/score";
import { BracketMark } from "../bracket-mark";
import { CardDetailTrigger, type Sibling } from "../../cards/card-detail-context";
import { BuyTag } from "../buy-tag";
import { HoverPreviewProvider } from "../hover-preview";
import { SheetFrame } from "../pass-sheet";
import type { FindingArt } from "../receipt-modal";
import { ReadNotes } from "./read-notes";
import { StrategyIcon } from "../strategy-icon";
import { CardImage } from "../synopsis-stages";
import { TILE_ART_RATIO } from "../../ui/card-tile-caption";
import { HydratedImg } from "../../ui/hydrated-art";

const copy = guidedBuildCopy.run.result;
const landsLine = (avg: number, reveals: number) => {
  const w = copy.weighed;
  const tail = reveals === 0 ? "" : ` ${reveals === 1 ? w.revealsOne : w.reveals(reveals)}`;
  return w.landsLine(avgText(avg)) + tail;
};
const landsTileLine = (basics: number, others: number) => {
  const r = copy.roles;
  return r.lands(basics === 1 ? r.basicOne : r.basics(basics), others === 1 ? r.otherOne : r.others(others));
};
const KICK = "font-mono text-[10px] uppercase tracking-[0.14em] text-[color:var(--fg-faint)]";
const CHECK = "mt-[1px] flex h-[18px] w-[18px] flex-none items-center justify-center rounded-full bg-[color:color-mix(in_oklab,var(--accent)_22%,var(--surface))] font-mono text-[10px] text-[color:var(--accent-text)]";

/** R4: the lead theme's icon, the lead in semibold, the rest after it in body ink, on one truncating line. Spans two fact cells. */
export function ThemesFact({ themes, fallbackKey }: { themes: readonly ReadyTheme[]; /** The run's strategy pick: its icon leads when the lead theme has no key (READINESS 2). */ fallbackKey: string | null }) {
  const [lead, ...rest] = themes;
  if (!lead) return null;
  const icon = lead.key ?? fallbackKey;
  return (
    <div className="col-span-2 flex min-w-0 flex-col gap-[3px] rounded-[7px] px-[12px] py-[8px]">
      <span className="font-mono text-[9px] uppercase tracking-[0.08em] text-[color:var(--fg-faint)]">{copy.themesFact}</span>
      <span className="flex min-w-0 items-baseline gap-[6px] text-[14px] font-semibold text-[color:var(--fg)]">
        {icon && <span className="self-center text-[color:var(--accent-text)]"><StrategyIcon strategy={icon as StrategyKey} size={14} /></span>}
        <span className="min-w-0 truncate">{lead.label}{rest.length > 0 && <span className="font-normal text-[color:var(--fg-body)]">{` · ${rest.map((t) => t.label).join(" · ")}`}</span>}</span>
      </span>
    </div>
  );
}

/** R2: up to seven rows, each a fact code checked on the draft. The bracket row leads with the bracket's mark, the rest with a check. */
export function Weighed({ facts, commanderName, bracket, money, winsShown = false }: {
  facts: GuidedFacts;
  /** Win conditions has its own section on the page, so the row that names them is left out. */
  winsShown?: boolean;
  /** Null when the run did not store it: the read row then has no honest head and is left out. */
  commanderName: string | null;
  bracket: 2 | 3 | 4;
  /** The money row's head, as the pool mode words it. */
  money: string;
}) {
  const w = copy.weighed;
  const rows: { head: string; line: ReactNode; mark?: ReactNode }[] = [
    ...(facts.notes.length > 0 && commanderName ? [{ head: w.read(commanderName), line: <ReadNotes notes={facts.notes} short={facts.notesShort} /> }] : []),
    { head: w.lands(facts.lands.count), line: landsLine(facts.lands.avg, facts.lands.reveals) },
    { head: w.bracket(BRACKET_NAMES[bracket]), line: w.bracketLine(facts.gameChangers, facts.gcMax, bracket, facts.combos), mark: <BracketMark bracket={bracket} px={22} /> },
    { head: money, line: w.moneyLine(facts.spares) },
    ...(facts.winCons.length > 0 && !winsShown ? [{ head: w.winCons, line: w.winConsLine(facts.winCons) }] : []),
    ...(facts.wordsHeld.length > 0 ? [{ head: w.words, line: w.wordsLine(facts.wordsHeld) }] : []),
    ...(facts.criticSwaps > 0 ? [{ head: facts.criticSwaps === 1 ? w.criticOne : w.critic(facts.criticSwaps), line: w.criticLine }] : []),
  ];
  return (
    <section data-testid="guided-weighed" className="flex flex-col gap-[12px] rounded-[12px] border border-solid border-[color:var(--border)] bg-[color:var(--surface-sunken)] p-[14px] md:p-[16px]">
      <h3 className={`m-0 font-normal ${KICK}`}>{w.label}</h3>
      <ul className="m-0 grid list-none grid-cols-1 gap-[12px] p-0 md:grid-cols-2 md:gap-x-[20px]">
        {rows.map((r) => (
          <li key={r.head} className="flex items-start gap-[10px]">
            {r.mark ? <span aria-hidden className="-ml-[2px] -mt-[1px] flex w-[22px] flex-none justify-center">{r.mark}</span> : <span aria-hidden className={CHECK}>✓</span>}
            <span className="flex min-w-0 flex-col gap-[2px]">
              <span className="text-[13.5px] font-semibold leading-[1.35] text-[color:var(--fg)]">{r.head}</span>
              <span className="text-[12px] leading-[1.45] text-[color:var(--fg-muted)]">{r.line}</span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

const roleName = (role: string) => (copy.roles.names as Record<string, string>)[role] ?? role;

/**
 * A card's marks: that the player kept it, and the shipped buy tag with its price. The run's read carries no table-wide newest date:
 * a price that is no longer live arrives with `soldOut` set (`livePrices`), so the tag compares `asOf` with itself.
 */
function Marks({ card, id }: { card: ReadyCard; id: string }) {
  if (!card.buy && !card.kept) return null;
  return (
    <span id={id} className="flex flex-none items-center gap-[8px]">
      {card.kept && <span className="font-mono text-[9.5px] uppercase tracking-[0.08em] text-[color:var(--accent-text)]">{copy.roles.kept}</span>}
      {card.buy && <BuyTag variant="row" price={card.price} newestAsOf={card.price?.asOf ?? null} />}
    </span>
  );
}

/** A card with its sentence: its image, name and marks, and its role on Key cards. No image, or one that fails to load, leaves the text the whole row. */
function CardRow({ role, card, siblings, win = false }: { /** A win condition in its own section: the accent edge sets it apart. */ win?: boolean; /** Drawn on Key cards; a role's own sheet names it in its head. */ role?: string; card: ReadyCard; siblings: readonly Sibling[] }) {
  const [broken, setBroken] = useState(false);
  const id = useId();
  const image = card.imageUri !== null && !broken;
  const art: FindingArt = new Map([[card.oracleId, { name: card.name, imageUri: card.imageUri }]]);
  const describedBy = [card.reason && `${id}-why`, (card.buy || card.kept) && `${id}-marks`].filter(Boolean).join(" ") || undefined;
  return (
    <li className={`grid items-start gap-[12px] rounded-[10px] border border-solid ${win ? "border-[color:color-mix(in_oklab,var(--accent)_45%,var(--border))]" : "border-[color:var(--border)]"} bg-[color:var(--surface-sunken)] p-[10px] ${image ? "grid-cols-[auto_minmax(0,1fr)]" : ""}`}>
      {image && <CardImage oracleId={card.oracleId} name={card.name} art={art} siblings={siblings} onFail={() => setBroken(true)} className="h-[123px] w-[88px] md:h-[140px] md:w-[100px]" />}
      <span className="flex min-w-0 flex-col gap-[3px]">
        {role !== undefined && <span className="flex items-center justify-between gap-[8px]"><span className={KICK}>{(copy.roles.one as Record<string, string>)[role] ?? roleName(role)}</span><Marks card={card} id={`${id}-marks`} /></span>}
        <CardDetailTrigger oracleId={card.oracleId} name={card.name} imageUri={card.imageUri ?? undefined} siblings={siblings} preview describedBy={describedBy} className="max-w-full self-start truncate text-left text-[13.5px] font-semibold text-[color:var(--fg)]">{card.name}</CardDetailTrigger>
        {card.reason && <span id={`${id}-why`} className="text-[12px] leading-[1.45] text-[color:var(--fg-muted)]">{card.reason}</span>}
        {role === undefined && (card.buy || card.kept) && <span className="mt-[3px] flex"><Marks card={card} id={`${id}-marks`} /></span>}
      </span>
    </li>
  );
}

/** Win conditions, on their own above the other groups: a sentence on how each wins, the ones past the count named under them. */
export function WinConditions({ cards }: { cards: readonly ReadyCard[] }) {
  if (cards.length === 0) return null;
  const drawn = cards.slice(0, WIN_CARD_COUNT);
  const rest = cards.slice(WIN_CARD_COUNT);
  const siblings = drawn.map((c) => ({ oracleId: c.oracleId, name: c.name, imageUri: c.imageUri }));
  return (
    <section data-testid="guided-win-conditions" className="flex flex-col gap-[10px]">
      <div className="flex flex-col gap-[2px]">
        <h3 className="m-0 flex items-center gap-[10px] font-sans text-[15px] font-semibold text-[color:var(--fg)]"><i aria-hidden className="block h-[9px] w-[9px] flex-none rotate-45 bg-[color:var(--accent)]" />{copy.roles.names.wincon}</h3>
        <span className="text-[12px] leading-[1.45] text-[color:var(--fg-muted)]">{copy.roles.winHint}</span>
      </div>
      <HoverPreviewProvider waitForMove>
        <ul className="m-0 grid list-none grid-cols-1 gap-[8px] p-0 md:grid-cols-2">
          {drawn.map((c) => <CardRow key={c.oracleId} card={c} siblings={siblings} win />)}
        </ul>
      </HoverPreviewProvider>
      {rest.length > 0 && <p className="m-0 text-[12px] leading-[1.45] text-[color:var(--fg-muted)]">{copy.roles.winRest(rest.map((c) => c.name))}</p>}
    </section>
  );
}

/** Key cards (addendum-ready-cards K1): the cards this build added that carry the plan. Nothing to show draws nothing. */
export function KeyCards({ roles, shown }: { roles: readonly ReadyRole[]; /** The game plan's cards and the win conditions, drawn above. */ shown: ReadonlySet<string> }) {
  const picks = keyCards(roles, shown);
  if (picks.length === 0) return null;
  const siblings = picks.map(({ card }) => ({ oracleId: card.oracleId, name: card.name, imageUri: card.imageUri }));
  return (
    <section data-testid="guided-key-cards" className="flex flex-col gap-[10px]">
      <div className="flex flex-col gap-[2px]">
        <h3 className="m-0 font-sans text-[15px] font-semibold text-[color:var(--fg)]">{copy.roles.key}</h3>
        <span className="text-[12px] leading-[1.45] text-[color:var(--fg-muted)]">{copy.roles.keyHint}</span>
      </div>
      <HoverPreviewProvider waitForMove>
        <ul className="m-0 grid list-none grid-cols-1 gap-[8px] p-0 md:grid-cols-2">
          {picks.map(({ role, card }) => <CardRow key={card.oracleId} role={role} card={card} siblings={siblings} />)}
        </ul>
      </HoverPreviewProvider>
    </section>
  );
}

/** A sheet tile: the card's image over its name and marks. The image is large enough to know the card by, so the tile carries no reason. */
function RoleTile({ card, siblings }: { card: ReadyCard; siblings: readonly Sibling[] }) {
  const copies = card.quantity ?? 1;
  const id = useId();
  return (
    <li className="flex min-w-0 flex-col gap-[6px]">
      <CardDetailTrigger oracleId={card.oracleId} name={card.name} imageUri={card.imageUri ?? undefined} siblings={siblings} describedBy={card.buy || card.kept ? `${id}-marks` : undefined} className="relative block w-full overflow-hidden rounded-[4.5%/3.2%] bg-[color:var(--elevated)]" style={{ aspectRatio: TILE_ART_RATIO }}>
        {card.imageUri
          ? <HydratedImg src={card.imageUri} loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover" />
          : <span className="flex h-full items-center justify-center p-[6px] text-center text-[11px] leading-[1.35] text-[color:var(--fg-muted)]">{card.name}</span>}
      </CardDetailTrigger>
      <span className="flex min-w-0 flex-col items-start gap-[4px]">
        <span aria-hidden className="flex max-w-full items-baseline gap-[5px] text-[12px] leading-[1.35] text-[color:var(--fg)]"><span className="truncate">{card.name}</span>{copies > 1 && <span className="flex-none font-mono text-[11px] text-[color:var(--fg-muted)]">{`×${copies}`}</span>}</span>
        <Marks card={card} id={`${id}-marks`} />
      </span>
    </li>
  );
}

/** One role's cards in the shipped role sheet's frame (`RoleCardsSheet`), so the page under it never changes height. */
function RoleSheet({ role, cards, count, lead, onClose }: { role: string; cards: readonly ReadyCard[]; count: number; lead: string; onClose: () => void }) {
  const name = roleName(role);
  // The roles that carry the plan have a sentence a card; the rest are known by their images.
  const told = TOLD_ROLES.has(role);
  const siblings = cards.map((c) => ({ oracleId: c.oracleId, name: c.name, imageUri: c.imageUri }));
  return (
    <SheetFrame eyebrow={name} title={copy.roles.sheetTitle(count)} lead={lead} closeLabel={copy.roles.sheetClose(name)} onClose={onClose} backLabel={name} fit>
      {cards.length === 0 ? null : told ? (
        <HoverPreviewProvider waitForMove>
          <ul className="m-0 grid list-none grid-cols-1 gap-[8px] px-[14px] py-[14px] md:grid-cols-2 md:px-[16px]">
            {cards.map((c) => <CardRow key={c.oracleId} card={c} siblings={siblings} />)}
          </ul>
        </HoverPreviewProvider>
      ) : (
        <ul className="m-0 grid list-none grid-cols-3 gap-x-[10px] gap-y-[16px] px-[14px] py-[14px] md:grid-cols-4 md:gap-x-[14px] md:px-[16px]">
          {cards.map((c) => <RoleTile key={c.oracleId} card={c} siblings={siblings} />)}
        </ul>
      )}
    </SheetFrame>
  );
}

/** R3: a tile per role with its count. A press opens the role's cards in a sheet over the page, as the Stats role tiles do. */
export function Roles({ roles, lands, basics }: { roles: readonly ReadyRole[]; lands: number; basics: number }) {
  const r = copy.roles;
  const [open, setOpen] = useState<string | null>(null);
  const tiles = roleTiles(roles, lands);
  const total = tiles.reduce((n, t) => n + t.n, 0);
  const tile = tiles.find((t) => t.role === open) ?? null;
  return (
    <section data-testid="guided-roles" className="flex flex-col gap-[10px]">
      <div className="flex flex-col gap-[2px]">
        <h3 className="m-0 font-sans text-[15px] font-semibold text-[color:var(--fg)]">{r.label(total)}</h3>
        <span className="text-[12px] leading-[1.45] text-[color:var(--fg-muted)]">{r.hint}</span>
      </div>
      <ul className="m-0 grid list-none grid-cols-2 gap-[6px] p-0 md:grid-cols-4">
        {tiles.map((t) => (
          <li key={t.role} className="flex">
            <button type="button" aria-haspopup="dialog" onClick={() => setOpen(t.role)}
              className="flex min-h-[44px] flex-1 cursor-pointer items-center justify-between gap-[8px] rounded-[8px] border border-solid border-[color:var(--border-strong)] bg-[color:var(--surface)] px-[12px] py-[8px] text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--accent)] md:min-h-[40px]">
              <span className="text-[13px] text-[color:var(--fg)]">{roleName(t.role)}</span>
              <span className="flex items-center gap-[6px] font-mono text-[12px] text-[color:var(--fg-body)]">{t.n}<span aria-hidden className="text-[12px] text-[color:var(--fg-faint)]">›</span></span>
            </button>
          </li>
        ))}
      </ul>
      {tile && <RoleSheet role={tile.role} cards={roles.find((g) => g.role === tile.role)?.cards ?? []} count={tile.n} lead={tile.role === "lands" ? landsTileLine(basics, Math.max(0, lands - basics)) : (TOLD_ROLES.has(tile.role) ? r.sheetLeadTold : r.sheetLead)} onClose={() => setOpen(null)} />}
    </section>
  );
}
