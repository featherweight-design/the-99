"use client";

// Guided build v2's Ready parts (handoff addendum-ready-trust, R1b): the Themes fact (R4), What we weighed (R2) and What's in the 99
// (R3), and Key cards with its role sheets (addendum-ready-cards). A draft run that stored its themes draws the Themes fact; What we weighed needs its facts, What's in the 99 its roles. A v1 run
// never reaches them.
import { Fragment, useId, useState, type ReactNode } from "react";
import { GAME_CHANGER_LIMIT } from "../../../lib/bracket/rules";
import { BRACKET_NAMES } from "../../../lib/copy/deck-analysis";
import { guidedBuildCopy } from "../../../lib/copy/guided-build";
import { avgText, keyCards, roleTiles, TOLD_ROLES, WIN_CARD_COUNT, type GuidedFacts, type ReadyCard, type ReadyRole, type ReadyTheme } from "../../../lib/guided/ready-v2";
import type { StrategyKey } from "../../../lib/strategy/score";
import { BracketMark } from "../bracket-mark";
import { CardDetailTrigger, CardSet } from "../../cards/card-detail-context";
import { RulesLine } from "../../cards/oracle-text";
import { HoverPreviewProvider } from "../hover-preview";
import { SheetFrame } from "../sheet-frame";
import type { FindingArt } from "../receipt-modal";
import { Marks, RoleTile } from "./guided-role-tile";
import { ReadNotes } from "./read-notes";
import { StrategyIcon } from "../strategy-icon";
import { CardImage } from "../synopsis-stages";
import { CardName } from "../synopsis-text";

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

/** A limit the player set kept the deck short of its bracket: a call-out in the warning ink under the facts, the bracket picked, then the one it plays as and why. */
export function MissedBracket({ picked, plays, why }: { picked: 2 | 3 | 4 | 5; plays: 2 | 3 | 4 | 5; why: string }) {
  const w = copy.weighed;
  return (
    <div data-testid="guided-missed-bracket" className="flex items-start gap-[10px] rounded-[10px] border border-solid border-[color:color-mix(in_oklab,var(--warning)_40%,var(--border))] bg-[color:color-mix(in_oklab,var(--warning)_8%,var(--surface-sunken))] p-[12px_14px]">
      <span aria-hidden className="flex h-[22px] w-[22px] flex-none items-center justify-center rounded-full font-mono text-[12px] font-semibold leading-none text-[color:var(--warning)] [border:1.5px_solid_color-mix(in_oklab,var(--warning)_55%,transparent)]">!</span>
      <span className="flex min-w-0 flex-col gap-[2px]">
        <span className="text-[14px] font-semibold leading-[22px] text-[color:var(--fg)]">{w.missed(w.named(picked, BRACKET_NAMES[picked]))}</span>
        <span className="text-[12.5px] leading-[1.5] [text-wrap:pretty] text-[color:var(--fg-body)]">{w.missedLine(w.named(plays, BRACKET_NAMES[plays]), why)}</span>
      </span>
    </div>
  );
}

/** Up to two combos by their cards, then how many more. */
function combosLine(combos: readonly (readonly string[])[]) {
  const w = copy.weighed;
  const shown = combos.slice(0, 2).map((c) => c.join(" + ")).join("; ");
  return combos.length === 1 ? w.comboOneLine(shown) : combos.length > 2 ? w.combosMoreLine(combos.length, shown, combos.length - 2) : w.combosLine(combos.length, shown);
}

/** How the deck got to its bracket: what put it there leads, then the Game Changer count. On a miss, the bracket it plays as with no route named. */
function bracketRow(facts: GuidedFacts, picked: 2 | 3 | 4 | 5) {
  const w = copy.weighed;
  const r = facts.reach;
  const plays = r && !r.reached ? (r.plays ?? picked) : picked;
  const mark = <BracketMark bracket={plays} px={22} />;
  const xt = r?.extraTurns ?? [];
  const fast = r?.fastMana ?? [];
  const combos = r?.comboCards ?? [];
  // The reach read counts commanders; facts.gameChangers holds the 99 only, so runs stored before it fall back to that.
  const gcs = r?.gameChangers ?? facts.gameChangers;
  const gcRoute = plays === 3 ? gcs.length > 0 : plays >= 4 && gcs.length > 3;
  const gc = w.bracketLine(gcs, plays === picked || plays === 5 ? facts.gcMax : GAME_CHANGER_LIMIT[plays], plays, facts.combos && combos.length === 0);
  const name = w.named(plays, BRACKET_NAMES[plays]);
  if (!r?.reached || plays < 3) return { head: w.bracket(name), line: gc, mark };
  const high = plays >= 4;
  const lands = r.landDenial ?? [];
  const routes = [
    ...(lands.length > 0 ? [{ name: w.routes.landDenial, line: lands.length === 1 ? w.landDenialOneLine(lands[0]!) : w.landDenialLine(lands) }] : []),
    ...(high && combos.length > 0 ? [{ name: combos.length === 1 ? w.routes.comboOne : w.routes.combos, line: combosLine(combos) }] : []),
    ...(high && xt.length > 1 ? [{ name: w.routes.extraTurns, line: w.extraTurnsLine(xt) }] : []),
    ...(high && fast.length > 0 ? [{ name: w.routes.fastMana, line: fast.length === 1 ? w.fastManaOneLine(fast[0]!) : w.fastManaLine(fast) }] : []),
    ...(gcRoute ? [{ name: w.routes.gameChangers, line: gc }] : []),
  ];
  const lines = [...routes.map((x) => x.line), ...(gcRoute || gcs.length === 0 ? [] : [gc])];
  const names = routes.map((x) => x.name);
  const head = names.length === 0 ? w.bracket(name) : names.length === 1 ? w.bracketThroughOne(name, names[0]!) : w.bracketThrough(name, names.slice(0, -1).join(", ") + (names.length > 2 ? "," : ""), names.at(-1)!);
  return { head, line: lines.map((l) => <span key={l} className="block">{l}</span>), mark };
}

