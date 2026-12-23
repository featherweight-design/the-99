"use client";
// Sample hand (design R1, 2026-12-17): the first box on Your deck > Stats, full width. Draws 7 from the deck as the
// page holds it (draft changes included, commander and Maybeboard out), with Commander's London mulligan (the first
// free) and turn-by-turn draws. Land odds under it are the deck's, not the hand's: exact hypergeometric figures from
// its land count, shown as evidence and never a keep/mull verdict. Every press is Instant and client-only.
import { useEffect, useMemo, useRef, useState } from "react";

import { useCardDetailActionsIfAny } from "../cards/card-detail-context";
import { BAND_GROUND, BAND_HEIGHT, BandTitle, DeckBox, DeckBoxBand, DeckBoxFoot } from "./deck-box";
import { GhostButton, PrimaryButton, HAIRLINE } from "../ui/button";
import { sampleHandCopy as copy } from "../../lib/copy/sample-hand";
import { handOdds } from "../../lib/decks/hand-odds";
import { dealHand, drawCard, handCopies, MULLIGAN_CAP, putOnBottom, togglePick, type HandCopy, type HandDeal } from "../../lib/decks/sample-hand-deal";
import { isLandFace } from "../../lib/cards/facet";
import { TILE_ART_RATIO } from "../ui/card-tile-caption";
import { captureEngagement } from "../../lib/analytics/posthog";

export interface HandCard { oracleId: string; name: string; typeLine: string; imageUri?: string | null; quantity: number }

type Copy = HandCopy<HandCard>;

/** The box's landing target for the header button and the Mana Balance door: its band clears the pinned tab bar
 *  (128px phone: the tab row and the switch; 60px from md: the tab row). */
const LANDING = "mt-0! scroll-mt-[128px] md:col-span-2 md:scroll-mt-[60px]";

function Face({ card, picked, onPress, label, name }: { card: HandCard; picked?: boolean; onPress: (el: HTMLElement) => void; label?: string; name?: string }) {
  return (
    <li className="flex min-w-0 flex-col items-center gap-[6px]">
      <button
        type="button"
        aria-pressed={picked}
        aria-label={name ?? card.name}
        onClick={(e) => onPress(e.currentTarget)}
        className={`relative block w-full overflow-hidden rounded-[4.75%/3.4%] bg-[color:var(--surface-raised)] [container-type:inline-size] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--accent)] ${
          picked ? "ring-2 ring-[color:var(--accent)] ring-offset-2 ring-offset-[color:var(--surface)]" : ""
        }`}
        style={{ aspectRatio: TILE_ART_RATIO }}
        data-hand-card={card.name}
      >
        {card.imageUri ? (
          <img src={card.imageUri} alt="" decoding="async" className="absolute inset-0 h-full w-full object-cover" draggable={false} />
        ) : (
          <span className="absolute inset-0 flex items-start p-[8cqw] text-left text-[11cqw] leading-[1.2] text-[color:var(--fg-body)]">{card.name}</span>
        )}
        {picked ? (
          <span className="absolute inset-x-0 bottom-0 bg-[color:var(--accent)] py-[3px] text-center font-mono text-[max(9px,8cqw)] font-semibold tracking-[0.08em] text-[color:var(--bg)]">
            {copy.picked}
          </span>
        ) : null}
      </button>
      {label ? <span aria-hidden="true" className="font-mono text-[10.5px] text-[color:var(--fg-muted)]">{label}</span> : null}
    </li>
  );
}

const GRID = "m-0 grid list-none grid-cols-4 gap-[8px] p-0 md:grid-cols-7 md:gap-[12px]";

/**
 * Sample hand (H1–H9): dealt on mount from the list the page holds. `dealKey` rises on each header or door press
 * (a counter in the shell that clearing the Stats request never resets), so every press lands on a fresh 7, Stats open
 * or not.
 */
