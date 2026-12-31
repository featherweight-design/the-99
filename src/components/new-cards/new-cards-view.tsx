"use client";
// Decks for your new cards (`design/design_handoff_the99_new_cards/`): each new card no deck has taken, under the deck it
// stands out for, then the ones that could lead a deck, then the rest with today's Find a deck button.

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";

import { moveNewCards, readNewCards, readPlaced } from "../../app/collection/new-cards/actions";
import { captureEngagement, captureToolEvent } from "../../lib/analytics/posthog";
import { maybeCopy } from "../../lib/copy/maybe";
import { newCardsCopy as copy } from "../../lib/copy/new-cards";
import { swapToolsCopy } from "../../lib/copy/swap-tools";
import { newCardsHref, parseRange, RANGE_PARAM, type Range } from "../../lib/new-cards/range";
import { withPlaced, type NewCardDeck, type NewCardFace, type NewCardLead, type NewCardRow, type NewCardsRead } from "../../lib/new-cards/shape";
import { captureClientError } from "../../lib/sentry/capture-client";
import { addFromFits } from "../../lib/swaps/actions";
import { mirrorUrl } from "../../lib/url/mirror";
import { useCardDetailActions, useCardDetailSelect, useCardIntent } from "../cards/card-detail-context";
import { useAddCards } from "../collection/add-cards-host";
import { FindADeckButton } from "../collection/find-a-deck-button";
import { DeckBox, DeckBoxBand, DeckBoxFoot } from "../decks/deck-box";
import { HoverPreviewProvider } from "../decks/hover-preview";
import { MaybeMark } from "../decks/maybe-mark";
import { PendingReporter } from "../shell/pending-reporter";
import { ART_CROP_TRIM } from "../ui/art-crop-trim";
import { ArtLayer } from "../ui/art-layer";
import { PrimaryButton } from "../ui/button";
import { FanMark, PageMark } from "../ui/empty-marks";
import { MutationError } from "../ui/mutation-error";
import { PreviewButton } from "../ui/preview-button";
import { ZeroState, ZERO_PRIMARY } from "../ui/zero-state";
import { WishlistBoxBand } from "../wishlist/wishlist-groups";
import { NewCardsFrame, NewCardsShapes, WIDE_ROWS } from "./new-cards-frame";

const fits = swapToolsCopy.fits;
/** What a box shows before its Show all. */
const SHOWN = 6;
/** How many of the rest are drawn at a time once shown whole: a first scan can leave hundreds, each with a picture. */
const REST_STEP = 60;

const TEXT_PRESS = "min-h-[44px] cursor-pointer border-0 bg-transparent p-0 text-[13px] font-medium text-[color:var(--accent-text)] md:min-h-[32px]";
const FOOT = "flex-row! items-center justify-between py-[4px]! md:py-[6px]!";
const DOTTED = "cursor-pointer border-0 bg-transparent p-0 text-left font-mono text-[10.5px] [border-bottom:1px_dotted_var(--accent)]";

/**
 * This visit's presses, kept above the boxes. `parked` overlays what the server read, and `saved` is what the server last
 * answered for a square, which a refusal goes back to; `sent` is what a box's last Send all moved, which is all its Undo
 * takes back.
 */
type Acts = {
  added: ReadonlySet<string>;
  parked: ReadonlyMap<string, boolean>;
  saved: ReadonlyMap<string, boolean>;
  sent: ReadonlyMap<string, readonly string[]>;
  errors: ReadonlyMap<string, string>;
};
const NO_ACTS: Acts = { added: new Set(), parked: new Map(), saved: new Map(), sent: new Map(), errors: new Map() };
const keyOf = (deckId: string, cardId: string) => `${deckId}:${cardId}`;
const without = <K, V>(m: ReadonlyMap<K, V>, k: K) => { const next = new Map(m); next.delete(k); return next; };

/**
 * Every press here is Instant (`docs/agents/press-registry.md`): drawn at the press, the action behind it, and put back with
 * its reason under the row or the box's foot when refused. Next sends one page's actions in order, so a second press on the
 * same square always lands after the first; only the newest press on a square may put it back.
 *
 * The presses belong to one read (`visit`): a new one has them in it, so they start afresh. `onWrite` hears each that landed.
 */
