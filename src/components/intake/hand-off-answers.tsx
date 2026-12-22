"use client";

// *Built from your answers* (HANDOFF §6): the create page's one new block when a result's press
// brought the player here. One row per answer given, in the order the form asks them; colors and
// the words are never rows. Each row is a mono key, the value, and one line on what the answer does
// to the deck. The card is the results bar's own `CardValue`, so it reads, prices and opens the same.

import Link from "next/link";
import { type ReactNode } from "react";
import { CardDetailProvider, CardDetailTrigger, CardSet } from "../cards/card-detail-provider";
import { HoverPreviewProvider } from "../decks/hover-preview";
import { CopyLines } from "../copy-lines";
import { CardValue } from "./read-as-bar";
import { helpMeChooseCopy, orList } from "../../lib/copy/help-me-choose";
import { formatCents } from "../../lib/decks/price";
import { buysCard } from "../../lib/intake/buys-card";
import type { HandOffAnswers } from "../../lib/intake/hand-off-load";
import type { HandOffReach } from "../../lib/intake/hand-off-reach";
import type { CardChip } from "../../lib/intake/rows";

const copy = helpMeChooseCopy.handOff;
const reachCopy = copy.reach;

/** The Bracket row's reach, as `CreatePreFilled` read it (`handOffBracketReach`). Absent when no
 *  read was made (no bracket of 3 or more, or the switch off): today's ceiling line. */
export type BracketReachState =
  | { status: "pending" }
  | { status: "done"; reach: HandOffReach | null }
  | { status: "failed" };

/** Whether the free build lands under the answer and only buying would reach it. */
export function fallsShort(state: BracketReachState | undefined): boolean {
  return state?.status === "done" && state.reach !== null && state.reach.buy !== null
    && !state.reach.permits.includes(state.reach.target);
}

/** `1-2`, `3`, `4-5`: the results row's own range. */
const lands = (permits: readonly number[]) => helpMeChooseCopy.results.rowBracketValue(permits);

/**
 * What the budget does, which turns on the card the fill pays for first. Null when that card's read
 * failed: the create still places and pays for it, so no line is true until the card can be named.
 */
export function budgetLine(card: HandOffAnswers["card"], cardUnread = false, ownOnly = false): string | null {
  if (cardUnread) return null;
  // Own-only: the fill buys nothing. A card it buys (unowned, or every copy held) is the one
  // purchase, and the budget charges it (audit 8).
  if (ownOnly) {
    if (card === null || !buysCard(card)) return copy.budgetOwn;
    return copy.budgetOwnCard(card.name, card.price.kind === "priced" ? formatCents(card.price.cents) : null);
  }
  // A card with a free copy costs the budget nothing, so it is not paid for first.
  if (card === null || !buysCard(card)) return copy.budgetAlone;
  return card.price.kind === "priced" ? copy.budgetFirst(card.name, formatCents(card.price.cents)) : copy.budgetUnknown(card.name);
}

export function HandOffAnswersBlock({
  answers, changeHref, reach,
}: {
  answers: HandOffAnswers;
  changeHref: string;
  reach?: BracketReachState;
}) {
  const { themes, themeJoin, sets, pool, card, cardUnread, budgetDollars, bracket } = answers;
  const done = reach?.status === "done" ? reach.reach : null;
  // Any of is one row, its line the figure of the theme the results row ranked by.
  const best = themes.find((t) => t.best) ?? null;
  return (
    <CardDetailProvider>
      <HoverPreviewProvider>
      <section
        data-testid="hand-off-answers"
        aria-labelledby="hand-off-answers-head"
        className="mb-[24px] flex flex-col gap-[12px] rounded-[11px] border border-solid border-[color:var(--border)] bg-[color:var(--surface-rail)] p-[14px] md:p-[16px_18px]"
      >
        <div className="flex items-baseline gap-[10px]">
          <h2 id="hand-off-answers-head" className="m-0 font-mono text-[10px] font-normal uppercase tracking-[0.14em] text-[color:var(--fg-faint)]">
            {copy.block}
          </h2>
          <Link
            href={changeHref}
            aria-label={copy.changeAria}
            className={[
              "relative ml-auto font-mono text-[11px] text-[color:var(--accent-text)] no-underline",
              // An 11px word is the whole control, so its tap area is widened to 44px around it.
              "after:absolute after:left-1/2 after:top-1/2 after:h-[44px] after:min-w-[44px] after:w-full",
              "after:-translate-x-1/2 after:-translate-y-1/2 after:content-['']",
            ].join(" ")}
          >
            {copy.change}
          </Link>
        </div>
        {themeJoin === "any" ? (
          <Row k={copy.keys.anyOf} line={best?.pct == null ? null : copy.themeFig(best.pct, best.label)}>
            <span>{orList(themes.map((t) => t.label))}</span>
          </Row>
        ) : themes.map((t) => (
          <Row key={`t:${t.slug}`} k={copy.keys.theme} line={t.pct === null ? null : copy.themeFig(t.pct, t.label)}>
            <span>{t.label}</span>
          </Row>
        ))}
        {sets.length > 0 && (
          <Row k={copy.keys.sets} line={null}>
            <span>{sets.map((s) => s.name).join(" or ")}</span>
          </Row>
        )}
        {pool === "own" && (
          <Row k={copy.keys.pool} line={copy.poolLine}>
            <span>{copy.poolValue}</span>
          </Row>
        )}
        {card && (
          <Row k={copy.keys.card} line={card.pct === null ? copy.placed : <CopyLines lines={[copy.placed, copy.cardFig(card.pct)]} />}>
            <span className="flex min-w-0 items-center gap-[8px]">
              <CardValue card={card} size="row" />
            </span>
          </Row>
        )}
        {budgetDollars !== null && (
          <Row
            k={copy.keys.budget}
            line={budgetLine(card, cardUnread, pool === "own")}
          >
            <span className="tabular-nums">
              {`$${budgetDollars.toLocaleString("en-US")}`}
            </span>
          </Row>
        )}
        {bracket !== null && (
          <Row
            k={copy.keys.bracket}
            line={reach?.status === "done" && done ? null : reach?.status === "pending" ? null : copy.bracket(bracket)}
            below={reach?.status === "pending"
              ? <PendingLine />
              : done ? <ReachLine reach={done} /> : null}
          >
            <span>{copy.bracketValue(bracket)}</span>
          </Row>
        )}
      </section>
      </HoverPreviewProvider>
    </CardDetailProvider>
  );
}