export function SampleHand({ cards, dealKey = 0 }: { cards: readonly HandCard[]; dealKey?: number }) {
  const detail = useCardDetailActionsIfAny();
  const copies = useMemo(() => handCopies(cards), [cards]);
  const lands = copies.filter((c) => isLandFace(c.card.typeLine)).length;
  const odds = handOdds(lands, copies.length);
  const [state, setState] = useState<HandDeal<HandCard> | null>(() => dealHand(copies));
  // Re-deal in render (React's "adjust state on a prop change"), not in an effect: when the key rises, and when the
  // list's contents change (a card added, cut or its count changed), so the hand never holds a card the deck lost.
  const contents = cards.map((c) => `${c.oracleId}×${c.quantity}`).join("|");
  const [dealt, setDealt] = useState({ key: dealKey, contents });
  if (dealKey > dealt.key || contents !== dealt.contents) {
    setDealt({ key: dealKey, contents });
    setState(dealHand(copies));
  }
  // The action row swaps Mulligan ⇄ Put on the bottom; the pressed button unmounts, so focus moves instead of falling
  // to the body. After a mulligan that asks for picks, Put on the bottom is unavailable until they are made, so focus
  // lands on the first hand card; after Put on the bottom, on Mulligan, or New hand once Mulligan is capped.
  const boxRef = useRef<HTMLDivElement>(null);
  const refocus = useRef<string | null>(null);
  const picking = (state?.toBottom ?? 0) > 0;
  useEffect(() => {
    const want = refocus.current;
    if (!want) return;
    refocus.current = null;
    boxRef.current?.querySelector<HTMLElement>(want)?.focus();
  }, [picking]);

  if (!odds || !state) {
    return (
      <DeckBox data-sample-hand data-stats-card="hand" role="group" aria-label={copy.title} className={LANDING}>
        <DeckBoxBand as="h3" title={copy.title} />
        <p className="px-[14px] py-[16px] text-[12.5px] leading-[1.55] text-[color:var(--fg-body)] md:px-[16px]">{copy.tooFew(copies.length)}</p>
      </DeckBox>
    );
  }

  const shown = state.hand;
  const handLands = shown.filter((c) => isLandFace(c.card.typeLine)).length;
  const kept = picking ? shown.length - state.toBottom : shown.length;
  const open = (from: Copy[], c: Copy, el: HTMLElement) =>
    detail?.open(c.card.oracleId, from.map((x) => ({ oracleId: x.card.oracleId, name: x.card.name, imageUri: x.card.imageUri ?? null })), undefined, { opener: el, art: c.card.imageUri ?? null });
  const press = (c: Copy, el: HTMLElement) => (picking ? setState((s) => (s ? togglePick(s, c.key) : s)) : open(shown, c, el));
  // A press, never the hand dealt with the Stats page: that one says only that Stats was opened.
  const used = () => captureEngagement("feature_used", { feature: "sample_hand" });
  const mulligan = () => {
    used();
    const next = dealHand(copies, state.mulligans + 1);
    if (next && next.toBottom > 0) refocus.current = "[data-hand] button";
    setState(next);
  };
  const putBottom = () => {
    refocus.current = state.mulligans >= MULLIGAN_CAP ? '[data-hand-action="new"]' : '[data-hand-action="mulligan"]';
    setState((s) => (s ? putOnBottom(s) : s));
  };
  const libraryEmpty = state.library.length === 0;
  const capped = state.mulligans >= MULLIGAN_CAP;
  const btn = `${HAIRLINE} min-h-[44px] flex-1 px-[14px] text-[13px] sm:min-h-[32px] sm:flex-none`;
  // An unavailable control dims; its reason sits beside it at full strength (pending-pattern K-rules).
  const reasons = [capped ? copy.mulliganCap : null, libraryEmpty ? copy.libraryEmpty : null].filter((r): r is string => r !== null);

  return (
    <DeckBox data-sample-hand data-stats-card="hand" role="group" aria-label={copy.handAria(kept, handLands)} className={LANDING}>
      <DeckBoxBand as="h3" title={copy.title} count={<span className="whitespace-nowrap">{copy.count(kept)}</span>} />
      <div ref={boxRef} className="flex flex-col gap-[14px] px-[14px] py-[16px] md:px-[16px]">
        <ul className={GRID} data-hand>
          {shown.map((c) => (
            <Face key={c.key} card={c.card} picked={picking ? state.picked.includes(c.key) : undefined} onPress={(el) => press(c, el)} />
          ))}
        </ul>
        <p aria-live="polite" className="font-mono text-[10.5px] leading-[1.6] text-[color:var(--fg-faint)]" data-hand-caption>
          {picking ? (
            <span className="font-sans text-[12.5px] text-[color:var(--fg-body)]">{copy.pick(state.toBottom)}</span>
          ) : (
            <>
              {copy.lands(handLands)} · {copy.spells(shown.length - handLands)}
              {state.mulligans > 0 ? ` · ${copy.mulligan(state.mulligans)}` : null}
            </>
          )}
        </p>
        {state.draws.length > 0 ? (
          <div className="flex flex-col gap-[10px] border-t border-[color:var(--border)] pt-[14px]" data-hand-draws>
            <span className="font-mono text-[10.5px] tracking-[0.06em] text-[color:var(--fg-faint)]">{copy.draws}</span>
            <ul className={GRID}>
              {state.draws.map((c, i) => (
                <Face key={c.key} card={c.card} label={copy.turn(i + 1)} name={copy.drawAria(c.card.name, i + 1)} onPress={(el) => open(state.draws, c, el)} />
              ))}
            </ul>
          </div>
        ) : null}
        <div className="flex flex-wrap items-center gap-[8px]" data-hand-actions>
          {picking ? (
            <PrimaryButton className={btn} data-hand-action="bottom" disabled={state.picked.length !== state.toBottom} onClick={putBottom}>
              {copy.putBottom}
            </PrimaryButton>
          ) : (
            <>
              <GhostButton className={btn} data-hand-action="new" onClick={() => { used(); setState(dealHand(copies)); }}>{copy.newHand}</GhostButton>
              <GhostButton className={btn} data-hand-action="mulligan" disabled={capped} onClick={mulligan}>
                {copy.mulliganButton}
              </GhostButton>
              <GhostButton className={btn} data-hand-action="draw" disabled={libraryEmpty} onClick={() => { used(); setState((s) => (s ? drawCard(s) : s)); }}>
                {copy.draw}
              </GhostButton>
              {reasons.map((r) => (
                <span key={r} className="basis-full text-[12px] text-[color:var(--fg-muted)] sm:basis-auto" data-hand-reason>
                  {r}
                </span>
              ))}
            </>
          )}
        </div>
      </div>
      <div className="flex flex-col gap-[10px] px-[14px] pb-[16px] md:px-[16px] [border-top:1px_solid_var(--border)] pt-[14px]" data-hand-odds>
        <span className="font-mono text-[10.5px] tracking-[0.06em] text-[color:var(--fg-faint)]">{copy.odds}</span>
        <ul className="m-0 grid list-none grid-cols-1 gap-x-[28px] gap-y-[10px] p-0 md:grid-cols-2">
          {odds.map((r) => (
            <li key={r.key} className="flex min-h-[24px] items-center gap-[10px]" data-odds-row={r.key}>
              <span className="w-[190px] shrink-0 text-[12.5px] text-[color:var(--fg-body)] md:w-[210px]">{copy.rows[r.key]}</span>
              <span aria-hidden="true" className="relative h-[8px] flex-1 overflow-hidden rounded-[2px] bg-[color:var(--surface-raised)]">
                <span className="anim-grow-x absolute inset-y-0 left-0 origin-left rounded-[2px] bg-[color:var(--type-land)]" style={{ width: `${r.pct}%` }} />
              </span>
              <span className="w-[36px] shrink-0 text-right font-mono text-[12px] tabular-nums text-[color:var(--fg)]">{r.pct}%</span>
            </li>
          ))}
        </ul>
      </div>
      <DeckBoxFoot>
        <p className="font-mono text-[10.5px] leading-[1.6] text-[color:var(--fg-faint)]">{copy.foot(lands, copies.length)}</p>
      </DeckBoxFoot>
    </DeckBox>
  );
}