function useNewCardActs(visit: number, onWrite: () => void) {
  const [acts, setActs] = useState<Acts>(NO_ACTS);
  const [of, setOf] = useState(visit);
  if (of !== visit) {
    setOf(visit);
    setActs(NO_ACTS);
  }
  const newest = useRef(new Map<string, number>());
  /** Presses made, and presses still out: a check of what has been placed may only be believed when neither moved under it. */
  const presses = useRef({ made: 0, out: 0 });

  const add = useCallback(async (deckId: string, cardId: string) => {
    const key = keyOf(deckId, cardId);
    presses.current.made++;
    presses.current.out++;
    setActs((a) => ({ ...a, added: new Set(a.added).add(key), errors: without(a.errors, key) }));
    const back = (message: string) => setActs((a) => {
      const added = new Set(a.added);
      added.delete(key);
      return { ...a, added, errors: new Map(a.errors).set(key, message) };
    });
    try {
      const r = await addFromFits(deckId, cardId);
      if (r.ok) onWrite();
      else back(r.message);
    } catch (e) {
      captureClientError("new-cards.add", e);
      back(copy.addFailed);
    } finally {
      presses.current.out--;
    }
  }, [onWrite]);

  /** `all` is a box's Send all or its Undo, whose refusal shows at the box's foot. */
  const move = useCallback(async (deckId: string, cardIds: readonly string[], to: boolean, all = false) => {
    const errorKey = all ? deckId : keyOf(deckId, cardIds[0]!);
    const turn = new Map(cardIds.map((id) => {
      const key = keyOf(deckId, id);
      const n = (newest.current.get(key) ?? 0) + 1;
      newest.current.set(key, n);
      return [key, n] as const;
    }));
    presses.current.made++;
    presses.current.out++;
    setActs((a) => ({
      ...a,
      parked: new Map([...a.parked, ...[...turn.keys()].map((key) => [key, to] as const)]),
      sent: all ? (to ? new Map(a.sent).set(deckId, cardIds) : without(a.sent, deckId)) : a.sent,
      errors: without(a.errors, errorKey),
    }));
    const back = (message: string) => setActs((a) => {
      const parked = new Map(a.parked);
      for (const [key, n] of turn) {
        if (newest.current.get(key) !== n) continue;
        const saved = a.saved.get(key);
        if (saved === undefined) parked.delete(key);
        else parked.set(key, saved);
      }
      return {
        ...a,
        parked,
        sent: all ? (to ? without(a.sent, deckId) : new Map(a.sent).set(deckId, cardIds)) : a.sent,
        errors: new Map(a.errors).set(errorKey, message),
      };
    });
    const fallback = cardIds.length > 1 ? maybeCopy.error.fallbackMany : maybeCopy.error.fallback;
    try {
      const r = await moveNewCards(deckId, [...cardIds], to);
      if (!r.ok) return back(r.message === maybeCopy.error.fallback ? fallback : r.message);
      setActs((a) => ({ ...a, saved: new Map([...a.saved, ...[...turn.keys()].map((key) => [key, to] as const)]) }));
      onWrite();
      if (to) captureEngagement("feature_used", { feature: "maybeboard" });
    } catch (e) {
      captureClientError("new-cards.maybe", e);
      back(fallback);
    } finally {
      presses.current.out--;
    }
  }, [onWrite]);

  /** The Maybeboards as just read again: their squares are the truth, and nothing here overlays them. */
  const settle = useCallback(() => setActs((a) => ({ ...a, parked: new Map(), saved: new Map() })), []);
  return { acts, add, move, settle, presses };
}
type Press = Pick<ReturnType<typeof useNewCardActs>, "acts" | "add" | "move">;

const siblingOf = (c: NewCardFace) => ({ oracleId: c.id, name: c.name, imageUri: c.image });