/** R2: up to seven rows, each a fact code checked on the draft. The bracket row leads with the bracket's mark, the rest with a check. */
export function Weighed({ facts, commanderName, bracket, money, moneyLine, winsShown = false }: {
  facts: GuidedFacts;
  /** Win conditions has its own section on the page, so the row that names them is left out. */
  winsShown?: boolean;
  /** Null when the run did not store it: the read row then has no honest head and is left out. */
  commanderName: string | null;
  bracket: 2 | 3 | 4 | 5;
  /** The money row's head, as the pool mode words it. */
  money: string;
  /** New deck's example: the spare copies are another player's. */
  moneyLine?: (spares: number) => string;
}) {
  const w = copy.weighed;
  const rows: { head: string; line: ReactNode; mark?: ReactNode }[] = [
    ...(facts.notes.length > 0 && commanderName ? [{ head: w.read(commanderName), line: <ReadNotes notes={facts.notes} short={facts.notesShort} /> }] : []),
    { head: w.lands(facts.lands.count), line: landsLine(facts.lands.avg, facts.lands.reveals) },
    bracketRow(facts, bracket),
    { head: money, line: (moneyLine ?? w.moneyLine)(facts.spares) },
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

/** A list as one set, so a press on an image or a name pages through every card in it. */
const setOf = (cards: readonly ReadyCard[]) => cards.map((c) => ({ oracleId: c.oracleId, name: c.name, imageUri: c.imageUri }));

/** A card with its sentence: its image, name and marks, and its role on Key cards. No image, or one that fails to load, leaves the text the whole row. */
function CardRow({ role, card, win = false }: { /** A win condition in its own section: the accent edge sets it apart. */ win?: boolean; /** Drawn on Key cards; a role's own sheet names it in its head. */ role?: string; card: ReadyCard }) {
  const [broken, setBroken] = useState(false);
  const id = useId();
  const image = card.imageUri !== null && !broken;
  const art: FindingArt = new Map([[card.oracleId, { name: card.name, imageUri: card.imageUri }]]);
  const describedBy = [card.reason && `${id}-why`, (card.buy || card.kept) && `${id}-marks`].filter(Boolean).join(" ") || undefined;
  return (
    <li className={`grid items-start gap-[12px] rounded-[10px] border border-solid ${win ? "border-[color:color-mix(in_oklab,var(--accent)_45%,var(--border))]" : "border-[color:var(--border)]"} bg-[color:var(--surface-sunken)] p-[10px] ${image ? "grid-cols-[auto_minmax(0,1fr)]" : ""}`}>
      {image && <CardImage oracleId={card.oracleId} name={card.name} art={art} onFail={() => setBroken(true)} className="h-[123px] w-[88px] md:h-[140px] md:w-[100px]" />}
      <span className="flex min-w-0 flex-col gap-[3px]">
        {role !== undefined && <span className="flex items-center justify-between gap-[8px]"><span className={KICK}>{(copy.roles.one as Record<string, string>)[role] ?? roleName(role)}</span><Marks card={card} id={`${id}-marks`} /></span>}
        <CardDetailTrigger oracleId={card.oracleId} name={card.name} imageUri={card.imageUri ?? undefined} preview describedBy={describedBy} className="max-w-full self-start truncate text-left text-[13.5px] font-semibold text-[color:var(--fg)]">{card.name}</CardDetailTrigger>
        {card.reason && <span id={`${id}-why`} className="text-[12px] leading-[1.45] text-[color:var(--fg-muted)]"><RulesLine text={card.reason} /></span>}
        {role === undefined && (card.buy || card.kept) && <span className="mt-[3px] flex"><Marks card={card} id={`${id}-marks`} /></span>}
      </span>
    </li>
  );
}

/** Win conditions, on their own above the other groups: a sentence on how each wins, the ones past the count named under them. A press on any of them pages them all. */
export function WinConditions({ cards }: { cards: readonly ReadyCard[] }) {
  if (cards.length === 0) return null;
  const drawn = cards.slice(0, WIN_CARD_COUNT);
  const rest = cards.slice(WIN_CARD_COUNT);
  return (
    <section data-testid="guided-win-conditions" className="flex flex-col gap-[10px]">
      <div className="flex flex-col gap-[2px]">
        <h3 className="m-0 flex items-center gap-[10px] font-sans text-[15px] font-semibold text-[color:var(--fg)]"><i aria-hidden className="block h-[9px] w-[9px] flex-none rotate-45 bg-[color:var(--accent)]" />{copy.roles.names.wincon}</h3>
        <span className="text-[12px] leading-[1.45] text-[color:var(--fg-muted)]">{copy.roles.winHint}</span>
      </div>
      <HoverPreviewProvider waitForMove>
        <CardSet cards={setOf(cards)}>
          <ul className="m-0 grid list-none grid-cols-1 gap-[8px] p-0 md:grid-cols-2">
            {drawn.map((c) => <CardRow key={c.oracleId} card={c} win />)}
          </ul>
          {rest.length > 0 && (
            <p className="m-0 mt-[10px] text-[12px] leading-[1.7] text-[color:var(--fg-muted)]">
              {copy.roles.winAlso}{" "}
              {rest.map((c, i) => <Fragment key={c.oracleId}>{i > 0 && " · "}<CardName oracleId={c.oracleId} name={c.name} imageUri={c.imageUri} /></Fragment>)}
            </p>
          )}
        </CardSet>
      </HoverPreviewProvider>
    </section>
  );
}

/** Key cards (addendum-ready-cards K1): the cards this build added that carry the plan. Nothing to show draws nothing. */
export function KeyCards({ roles, shown }: { roles: readonly ReadyRole[]; /** The game plan's cards and the win conditions, drawn above. */ shown: ReadonlySet<string> }) {
  const picks = keyCards(roles, shown);
  if (picks.length === 0) return null;
  return (
    <section data-testid="guided-key-cards" className="flex flex-col gap-[10px]">
      <div className="flex flex-col gap-[2px]">
        <h3 className="m-0 font-sans text-[15px] font-semibold text-[color:var(--fg)]">{copy.roles.key}</h3>
        <span className="text-[12px] leading-[1.45] text-[color:var(--fg-muted)]">{copy.roles.keyHint}</span>
      </div>
      <HoverPreviewProvider waitForMove>
        <CardSet cards={setOf(picks.map((k) => k.card))}>
          <ul className="m-0 grid list-none grid-cols-1 gap-[8px] p-0 md:grid-cols-2">
            {picks.map(({ role, card }) => <CardRow key={card.oracleId} role={role} card={card} />)}
          </ul>
        </CardSet>
      </HoverPreviewProvider>
    </section>
  );
}

/** One role's cards in the shipped role sheet's frame (`RoleCardsSheet`), so the page under it never changes height. It fits its cards (S3) and keeps that height if an image fails and its row shortens (S4). */
function RoleSheet({ role, cards, count, lead, onClose }: { role: string; cards: readonly ReadyCard[]; count: number; lead: string; onClose: () => void }) {
  const name = roleName(role);
  // The roles that carry the plan have a sentence a card; the rest are known by their images.
  const told = TOLD_ROLES.has(role);
  return (
    <SheetFrame eyebrow={name} title={copy.roles.sheetTitle(count)} lead={lead} closeLabel={copy.roles.sheetClose(name)} onClose={onClose} backLabel={name} fit tallest done={false}>
      {cards.length === 0 ? null : told ? (
        <HoverPreviewProvider waitForMove>
          <CardSet cards={setOf(cards)}>
            <ul className="m-0 grid list-none grid-cols-1 gap-[8px] px-[14px] pt-[14px] pb-[26px] md:grid-cols-2 md:px-[16px] md:pb-[14px]">
              {cards.map((c) => <CardRow key={c.oracleId} card={c} />)}
            </ul>
          </CardSet>
        </HoverPreviewProvider>
      ) : (
        <CardSet cards={setOf(cards)}>
          <ul className="m-0 grid list-none grid-cols-3 gap-x-[10px] gap-y-[16px] px-[14px] pt-[14px] pb-[26px] md:grid-cols-4 md:pb-[14px] md:gap-x-[14px] md:px-[16px]">
            {cards.map((c) => <RoleTile key={c.oracleId} card={c} />)}
          </ul>
        </CardSet>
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
  const wins = roles.some((g) => g.role === "wincon" && g.cards.length > 0);
  return (
    <section data-testid="guided-roles" className="flex flex-col gap-[10px]">
      <div className="flex flex-col gap-[2px]">
        <h3 className="m-0 font-sans text-[15px] font-semibold text-[color:var(--fg)]">{wins ? r.labelOther(total) : r.label(total)}</h3>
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