/**
 * Sample hand R2: the door under Mana Balance's Lands, in a folded Mana section's shape: the band, the opening-7 figure as
 * its clause, and "Draw a hand ›" where the chevron sits. The whole band is the press; it opens Your deck › Stats on the hand.
 */
export function SampleHandDoor({ lands, library, onOpen }: { lands: number; library: number; onOpen: () => void }) {
  const odds = handOdds(lands, library);
  if (!odds) return null;
  return (
    <DeckBox data-sample-hand-door className="mt-[14px]! md:mt-[18px]!">
      <button
        type="button"
        onClick={onOpen}
        className={`flex ${BAND_HEIGHT} w-full cursor-pointer items-center justify-between gap-[12px] border-none py-[8px] pl-[14px] pr-[14px] text-left md:pl-[16px] md:pr-[16px] ${BAND_GROUND}`}
      >
        <span className="min-w-0">
          <BandTitle title={copy.title} />
          <span className="block font-mono text-[10.5px] font-normal text-[color:var(--fg-faint)] md:ml-[12px] md:inline md:text-[11.5px]">{copy.doorClause(odds[0]!.pct, lands)}</span>
        </span>
        <span className="flex-none whitespace-nowrap text-[12.5px] font-medium text-[color:var(--accent-text)]">
          {copy.doorPress}
          <span aria-hidden="true"> ›</span>
        </span>
      </button>
    </DeckBox>
  );
}