function Row({ card, deck, press }: { card: NewCardRow; deck: NewCardDeck; press: Press }) {
  const { open } = useCardDetailActions();
  const intent = useCardIntent(card.id, card.image);
  const key = keyOf(deck.id, card.id);
  const added = press.acts.added.has(key);
  const parked = press.acts.parked.get(key) ?? card.parked;
  const error = press.acts.errors.get(key);
  const r = card.reason;

  // Add gives way to its check, and a refusal brings it back: the reader's focus follows, rather than falling to the page.
  const pressed = useRef(false);
  const place = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (pressed.current) place.current?.focus({ preventScroll: true });
    if (!added) pressed.current = false;
  }, [added]);

  return (
    <li className="flex flex-col gap-[6px] px-[14px] py-[10px] [border-top:1px_solid_var(--border)] first:[border-top:0] md:px-[16px]" data-row>
      <div className="flex min-w-0 items-center gap-[10px] max-[379px]:gap-[5px]">
        <span aria-hidden className="relative h-[56px] w-[40px] flex-none overflow-hidden rounded-[4px] bg-[color:var(--elevated)]">
          {card.image ? <ArtLayer src={card.image} /> : null}
        </span>
        <PreviewButton
          imageUri={card.image}
          type="button"
          data-card-name
          {...intent}
          onClick={(e) => open(card.id, deck.cards.map(siblingOf), undefined, { opener: e.currentTarget, art: card.image })}
          className="line-clamp-2 min-h-[44px] min-w-0 flex-1 cursor-pointer border-0 bg-transparent p-0 text-left text-[13.5px] leading-[1.35] text-[color:var(--fg)] [text-wrap:balance] max-[379px]:text-[13px] md:min-h-0"
        >
          {card.name}
        </PreviewButton>
        {added ? null : (
          <button
            type="button"
            aria-pressed={parked}
            onClick={() => void press.move(deck.id, [card.id], !parked)}
            aria-label={parked ? maybeCopy.onDeckBoardAria(card.name, deck.name) : maybeCopy.sendToDeckAria(card.name, deck.name)}
            className={`inline-flex h-[44px] w-[44px] flex-none cursor-pointer items-center justify-center rounded-[8px] border border-solid md:h-[32px] md:w-[32px] md:rounded-[7px] ${parked ? "border-[color:var(--accent)] bg-[color-mix(in_oklab,var(--accent)_18%,transparent)] text-[color:var(--accent-text)]" : "border-[color:var(--border)] bg-transparent text-[color:var(--fg-muted)]"}`}
          >
            <MaybeMark size={16} />
          </button>
        )}
        {added ? (
          <span ref={place} tabIndex={-1} className="inline-flex min-h-[44px] flex-none items-center gap-[6px] font-mono text-[9.5px] uppercase tracking-[0.1em] outline-none md:min-h-[32px]" style={{ color: "var(--success)" }}>
            <span aria-hidden className="inline-flex h-[15px] w-[15px] items-center justify-center rounded-[4px] border border-[color:var(--success)] text-[9px]">✓</span>
            {fits.added}
          </span>
        ) : (
          <button
            ref={(el) => { place.current = el; }}
            type="button"
            disabled={parked}
            onClick={() => { pressed.current = true; void press.add(deck.id, card.id); }}
            aria-label={fits.addUsesFreeAria(card.name, deck.name)}
            className="inline-flex h-[44px] min-w-[64px] flex-none cursor-pointer items-center justify-center rounded-[8px] border border-solid border-[color:var(--accent)] bg-transparent px-[14px] text-[13px] font-semibold leading-none text-[color:var(--accent-text)] disabled:cursor-default disabled:opacity-50 max-[379px]:min-w-[44px] max-[379px]:px-[6px] md:h-[32px] md:min-w-0 md:rounded-[7px] md:px-[12px] md:text-[12px]"
          >
            {fits.addUsesFree}
          </button>
        )}
      </div>
      <p className="m-0 font-mono text-[10.5px] leading-[1.6] text-[color:var(--fg-body)]">
        {/* Whole on its line when it fits, and wrapped evenly when a name is too long for one. */}
        <span className="inline-block max-w-full align-top [text-wrap:balance]">
          {r.kind === "combo" ? (
            <span className="text-[color:var(--fg)]">
              {fits.reasonCombo}{" "}
              <PreviewButton imageUri={r.with.image} type="button" className={`${DOTTED} text-[color:var(--fg)]`} onClick={(e) => open(r.with.id, undefined, undefined, { opener: e.currentTarget, art: r.with.image })}>{r.with.name}</PreviewButton>
            </span>
          ) : r.kind === "theme" ? (
            fits.reasonTheme(r.n, typeof r.theme === "string" ? fits.themeWord[r.theme] : r.theme.type)
          ) : (
            copy.plays(deck.commanders.join(" and "))
          )}
        </span>
        {card.more > 0 ? (
          <>
            {" "}
            <span className="whitespace-nowrap">
              <span aria-hidden className="text-[color:var(--border-strong)]">· </span>
              <button
                type="button"
                className={`${DOTTED} relative text-[color:var(--fg-muted)] after:absolute after:-inset-x-[6px] after:-inset-y-[14px] after:content-['']`}
                onClick={(e) => {
                  captureToolEvent("find_a_deck_opened", { from: "new_cards" });
                  open(card.id, undefined, undefined, { opener: e.currentTarget, art: card.image, view: "fits" });
                }}
              >
                {copy.more(card.more)}
              </button>
            </span>
          </>
        ) : null}
      </p>
      {error ? <MutationError message={error} /> : null}
    </li>
  );
}