function Row({ k, line, below, children }: { k: string; line: ReactNode; below?: ReactNode; children: React.ReactNode }) {
  return (
    <div data-testid="hand-off-row" className="flex flex-col items-baseline gap-[4px] md:flex-row md:gap-[12px]">
      <span className="flex-none font-mono text-[10px] uppercase tracking-[0.1em] text-[color:var(--fg-locked)] md:w-[104px]">{k}</span>
      <div className="flex min-w-0 flex-1 flex-col gap-[2px] self-stretch">
        <div className="text-[13.5px] font-semibold text-[color:var(--fg)]">{children}</div>
        {line && <p className="m-0 text-[12px] leading-[1.5] text-[color:var(--fg-muted)]">{line}</p>}
        {below}
      </div>
    </div>
  );
}

/** While the fill is read: the results row's own pending shape. */
function PendingLine() {
  return (
    <p data-testid="hand-off-reach-pending" aria-busy="true" className="m-0 inline-flex items-center gap-[9px] text-[12px] leading-[1.5] text-[color:var(--fg-faint)]">
      <span aria-hidden className="anim-skeleton block h-[8px] w-[120px] rounded-[4px] bg-[color:var(--elevated)]" />
      {reachCopy.pending}
    </p>
  );
}

const LINE = "m-0 text-[12px] leading-[1.5] text-[color:var(--fg-muted)] [text-wrap:pretty]";

/**
 * The reach line. Reached: the owned cards that get there, each opening like any card. Short of the
 * answer, or nothing reaches it: a statement. The free build buys no card to raise its bracket.
 */
function ReachLine({ reach }: { reach: HandOffReach }) {
  const { target, permits, placed, buy } = reach;
  if (permits.includes(target)) {
    const text = placed.length === 1 && placed[0].gameChanger
      ? reachCopy.reachedOne(placed[0].name, target)
      : reachCopy.reachedMany(placed.map((c) => c.name), target);
    return <p data-testid="hand-off-reach" className={LINE}><WithCards text={text} cards={placed} /></p>;
  }
  if (!buy) return <p data-testid="hand-off-reach" className={LINE}>{reachCopy.none(target, lands(permits))}</p>;
  return <p data-testid="hand-off-reach" className={LINE}>{reachCopy.short(lands(permits))}</p>;
}

/** A sentence with each card's name drawn as a press that opens the card, as `CardValue`'s name is. */
function WithCards({ text, cards }: { text: string; cards: readonly CardChip[] }) {
  const named = [...cards].filter((c) => c.name.length > 0).sort((a, b) => b.name.length - a.name.length);
  const parts: ReactNode[] = [];
  let rest = text;
  let key = 0;
  while (rest.length > 0) {
    let at = -1;
    let hit: CardChip | null = null;
    for (const c of named) {
      const i = rest.indexOf(c.name);
      if (i !== -1 && (at === -1 || i < at)) { at = i; hit = c; }
    }
    if (!hit) { parts.push(rest); break; }
    if (at > 0) parts.push(rest.slice(0, at));
    // The punctuation right after a name rides with it, so a line never starts with ", about $2".
    const tail = /^[,.;:]/.exec(rest.slice(at + hit.name.length))?.[0] ?? "";
    parts.push(
      <span key={`c${key++}`} className="whitespace-nowrap">
      <CardDetailTrigger
        oracleId={hit.oracleId}
        name={hit.name}
        imageUri={hit.imageUri}
        preview
        testId="hand-off-reach-card"
        className="cursor-pointer font-semibold text-[color:var(--fg)] underline decoration-dotted decoration-[color:var(--accent)] underline-offset-[3px]"
      >
        {hit.name}
      </CardDetailTrigger>{tail}
      </span>,
    );
    rest = rest.slice(at + hit.name.length + tail.length);
  }
  return <CardSet cards={cards}>{parts}</CardSet>;
}
