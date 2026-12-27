"use client";

// The new-deck screen's one choice of how the deck is built (guided build, call 1): radio rows in the Upgrade flow's option
// shape, each led by a line icon: the free build, the guided build and just the commander.
import { useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { PendingReporter } from "../shell/pending-reporter";
import { guidedBuildCopy } from "../../lib/copy/guided-build";
import { strategyIdeasCopy } from "../../lib/copy/strategy-ideas";
import type { CreateBuildKind } from "../../lib/decks/build-kind";
import { CreditsText } from "../ui/credits-text";
import { creditsCopy, localDay } from "../../lib/copy/credits";
import { useHydrated } from "../ui/hydrated-art";
import type { GuidedChoice } from "../../lib/guided/choice";
import { deckBodySize } from "../../lib/decks/deck-size";
import type { SelectedPick } from "../../lib/decks/selected-picks";
import { AvailabilityMarker } from "../ui/availability-marker";
import { drawsMarker } from "../../lib/cards/availability";
import { BusyEdge, BUSY_HOST } from "../ui/pending-mark";
import { ExampleBuildDialog } from "./guided/example-build";

const copy = guidedBuildCopy.choice;

const ICONS: Record<CreateBuildKind, ReactNode> = {
  // a stack of cards
  free: (<><rect x="4" y="5" width="12" height="14" rx="2" /><path d="M8 3h12v14" /></>),
  // a card with a spark: picked, then sharpened
  guided: (<><rect x="4" y="6" width="11" height="14" rx="2" /><path d="M18.5 3v6M15.5 6h6" /></>),
  // one card alone
  empty: (<><rect x="6.5" y="4" width="11" height="16" rx="2" /><path d="M10 9.5h4" /></>),
};

/** The welcome lot's mark at line size: the strip's turned square, empty (the line carries the count). */
export function WelcomeMark() {
  return <i aria-hidden className="mt-[4.5px] block h-[8px] w-[8px] flex-none rotate-45 rounded-[1.5px] border-[1.5px] border-solid border-[color:var(--accent)] bg-[color:color-mix(in_srgb,var(--accent)_18%,var(--surface))]" />;
}

/** Just the commander, for a pair with picks carried in: a full page of picks can pass the pair's body, so the count stops at 0. */
function pairWithPicks(commander: string, partner: string, picks: number): string {
  const slots = Math.max(0, deckBodySize(true) - picks);
  return picks === 1 ? copy.withPicks.emptyPairOne(commander, partner, slots) : copy.withPicks.emptyPairMany(commander, partner, picks, slots);
}

/** The picks' tile and the gap beside it, in px: `grid-cols` below repeats them. */
const TILE = 64;
const GAP = 8;
/** How many tiles a phone's row holds, for the first paint; the row is measured after it. */
const PHONE_TILES = 4;

/** How many picks one full row holds at the list's own width. */
function useRowTiles() {
  const ref = useRef<HTMLUListElement>(null);
  const [tiles, setTiles] = useState(PHONE_TILES);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const read = () => { if (el.clientWidth > 0) setTiles(Math.max(1, Math.floor((el.clientWidth + GAP) / (TILE + GAP)))); };
    read();
    const watch = new ResizeObserver(read);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  return [ref, tiles] as const;
}

/** The picks as one full row, with the rest a press away: a row cut mid-card never said there were more. */
function PicksGrid({ picks }: { picks: SelectedPick[] }) {
  const [ref, tiles] = useRowTiles();
  const [all, setAll] = useState(false);
  const id = useId();
  return (
    <>
      <ul ref={ref} id={id} className={`m-0 grid list-none grid-cols-[repeat(auto-fill,64px)] gap-x-[8px] overflow-hidden p-0 ${all ? "gap-y-[12px]" : "auto-rows-[0px] grid-rows-[auto]"}`}>
        {picks.map((p, i) => (
          // A clipped tile is not read out either: the press below says there are more.
          <li key={p.oracleId} aria-hidden={!all && i >= tiles ? true : undefined} className="flex w-[64px] flex-none flex-col gap-[4px]">
            {p.imageUri
              // eslint-disable-next-line @next/next/no-img-element -- a card face from the catalog's own CDN, as the deck rows draw it
              ? <img src={p.imageUri} alt="" loading="lazy" className="block aspect-[63/88] w-[64px] rounded-[4px] bg-[color:var(--elevated)] object-cover" />
              : <span aria-hidden className="block aspect-[63/88] w-[64px] rounded-[4px] bg-[color:var(--elevated)]" />}
            <span className="line-clamp-2 font-mono text-[9.5px] leading-[1.35] text-[color:var(--fg-muted)]">{p.name}</span>
            {!p.owned && <span className="font-mono text-[9.5px] text-[color:var(--warning)]">{copy.picks.buy}</span>}
            {/* An owned pick draws its capacity chip, the one every card list draws (commander page R2, C4): none free, short N,
                in a draft. Count only: a card can sit in several decks, and card details says which. */}
            {drawsMarker(p) && (
              <AvailabilityMarker availability={p.availability} nameless spoken={false} seam="var(--surface)" className="flex-none font-mono text-[9.5px]" />
            )}
          </li>
        ))}
      </ul>
      {picks.length > tiles && (
        <button type="button" aria-expanded={all} aria-controls={id} onClick={() => setAll(!all)}
          className="relative mt-[10px] cursor-pointer rounded-[3px] border-0 bg-transparent p-0 font-sans text-[12.5px] text-[color:var(--accent-text)] underline underline-offset-2 after:absolute after:-inset-x-[8px] after:-inset-y-[12px] after:content-['']">
          {all ? strategyIdeasCopy.showFewer : strategyIdeasCopy.showAll(picks.length)}
        </button>
      )}
    </>
  );
}

export function BuildChoice({ value, onChange, commander, partner, picks, commanderHref, strategyName = null, disabled, guided = null }: {
  value: CreateBuildKind;
  onChange: (kind: CreateBuildKind) => void;
  guided?: GuidedChoice | null;
  /** The commander's short name, for the rows' lines. */
  commander: string;
  /** The partner's short name when two commanders lead the deck (New deck's pair); the empty row then counts 98. */
  partner?: string;
  /** The synergy picks carried from the commander page (?select=), drawn so the reader sees they came along. */
  picks: SelectedPick[];
  /** The commander's page, where the picks are changed; null draws no link. */
  commanderHref: string | null;
  /** The strategy the picks belong to, when the commander page carried one. */
  strategyName?: string | null;
  disabled?: boolean;
}) {
  const n = picks.length;
  const strategy = n > 0 ? strategyName : null;
  const s = copy.withStrategy;
  const slots = Math.max(0, deckBodySize(partner !== undefined) - n);
  const g = copy.guided;
  // The row's cost and words follow the run it would start: v2 drafts the 99 at 3 credits, v1 sharpens at 2.
  const gc = guided?.v2 ? g.v2 : g;
  // Per instance, so the list keeps unique ids and a radio name of its own wherever it mounts (the commander page,
  // New deck's Selected box, New deck's phone sheet).
  const uid = useId();
  const [example, setExample] = useState(false);
  const hydrated = useHydrated();
  /** Why no credits can start it. A day is the reader's own, so it waits for hydration. */
  const shortLine = (c: GuidedChoice) => {
    if (c.hold === "split") return gc.shortSplit(c.most ?? 0);
    if (!c.payments && !c.weekly) return gc.shortOff(c.have);
    return `${gc.shortMore(c.have)}${hydrated && c.refillAt ? g.shortRefill(localDay(c.refillAt)) : ""}`;
  };
  const reading = guided !== null && guided.state === "reading";
  const guidedOff = guided !== null && guided.state !== "ready" && !reading;
  const guidedReason = guided === null ? null
    : guided.state === "none" ? g.none
    : guided.state === "short" ? creditsCopy.withMore(shortLine(guided), guided.payments)
    : null;
  // N1: the welcome lot pays for it. Said on the row, never picked for the player: spending credits stays their press.
  const welcomeLine = guided !== null && guided.state === "ready" && guided.welcomeLeft > 0 ? guided.welcomeLeft : null;
  const rows: { kind: CreateBuildKind; name: string; cost: string; line: string; off?: boolean; busy?: boolean; reason?: string | null; welcome?: number | null }[] = [
    { kind: "free", name: copy.free.name, cost: copy.free.cost, line: strategy ? s.free(n) : n > 0 ? copy.withPicks.free(n) : copy.free.line },
    ...(guided === null ? [] : [{ kind: "guided" as const, name: g.name, cost: gc.cost, line: `${strategy && guided.v2 ? s.guided(n) : gc.line} ${gc.back}`, off: guidedOff, busy: reading, reason: guidedReason, welcome: welcomeLine }]),
    { kind: "empty", name: copy.empty.name, cost: copy.empty.cost, line: strategy ? (partner ? s.emptyPair(commander, partner, n, slots) : s.empty(commander, n, slots)) : n > 0 ? (partner ? pairWithPicks(commander, partner, n) : copy.withPicks.empty(commander, n)) : partner ? copy.empty.pair(commander, partner) : copy.empty.line(commander) },
  ];
  return (
    <div className="mb-[24px] md:mb-[28px]">
      {n > 0 && (
        <div data-testid="build-picks" className="mb-[16px] rounded-[10px] border border-solid border-[color:var(--border)] bg-[color:var(--surface)] p-[12px]">
          <div className="mb-[10px] flex items-baseline gap-[8px]">
            <span className="whitespace-nowrap font-mono text-[10px] uppercase tracking-[0.14em] text-[color:var(--fg-faint)]">{strategy ? s.label : copy.picks.label(n)}</span>
            {commanderHref && (
              <Link href={commanderHref} aria-label={copy.picks.changeLabel(commander)} className="ml-auto font-mono text-[11px] text-[color:var(--accent-text)]">{copy.picks.change}<PendingReporter href={commanderHref} /></Link>
            )}
          </div>
          {strategy && <p className="m-0 mb-[10px] text-[15px] font-semibold leading-[1.35] text-[color:var(--fg)]">{strategy}</p>}
          <PicksGrid picks={picks} />
          <p className="mb-0 mt-[8px] text-[12px] leading-[1.5] text-[color:var(--fg-body)]">{copy.picks.kept}</p>
        </div>
      )}
      <div role="radiogroup" aria-labelledby={`${uid}-label`} className="flex flex-col gap-[8px]">
        <p id={`${uid}-label`} className="mb-[0px] font-mono text-[10px] uppercase tracking-[0.14em] text-[color:var(--fg-faint)]">{copy.label}</p>
        {rows.map((r) => {
          const on = r.kind === value && !r.off && !r.busy;
          const reasonId = r.reason ? `${uid}-${r.kind}-reason` : undefined;
          return (
            <label
              key={r.kind}
              className={`${BUSY_HOST} flex w-full ${r.off ? "cursor-not-allowed" : r.busy ? "cursor-progress" : "cursor-pointer"} gap-[12px] rounded-[10px] border border-solid p-[12px] text-left has-[input:focus-visible]:outline has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-[color:var(--accent)] ${
                on ? "border-[color:var(--accent)] bg-[color:color-mix(in_oklab,var(--accent)_10%,var(--surface))]" : "border-[color:var(--border)] bg-[color:var(--surface)]"
              }`}
            >
              <input
                type="radio"
                name={`${uid}-build-kind`}
                value={r.kind}
                checked={on}
                disabled={disabled || r.off}
                // Waiting is never native `disabled` (K1): the row keeps its look and the click is guarded here.
                aria-busy={r.busy || undefined}
                aria-disabled={r.busy || undefined}
                aria-describedby={reasonId}
                onChange={() => { if (!r.busy) onChange(r.kind); }}
                className="sr-only"
              />
              <span aria-hidden className="flex h-[32px] w-[32px] flex-none items-center justify-center rounded-full bg-[color:var(--elevated)] text-[color:var(--accent-text)]">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">{ICONS[r.kind]}</svg>
              </span>
              <span className="flex min-w-0 flex-1 flex-col gap-[4px]">
                <span className="flex items-baseline gap-[8px]">
                  <span className="font-sans text-[14px] font-semibold text-[color:var(--fg)]">{r.name}</span>
                  <span className="ml-auto font-mono text-[10.5px] text-[color:var(--fg-faint)]">{r.cost}</span>
                </span>
                <span className="text-[12.5px] leading-[1.5] text-[color:var(--fg-body)]">{r.line}</span>
                {r.welcome != null && (
                  <span className="flex items-start gap-[6px] font-mono text-[11px] leading-[1.5] text-[color:var(--accent-text)]">
                    <WelcomeMark /><span>{g.welcome} <span className="whitespace-nowrap">{g.welcomeLeft(r.welcome)}</span></span>
                  </span>
                )}
                {r.kind === "guided" && guided?.v2 && (
                  // Its own press inside the row (a button in a label never presses the label's input): it never picks the row, and it
                  // works while the row is off. The example is a drafted build, so a v1 row has none.
                  <button type="button" onClick={() => setExample(true)}
                    className="relative mt-[2px] cursor-pointer self-start rounded-[3px] border-0 bg-transparent p-0 font-sans text-[12.5px] font-semibold leading-[1.5] text-[color:var(--fg)] underline decoration-[color-mix(in_srgb,var(--accent)_55%,transparent)] underline-offset-[3px] hover:decoration-[color:var(--fg)] after:absolute after:-inset-x-[8px] after:-inset-y-[12px] after:content-['']">
                    {g.example}
                  </button>
                )}
                {r.reason && (
                  // Runs under the radio too (its 18px and the 12px gap), so the split line keeps to one line on a phone.
                  <span id={reasonId} className="-mr-[30px] whitespace-pre-line font-mono text-[11px] leading-[1.5]" style={{ color: "var(--warning)" }}><CreditsText text={r.reason} /></span>
                )}
              </span>
              <span aria-hidden className="mt-[2px] flex h-[18px] w-[18px] flex-none items-center justify-center rounded-full border border-solid" style={{ borderColor: on ? "var(--accent)" : "var(--border-strong)" }}>
                {on && <span className="h-[10px] w-[10px] rounded-full" style={{ background: "var(--accent)" }} />}
              </span>
              <BusyEdge busy={Boolean(r.busy)} />
            </label>
          );
        })}
      </div>
      {example && <ExampleBuildDialog onClose={() => setExample(false)} />}
    </div>
  );
}
