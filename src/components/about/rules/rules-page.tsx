"use client";

// The Rules page's "Brackets and bans" tab (rules history R2; it was /about/rules). What The 99 checks a deck against today, then every Wizards
// post that moved it, newest first, each with what Wizards changed beside what the app now does. Drawn in the deck tabs'
// one box (`DeckBox`) under About's head, so it reads as part of About and as the same kind of box the brackets live in.

import { DeckBox, DeckBoxBand, DeckBoxFoot } from "../../decks/deck-box";
import { LinkOutLabel } from "../../ui/link-out-icon";
import Link from "next/link";
import { PendingReporter } from "../../shell/pending-reporter";
import { formatDeckDate } from "../../../lib/decks/format";
import { BracketMark } from "../../decks/bracket-mark";
import { FindingMark } from "../../decks/finding-mark";
import { CardDetailTrigger, toSibling } from "../../cards/card-detail-context";
import { HoverPreviewProvider } from "../../decks/hover-preview";
import type { RulesCards } from "../../../lib/rules-history/cards";
import { RULES_CHANGES_LOG, RULES_IN_USE, rulesKindLabels, SCALE_NOW, rulesPageCopy as copy, type RulesChange } from "../../../lib/copy/rules-history";

type B = 1 | 2 | 3 | 4 | 5;
/** A deck whose reading moved under the newest brackets change: its art, name, and the range before and after. */
export type RulesDeckMove = { id: string; name: string; art: string | null; from: B[]; to: B[] };

/** A change's anchor: its date, and its kind when two posts share a day (`/rules?tab=changes#2026-12-14-banned-list`). */
export const anchorOf = (c: RulesChange): string =>
  c.kind === "Brackets" ? c.date : `${c.date}-${c.kind.toLowerCase().replace(/\s+/g, "-")}`;
/** A change's kind as its band is titled. */
const KIND_LABEL: Record<RulesChange["kind"], string> = { Brackets: rulesKindLabels.brackets, "Banned list": rulesKindLabels.bannedList, "Game Changers": rulesKindLabels.gameChangers };
const day = (ymd: string) => formatDeckDate(new Date(`${ymd}T12:00:00Z`), "UTC");
const LABEL = "m-0 font-mono text-[10px] font-medium uppercase tracking-[0.16em] text-[color:var(--fg-faint)]";
const OUT = "text-[13px] font-semibold text-[color:var(--accent-text)] no-underline hover:underline";

function Bullets({ items }: { items: readonly string[] }) {
  return (
    <ul className="m-0 flex list-none flex-col gap-[6px] p-0">
      {items.map((t) => (
        <li key={t} className="relative pl-[14px] text-[14px] leading-[1.5] text-[color:var(--fg-body)] [text-wrap:pretty]">
          <span aria-hidden className="absolute left-0 top-[8px] h-[5px] w-[5px] rotate-45 bg-[color:var(--accent)] opacity-70" />
          {t}
        </li>
      ))}
    </ul>
  );
}

function Range({ r, px = 22 }: { r: B[]; px?: number }) {
  return (
    <span className="inline-flex items-center gap-[4px]">
      {r.map((b, i) => (
        <span key={b} className="inline-flex items-center gap-[4px]">
          {i > 0 && <span aria-hidden className="text-[11px] text-[color:var(--fg-faint)]">/</span>}
          <BracketMark bracket={b} px={px} />
        </span>
      ))}
    </span>
  );
}

const ARROW = <span aria-hidden className="font-mono text-[12px] text-[color:var(--fg-faint)]">→</span>;
const OLD = "text-[13px] text-[color:var(--fg-muted)] line-through decoration-[color:var(--fg-faint)]";
const NEW = "text-[13px] font-semibold text-[color:var(--fg)]";

const PILL = "inline-flex items-center gap-[6px] rounded-full border border-solid px-[10px] py-[4px] text-[12.5px] ";
/** The pill as a press: the same pill, with a finger's reach to halfway across the 6px gap around it. */
const PILL_PRESS = "relative text-left [font-family:inherit] [letter-spacing:inherit] [line-height:inherit] transition-colors hover:border-[color:var(--accent)] after:absolute after:-inset-[4px] after:content-[''] ";