/** Focus the first thing a Show all revealed, since the button that revealed it may be gone. */
function useRevealFocus(all: boolean, selector: string) {
  const list = useRef<HTMLUListElement>(null);
  const was = useRef(all);
  useEffect(() => {
    if (all && !was.current) list.current?.querySelectorAll<HTMLElement>(selector)[SHOWN]?.focus({ preventScroll: true });
    was.current = all;
  }, [all, selector]);
  return list;
}

function DeckGroup({ deck, wide, press }: { deck: NewCardDeck; wide: boolean; press: Press }) {
  const [folded, setFolded] = useState(false);
  const [all, setAll] = useState(false);
  const list = useRevealFocus(all, "[data-card-name]");
  const total = deck.cards.length;
  const body = `new-cards-${deck.id}`;
  const { acts } = press;
  const parkedNow = (c: NewCardRow) => acts.parked.get(keyOf(deck.id, c.id)) ?? c.parked;
  const waiting = deck.cards.filter((c) => !acts.added.has(keyOf(deck.id, c.id)) && !parkedNow(c)).map((c) => c.id);
  const sent = acts.sent.get(deck.id);
  const anyParked = deck.cards.some(parkedNow);
  const error = acts.errors.get(deck.id);

  // Send all gives way to its Undo, and a refusal brings it back; the focus of whoever pressed goes with it, unless they
  // have moved it on themself.
  const pressed = useRef(false);
  const place = useRef<HTMLButtonElement | null>(null);
  const undoing = waiting.length === 0 && sent !== undefined;
  useEffect(() => {
    const lost = document.activeElement === null || document.activeElement === document.body;
    if (pressed.current && lost) place.current?.focus({ preventScroll: true });
  }, [undoing]);

  const send = waiting.length > 0 ? (
    <button ref={place} type="button" data-send-all onClick={() => { pressed.current = true; void press.move(deck.id, waiting, true, true); }} className={TEXT_PRESS}>
      {copy.sendAll(waiting.length)}
    </button>
  ) : anyParked ? (
    <span className="flex min-h-[44px] items-center gap-[10px] text-[13px] text-[color:var(--fg-muted)] md:min-h-[32px]">
      {copy.sentAll}
      {sent ? <button ref={place} type="button" onClick={() => { pressed.current = true; void press.move(deck.id, sent, false, true); }} className={TEXT_PRESS}>{copy.undo}</button> : null}
    </span>
  ) : null;
  const more = total > SHOWN && !all ? <button type="button" onClick={() => setAll(true)} className={`${TEXT_PRESS} ml-auto`}>{copy.showAll(total)}</button> : null;

  return (
    <DeckBox data-deck={deck.id} className="mt-0! md:mt-0!">
      <WishlistBoxBand
        id={`new-cards-head-${deck.id}`}
        title={copy.deck(deck.name)}
        count={total}
        folded={folded}
        onToggle={() => setFolded((f) => !f)}
        bodyId={body}
        aside={
          <Link href={`/decks/${deck.id}`} className="flex min-h-[44px] flex-none items-center whitespace-nowrap font-sans text-[13px] font-medium text-[color:var(--fg-muted)] md:min-h-0 md:hover:text-[color:var(--accent-text)]">
            {copy.openDeck}
            <PendingReporter href={`/decks/${deck.id}`} />
          </Link>
        }
      />
      {folded ? null : (
        <div id={body}>
          <ul ref={list} className={`m-0 list-none p-0 ${wide ? WIDE_ROWS : ""}`}>
            {(all ? deck.cards : deck.cards.slice(0, SHOWN)).map((c) => <Row key={c.id} card={c} deck={deck} press={press} />)}
          </ul>
          {total > 1 && (send || more) ? <DeckBoxFoot className={FOOT}>{send}{more}</DeckBoxFoot> : null}
          {error ? <div className="px-[14px] pb-[10px] md:px-[16px]"><MutationError message={error} /></div> : null}
        </div>
      )}
    </DeckBox>
  );
}

function Leads({ leads }: { leads: readonly NewCardLead[] }) {
  const [all, setAll] = useState(false);
  const list = useRevealFocus(all, "a");
  return (
    <DeckBox className="mt-0! md:mt-0!" data-leads>
      <DeckBoxBand title={copy.leads} count={leads.length} />
      <ul ref={list} className="m-0 list-none p-0 md:grid md:grid-cols-3">
        {(all ? leads : leads.slice(0, SHOWN)).map((l) => (
          <li key={l.id} className="[border-top:1px_solid_var(--border)] first:[border-top:0] md:[border-left:1px_solid_var(--border)] md:[&:nth-child(-n+3)]:[border-top:0] md:[&:nth-child(3n+1)]:[border-left:0]">
            <Link href={`/commanders/${l.slug}`} className="flex min-h-[64px] items-center gap-[10px] px-[14px] py-[10px] text-[color:var(--fg)] md:px-[16px]">
              <span aria-hidden className={`relative h-[44px] w-[60px] flex-none overflow-hidden rounded-[5px] bg-[color:var(--elevated)] ${ART_CROP_TRIM.box}`}>
                {l.art ? <ArtLayer src={l.art} style={{ backgroundPosition: "50% 25%", ...ART_CROP_TRIM.layer }} /> : null}
              </span>
              <span className="min-w-0 flex-1 text-[13.5px] leading-[1.35] [text-wrap:balance]">{l.name}</span>
              <span className="flex-none font-mono text-[11.5px] text-[color:var(--fg-muted)]">{copy.fit(l.fit)}</span>
              <span aria-hidden className="flex-none text-[color:var(--fg-muted)]">›</span>
              <PendingReporter href={`/commanders/${l.slug}`} />
            </Link>
          </li>
        ))}
      </ul>
      {leads.length > SHOWN && !all ? (
        <DeckBoxFoot className={FOOT}><button type="button" onClick={() => setAll(true)} className={`${TEXT_PRESS} mx-auto`}>{copy.showAll(leads.length)}</button></DeckBoxFoot>
      ) : null}
    </DeckBox>
  );
}