/** One list of cards that moved. Each opens its card details, paging this list; a name the catalog lacks stays text. */
function MovedCards({ g, cards }: { g: NonNullable<NonNullable<RulesChange["moved"]>["cards"]>[number]; cards: RulesCards }) {
  const siblings = g.names.flatMap((n) => (cards[n] ? [toSibling(cards[n])] : []));
  const look = g.list === "left" || g.list === "stayBanned"
    ? "border-[color:var(--border)] text-[color:var(--fg-muted)]"
    : "border-[color:var(--border-strong)] bg-[color:var(--surface-raised,var(--surface))] text-[color:var(--fg)]";
  return (
    <ul className="m-0 flex list-none flex-wrap gap-[6px] p-0">
      {g.names.map((n) => {
        const card = cards[n];
        const inner = <>{(g.list === "joined" || g.list === "left") && <FindingMark id="gameChangers" />}{n}</>;
        return card ? (
          <li key={n} className="flex">
            <CardDetailTrigger oracleId={card.oracleId} name={n} siblings={siblings} imageUri={card.imageUri} preview className={PILL + PILL_PRESS + look} style={{ padding: "4px 10px" }}>
              {inner}
            </CardDetailTrigger>
          </li>
        ) : (
          <li key={n} className={PILL + look}>{inner}</li>
        );
      })}
    </ul>
  );
}