function Rest({ cards, open: startOpen, canFind }: { cards: readonly NewCardFace[]; open: boolean; canFind: boolean }) {
  const { open } = useCardDetailActions();
  const [folded, setFolded] = useState(!startOpen);
  const [shown, setShown] = useState(SHOWN);
  const list = useRevealFocus(shown > SHOWN, "[data-card-name]");
  // Past the first press the grid grows as its end comes near, so hundreds of pictures are not asked for at once.
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = end.current;
    if (folded || !el || shown <= SHOWN || shown >= cards.length) return;
    const seen = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) setShown((n) => n + REST_STEP);
    }, { rootMargin: "600px" });
    seen.observe(el);
    return () => seen.disconnect();
  }, [folded, shown, cards.length]);
  return (
    <DeckBox className="mt-0! md:mt-0!" data-rest>
      <WishlistBoxBand id="new-cards-head-rest" title={copy.rest} count={cards.length} folded={folded} onToggle={() => setFolded((f) => !f)} bodyId="new-cards-rest" />
      {folded ? null : (
        <div id="new-cards-rest">
          <ul ref={list} className="m-0 grid list-none grid-cols-2 gap-[14px] p-[14px] md:grid-cols-6 md:p-[16px]">
            {cards.slice(0, shown).map((c) => (
              <li key={c.id} className="flex flex-col gap-[6px]">
                <button
                  type="button"
                  data-card-name
                  aria-label={c.name}
                  onClick={(e) => open(c.id, cards.map(siblingOf), undefined, { opener: e.currentTarget, art: c.image })}
                  className="relative block w-full cursor-pointer overflow-hidden rounded-[9px] border-0 bg-[color:var(--elevated)] p-0"
                  style={{ aspectRatio: "63 / 88" }}
                >
                  {c.image ? <ArtLayer src={c.image} /> : <span className="block p-[10px] text-[12.5px] text-[color:var(--fg-muted)]">{c.name}</span>}
                </button>
                {canFind ? (
                  <FindADeckButton
                    place="tile"
                    cardName={c.name}
                    onPress={(opener) => {
                      captureToolEvent("find_a_deck_opened", { from: "new_cards" });
                      open(c.id, cards.map(siblingOf), undefined, { opener, art: c.image, view: "fits" });
                    }}
                  />
                ) : null}
              </li>
            ))}
          </ul>
          <div ref={end} aria-hidden />
          {cards.length > SHOWN && shown === SHOWN ? (
            <DeckBoxFoot className={FOOT}><button type="button" onClick={() => setShown(REST_STEP)} className={`${TEXT_PRESS} mx-auto`}>{copy.showAll(cards.length)}</button></DeckBoxFoot>
          ) : null}
        </div>
      )}
    </DeckBox>
  );
}

const FAN = <PageMark mark={(size) => <FanMark size={size} />} />;

export type NewCardsInitial = { range: Range; /** Null when the read failed. */ read: NewCardsRead | null };

/**
 * Reads from the server that a press has since changed. The browser keeps a page it left, so Back draws the read it was left
 * with: one in here is read again on arrival.
 */
const changed = new WeakSet<NewCardsInitial>();

/** What the page draws. `asking` is the read it is waiting for; an answer to any other is dropped. */
type Shown = { range: Range; read: NewCardsRead | null; asking: object | null; visit: number };

export function NewCardsView({ initial }: { initial: NewCardsInitial }) {
  const [served, setServed] = useState(initial);
  const [shown, setShown] = useState<Shown>({ ...initial, asking: null, visit: 0 });
  const { range, read, visit } = shown;
  const loading = shown.asking !== null;
  const { acts, add, move, settle, presses } = useNewCardActs(visit, useCallback(() => { changed.add(initial); }, [initial]));
  const press: Press = { acts, add, move };
  const addCards = useAddCards();

  // A fresh server read of this page wins (cards added from here, a return to the tab), with this visit's presses in it. One
  // that failed says nothing about the cards already on screen, unless it was for another range.
  if (served !== initial) {
    setServed(initial);
    if (initial.read || !read || initial.range !== range) setShown((s) => ({ ...initial, asking: null, visit: s.visit + 1 }));
  }

  const load = useCallback(async (next: Range) => {
    const asking = {};
    setShown((s) => ({ ...s, range: next, asking }));
    mirrorUrl(newCardsHref(next));
    let answer: NewCardsRead | null = null;
    try {
      answer = await readNewCards(next);
    } catch (e) {
      captureClientError("new-cards.read", e);
    }
    setShown((s) => (s.asking === asking ? { range: next, read: answer, asking: null, visit: s.visit + 1 } : s));
  }, []);

  // Back to this page draws the read it was left with, whatever range was picked or pressed since.
  const arrived = useRef(false);
  useEffect(() => {
    if (arrived.current) return;
    arrived.current = true;
    const live = parseRange(new URLSearchParams(window.location.search).get(RANGE_PARAM));
    // Once, on arrival, and only the browser knows the address and what this visit changed.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (live !== initial.range || changed.has(initial)) void load(live);
  }, [initial, load]);

  // A card's details can add it to a deck or send it to a Maybeboard (Find a deck), so what has been placed is read again
  // when they close.
  const detailsOpen = useCardDetailSelect((s) => s.sessionActive);
  const wasOpen = useRef(false);
  const latest = useRef({ read, acts, asking: shown.asking });
  useEffect(() => { latest.current = { read, acts, asking: shown.asking }; });
  useEffect(() => {
    const closed = wasOpen.current && !detailsOpen;
    wasOpen.current = detailsOpen;
    const before = latest.current.read;
    if (!closed || !before || latest.current.asking) return;
    const ids = [...new Set([...before.decks.flatMap((d) => d.cards), ...before.leads, ...before.rest].map((c) => c.id))];
    if (ids.length === 0) return;
    const { made } = presses.current;
    void readPlaced(ids).then((placed) => {
      // A press made meanwhile is newer than this answer; the next close asks again.
      if (!placed || presses.current.made !== made || presses.current.out > 0) return;
      const mine = new Set([...latest.current.acts.added].map((key) => key.slice(key.indexOf(":") + 1)));
      setShown((s) => (s.read === before && !s.asking ? { ...s, read: withPlaced(before, placed, mine) } : s));
      if (latest.current.read !== before) return;
      settle();
      if (placed.taken.length > 0) changed.add(initial);
    }).catch((e) => captureClientError("new-cards.placed", e));
  }, [detailsOpen, initial, presses, settle]);

  let body: ReactNode;
  let result: string | null = null;
  if (loading) body = <NewCardsShapes />;
  else if (!read) {
    body = (
      <ZeroState mark={FAN} heading={copy.failed.head} body={copy.failed.body}
        primary={<PrimaryButton className={ZERO_PRIMARY} onClick={() => void load(range)}>{copy.failed.retry}</PrimaryButton>} />
    );
  } else if (read.all === 0) {
    body = (
      <ZeroState mark={FAN} heading={copy.none.head} body={copy.none.body(range)}
        primary={addCards ? <PrimaryButton className={ZERO_PRIMARY} onClick={() => addCards({})}>{copy.none.add}</PrimaryButton> : undefined} />
    );
  } else {
    const [big, ...small] = read.decks;
    result = big ? copy.result(read.fit, read.all) : null;
    body = (
      <HoverPreviewProvider waitForMove className="flex flex-1 flex-col gap-[14px] md:gap-[18px]">
        {big ? <DeckGroup deck={big} wide={big.cards.length > 1} press={press} />
          : <ZeroState mark={FAN} heading={copy.noneStand.head} body={read.hasDeck ? copy.noneStand.body : copy.noDeck.body} />}
        {small.length > 0 ? (
          <div className="flex flex-col gap-[14px] md:block md:columns-2 md:gap-[18px] md:[&>section:not(:last-child)]:mb-[18px] md:[&>section]:break-inside-avoid">
            {small.map((d) => <DeckGroup key={d.id} deck={d} wide={false} press={press} />)}
          </div>
        ) : null}
        {read.leads.length > 0 ? <Leads leads={read.leads} /> : null}
        {read.rest.length > 0 ? <Rest cards={read.rest} open={!big} canFind={read.hasDeck} /> : null}
      </HoverPreviewProvider>
    );
  }
  return (
    <NewCardsFrame range={range} loading={loading} result={result} onRange={(r) => { if (r !== range || loading) void load(r); }}>
      <div key={visit} className="contents">{body}</div>
    </NewCardsFrame>
  );
}