function Moved({ m, cards }: { m: NonNullable<RulesChange["moved"]>; cards: RulesCards }) {
  return (
    <div className="flex flex-col gap-[14px] px-[14px] pt-[14px] md:px-[16px]">
      {m.renames && (
        <div className="flex flex-col gap-[8px]">
          <h4 className={LABEL}>{copy.renames}</h4>
          <ul className="m-0 grid list-none grid-cols-1 gap-[6px] p-0 sm:grid-cols-2">
            {m.renames.map((r) => (
              <li key={r.bracket} className="flex items-center gap-[8px] rounded-[9px] border border-solid border-[color:var(--border)] bg-[color:var(--bg)] px-[10px] py-[8px]">
                <BracketMark bracket={r.bracket} px={26} />
                <span className={OLD}>{r.from}</span>
                {ARROW}
                <span className={NEW}>{r.to}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {m.limits && (
        <div className="flex flex-col gap-[8px]">
          <h4 className={LABEL}>{copy.limits}</h4>
          <ul className="m-0 grid list-none grid-cols-1 gap-x-[20px] p-0 md:grid-cols-2">
            {m.limits.map((l) => (
              <li key={l.bracket + l.what} className="flex items-center gap-[10px] py-[7px] [border-bottom:1px_solid_var(--border)]">
                <BracketMark bracket={l.bracket} px={22} />
                <span className="flex-1 text-[13px] text-[color:var(--fg-body)]">{l.what}</span>
                <span className="font-mono text-[12px] text-[color:var(--fg-muted)] line-through decoration-[color:var(--fg-faint)]">{l.from}</span>
                {ARROW}
                <span className="min-w-[36px] font-mono text-[12.5px] font-semibold text-[color:var(--fg)]">{l.to}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {m.cards?.map((g) => (
        <div key={g.list} className="flex flex-col gap-[8px]">
          <h4 className={LABEL}>{copy.lists[g.list]} · {g.names.length}</h4>
          <MovedCards g={g} cards={cards} />
        </div>
      ))}
    </div>
  );
}

function YourDecks({ moves }: { moves: readonly RulesDeckMove[] }) {
  return (
    <div className="mx-[14px] mt-[14px] flex flex-col gap-[8px] rounded-[10px] border border-solid border-[color:var(--accent-border,var(--border-strong))] px-[12px] py-[12px] md:mx-[16px]"
      style={{ background: "color-mix(in srgb, var(--accent) 7%, transparent)" }}>
      <h4 className={LABEL + " !text-[color:var(--accent-text)]"}>{moves.length ? copy.yourDecks(moves.length) : copy.yourDecksNone}</h4>
      <ul className="m-0 flex list-none flex-col p-0">
        {moves.map((d) => (
          <li key={d.id} className="flex items-center gap-[10px] py-[7px] [border-top:1px_solid_var(--border)] first:[border-top:0]">
            {d.art ? <img src={d.art} alt="" className="h-[30px] w-[42px] flex-none rounded-[5px] object-cover" /> : null}
            <Link href={`/decks/${d.id}`} className="min-w-0 flex-1 truncate text-[13.5px] font-semibold text-[color:var(--fg)] no-underline hover:underline">
              {d.name}
              <PendingReporter href={`/decks/${d.id}`} />
            </Link>
            <Range r={d.from} px={20} />
            {ARROW}
            <Range r={d.to} px={20} />
          </li>
        ))}
      </ul>
      <span className="text-[12px] text-[color:var(--fg-muted)] [text-wrap:balance]">{copy.allDecks}</span>
    </div>
  );
}

function Checks({ items }: { items: readonly string[] }) {
  return (
    <ul className="m-0 flex list-none flex-col gap-[6px] p-0">
      {items.map((t) => (
        <li key={t} className="relative pl-[20px] text-[14px] leading-[1.5] text-[color:var(--fg-body)] [text-wrap:pretty]">
          <span aria-hidden className="absolute left-0 top-[1px] font-mono text-[12px] font-semibold text-[color:var(--accent-text)]">✓</span>
          {t}
        </li>
      ))}
    </ul>
  );
}

function Change({ c, moves, cards }: { c: RulesChange; moves?: readonly RulesDeckMove[]; cards: RulesCards }) {
  const split = c.app.length > 0 && c.wizards.length > 0;
  return (
    <DeckBox id={anchorOf(c)} data-rules-change={c.date}>
      <DeckBoxBand
        as="h3"
        title={KIND_LABEL[c.kind]}
        aside={<span className="flex-none font-mono text-[11px] tracking-[.06em] text-[color:var(--fg-muted)] md:hidden">{day(c.date)}</span>}
      />
      {moves && <YourDecks moves={moves} />}
      {c.moved && <Moved m={c.moved} cards={cards} />}
      <div className={`grid gap-[16px] px-[14px] py-[14px] md:px-[16px] ${split ? "md:grid-cols-2 md:gap-[28px]" : ""}`}>
        {c.wizards.length > 0 && (
          <div className="flex flex-col gap-[8px]">
            <h4 className={LABEL}>{copy.wizards}</h4>
            <Bullets items={c.wizards} />
          </div>
        )}
        {c.app.length > 0 && (
          <div className={`flex flex-col gap-[8px] ${split ? "md:border-l md:border-solid md:border-[color:var(--border)] md:pl-[28px]" : ""}`}>
            <h4 className={LABEL}>{copy.app}</h4>
            <Checks items={c.app} />
          </div>
        )}
      </div>
      <DeckBoxFoot className="!flex-row flex-wrap items-center justify-between">
        {c.posts.map((p) => (
          <a key={p.url} href={p.url} target="_blank" rel="noreferrer" className={OUT} aria-label={`${copy.readPost}: ${p.title}`}>
            <LinkOutLabel>{copy.readPost}</LinkOutLabel>
          </a>
        ))}
        <span className="font-mono text-[11px] text-[color:var(--fg-faint)]">{c.since ? copy.since(day(c.since)) : copy.before}</span>
      </DeckBoxFoot>
    </DeckBox>
  );
}

/** One step on the timeline: the date node on the spine, the change box beside it. */
function Step({ c, moves, cards, last }: { c: RulesChange; moves?: readonly RulesDeckMove[]; cards: RulesCards; last: boolean }) {
  return (
    <li className="relative grid grid-cols-1 md:grid-cols-[112px_1fr] md:gap-x-[20px]">
      <div className="relative hidden flex-col items-end md:flex">
        {!last && <span aria-hidden className="absolute bottom-[-50px] right-[6px] top-[62px] w-px bg-[color:var(--border-strong)]" />}
        <span className="block whitespace-nowrap pt-[48px] pr-[22px] text-right font-mono text-[11px] leading-[1.3] tracking-[.04em] text-[color:var(--fg-muted)] md:block">{day(c.date)}</span>
        <span aria-hidden className={`absolute top-[50px] right-[1px] h-[11px] w-[11px] rotate-45 border border-solid border-[color:var(--accent)] ${c.since ? "bg-[color:var(--accent)]" : "bg-[color:var(--bg)]"}`} />
      </div>
      <div className="min-w-0 pb-[14px]"><Change c={c} moves={moves} cards={cards} /></div>
    </li>
  );
}

function Scale() {
  return (
    <DeckBox data-rules-scale>
      <DeckBoxBand title={copy.scale} aside={<a href={RULES_IN_USE[0].url ?? "#"} target="_blank" rel="noreferrer" className="font-mono text-[11px] text-[color:var(--accent-text)] no-underline hover:underline"><LinkOutLabel>{copy.scaleDate}</LinkOutLabel></a>} />
      <ol className="m-0 grid list-none grid-cols-1 gap-[8px] p-[14px] sm:grid-cols-5 md:p-[16px]">
        {SCALE_NOW.map((s) => (
          <li key={s.bracket} className="flex items-center gap-[12px] rounded-[10px] border border-solid border-[color:var(--border)] bg-[color:var(--bg)] px-[12px] py-[10px] sm:flex-col sm:items-start sm:py-[12px] sm:gap-[8px]">
            <BracketMark bracket={s.bracket} px={36} />
            <span className="flex min-w-0 flex-col gap-[4px]">
              <b className="text-[14px] font-semibold text-[color:var(--fg)]">{s.name}</b>
              <span className="text-[12px] leading-[1.4] text-[color:var(--fg-body)] [text-wrap:balance] sm:hidden">{s.lines.join("\u00a0· ")}</span>
              {s.lines.map((l) => <span key={l} className="hidden text-[12px] leading-[1.35] text-[color:var(--fg-body)] sm:block">{l}</span>)}
            </span>
          </li>
        ))}
      </ol>
      <DeckBoxFoot className="!flex-row flex-wrap gap-x-[18px] gap-y-[6px]">
        <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-[color:var(--fg-faint)]">{copy.sources}</span>
        {RULES_IN_USE.map((r) => (
          <span key={r.what} className="text-[12px] text-[color:var(--fg-muted)] [text-wrap:balance]">
            <b className="font-semibold text-[color:var(--fg-body)]">{r.what}</b> · {r.url ? <a href={r.url} target="_blank" rel="noreferrer" className="text-[color:var(--accent-text)] no-underline hover:underline">{r.source}</a> : r.source} · {r.when}
          </span>
        ))}
      </DeckBoxFoot>
    </DeckBox>
  );
}

const NO_CARDS: RulesCards = {};

/** Every bracket and ban change (was the whole of `/about/rules`), now a tab of the Rules page. `cards` makes each card
 *  named here open its details, and needs a `CardDetailProvider` around it; without it the names are text. */
export function RulesChanges({ moves, cards = NO_CARDS }: { moves?: readonly RulesDeckMove[]; cards?: RulesCards } = {}) {
  const followed = RULES_CHANGES_LOG.filter((c) => c.since !== null);
  const before = RULES_CHANGES_LOG.filter((c) => c.since === null);
  return (
    <HoverPreviewProvider className="flex flex-col gap-[14px]">
      <p className="m-0 text-[14.5px] leading-[1.5] text-[color:var(--fg-body)] [text-wrap:balance]">{copy.line}</p>
      <Scale />
      <h2 className={`${LABEL} mt-[10px]`}>{copy.changes}</h2>
      <ol className="m-0 list-none p-0">
        {followed.map((c, i) => <Step key={c.date + c.kind} c={c} cards={cards} moves={i === 0 ? moves : undefined} last={false} />)}
      </ol>
      <h2 className={`${LABEL} mt-[2px] md:pl-[132px]`}>{copy.before}</h2>
      <ol className="m-0 list-none p-0">
        {before.map((c, i) => <Step key={c.date + c.kind} c={c} cards={cards} last={i === before.length - 1} />)}
      </ol>
    </HoverPreviewProvider>
  );
}

/** About index's row for this page, in the creator note row's shape: the diamond mark, the title over its line, the press. */
export function RulesRow() {
  return (
    <div
      data-about-rules
      className="mx-[16px] mt-[10px] flex items-center gap-[12px] rounded-[12px] border border-solid border-[color:var(--border)] bg-[color:var(--surface)] py-[12px] pl-[14px] pr-[6px] md:mx-0 md:max-w-[560px]"
    >
      <span
        aria-hidden="true"
        className="box-border flex h-[40px] w-[40px] flex-none items-center justify-center rounded-[10px]"
        style={{ background: "color-mix(in srgb, var(--accent) 12%, transparent)", border: "1px solid color-mix(in srgb, var(--accent) 40%, transparent)" }}
      >
        <span className="h-[10px] w-[10px] rotate-45 bg-[color:var(--accent)]" />
      </span>
      <span className="flex-1 text-[13.5px] leading-[1.45] text-[color:var(--fg-body)] [text-wrap:pretty]">
        <b className="block font-semibold text-[color:var(--fg)]">{copy.row.title}</b>
        {copy.row.line}
      </span>
      <Link href="/rules" className="flex min-h-[44px] items-center whitespace-nowrap px-[10px] text-[13.5px] font-semibold text-[color:var(--accent-text)] no-underline hover:underline">
        {copy.row.press}
        <PendingReporter href="/rules" />
      </Link>
    </div>
  );
}
