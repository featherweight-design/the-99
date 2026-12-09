"use client";
// Settings' Spares section (menu and Home handoff, `Settings.dc.html`; README item 10; plan PR 3, G3): the threshold
// stepper (1 to 9, saved as it changes), Who sees them (each friend who sees the spares and how, every row a pointer to
// the friend's page where the share is changed, never a copy of the switch; Social R3 addendum W1 to W4), and Kept back: a search over the reader's own spare cards, and the kept cards as the shipped collection
// row (`CollectionRowCells`) with a ✕ to let each go.
//
// The page reads; this holds what a press changed until the server's redraw lands (every write revalidates
// `/settings`). A write that fails puts the value back and says so in the shared social toast, as `/friends` does.

import { captureClientError } from "../../lib/sentry/capture-client";
import { BandText } from "../decks/deck-box";
import Link from "next/link";
import { Fragment, useCallback, useEffect, useId, useRef, useState } from "react";
import type { BrowseListCard } from "../../lib/collection/browse";
import { printedNameOf } from "../../lib/collection/browse";
import { settingsCopy } from "../../lib/copy/settings";
import { PersonName, PersonText, personAttrs, personText } from "../../lib/person-name";
import { friendShareCopy } from "../../lib/copy/friend-share";
import type { WhoSees, WhoSeesFriend } from "../../lib/social/spares";
import { held } from "../ui/pending-mark";
import { Face } from "../social/face";
import { SPARE_MIN_HIGH, SPARE_MIN_LOW } from "../../lib/social/spare-rules";
import type { SpareSearchHit } from "../../lib/social/spare-settings";
import { keepCardAction, releaseCardAction, searchSpareCardsAction, setSpareMinAction } from "../../app/settings/actions";
import { collectionRowSpoken } from "../collection/rows-view";
import { CardFactMark } from "../cards/card-fact-mark";
import { FactTooltip } from "../cards/fact-tooltip";
import { ArtLayer } from "../ui/art-layer";
import { CostPips } from "../ui/cost-pips";
import { CollectionMarkKey } from "../collection/collection-mark-key";
import { SECTION_HEAD } from "../social/friends-list";
import { SocialToast, type SocialToastState } from "../social/social-toast";
import { SearchField } from "../ui/text-field";
import { PendingReporter } from "../shell/pending-reporter";

const c = settingsCopy.spares;
const w = friendShareCopy.whoSees;

/** A read starts this long after the last key, and only from this many characters (as card search's). */
const SEARCH_DEBOUNCE_MS = 150;
const SEARCH_MIN_CHARS = 2;

export function SparesSection({ spareMin, whoSees, kept }: { spareMin: number; whoSees: WhoSees; kept: BrowseListCard[] }) {
  const [toast, setToast] = useState<SocialToastState | null>(null);
  const toastSeq = useRef(0);
  // Stable, so the search's effect does not re-run (and re-ask) on every redraw of the section.
  const fail = useCallback(() => setToast({ id: ++toastSeq.current, text: c.failed }), []);

  // The stepper's value, held from the press until the redraw carries it; a fresh server value always wins. One save
  // at a time: both buttons wait while a save is in flight, so no older answer can land over a newer press.
  const [min, setMin] = useState(spareMin);
  const [servedMin, setServedMin] = useState(spareMin);
  const [saving, setSaving] = useState(false);
  // The last value known to be STORED (the server's, or a save that succeeded): a failure rolls back to this.
  const confirmedMin = useRef(spareMin);
  if (servedMin !== spareMin) {
    setServedMin(spareMin);
    setMin(spareMin);
  }
  useEffect(() => {
    confirmedMin.current = spareMin;
  }, [spareMin]);
  async function step(next: number) {
    if (saving || next < SPARE_MIN_LOW || next > SPARE_MIN_HIGH) return;
    setSaving(true);
    setMin(next);
    try {
      const r = await setSpareMinAction(next);
      if (r.ok) confirmedMin.current = next;
      else {
        setMin(confirmedMin.current);
        fail();
      }
    } catch (e) {
      captureClientError("settings.spares-min", e);
      setMin(confirmedMin.current);
      fail();
    } finally {
      setSaving(false);
    }
  }

  // Released rows leave at once; a failure brings them back. Every redraw from the server retires the set.
  const [released, setReleased] = useState<ReadonlySet<string>>(() => new Set());
  const [servedKept, setServedKept] = useState(kept);
  if (servedKept !== kept) {
    setServedKept(kept);
    setReleased(new Set());
  }
  async function release(oracleId: string) {
    setReleased((prev) => new Set(prev).add(oracleId));
    const back = () => setReleased((prev) => {
      const next = new Set(prev);
      next.delete(oracleId);
      return next;
    });
    try {
      const r = await releaseCardAction(oracleId);
      if (!r.ok) {
        back();
        fail();
      }
    } catch (e) {
      captureClientError("settings.spares-release", e);
      back();
      fail();
    }
  }
  const shown = kept.filter((k) => !released.has(k.oracleId));
  // The search re-asks when the server's kept set changes (a release or a keep lands), so a card let go shows up in it.
  const keptKey = kept.map((k) => k.oracleId).join(",");

  return (
    <section aria-labelledby="settings-spares" className="mt-[26px] md:mt-[34px]">
      <h2 id="settings-spares" className={SECTION_HEAD}><BandText text={c.head} /></h2>
      <p className="m-0 mt-[10px] text-[13px] leading-[1.55] text-[color:var(--fg-muted)]">{c.explain}</p>
      <div className="mt-[12px] flex flex-wrap items-center gap-[10px] text-[14px] leading-[1.5] text-[color:var(--fg)]">
        <span>{c.before}</span>
        <Stepper value={min} saving={saving} onStep={step} />
        <span>{c.after}</span>
      </div>
      <p className="m-0 mt-[6px] text-[13px] leading-[1.55] text-[color:var(--fg-muted)]">{c.alsoOffer}</p>
      <WhoSees who={whoSees} />
      <h3 className="m-0 mt-[24px] font-display text-[15px] font-semibold leading-[1.3] text-[color:var(--fg)]"><BandText text={c.keptHead(shown.length)} /></h3>
      <p className="m-0 mt-[6px] text-[13px] leading-[1.55] text-[color:var(--fg-muted)]">{c.keptExplain}</p>
      <KeepSearch keptKey={keptKey} onFail={fail} />
      {shown.length > 0 && (
        <>
        {/* 11.2: the key travels with the marks it decodes, so it is drawn only when a kept row carries one; rows that
            carry none (the usual case: a spare is rarely a game changer) get no key of eleven entries above them. */}
        {shown.some((k) => (k.facts?.length ?? 0) > 0) ? <CollectionMarkKey className="mt-[10px]" boxed={false} /> : null}
        {/* 11.2: one box of hairline rows, as Who sees them above, in place of four full collection rows. */}
        <ul className="m-0 mt-[10px] flex list-none flex-col overflow-hidden rounded-[10px] border border-solid border-[color:var(--border)] bg-[color:var(--surface-rail)] p-0">
          {shown.map((card) => (
            <li key={card.oracleId} className="[&+li]:[border-top:1px_solid_var(--border)]">
              <KeptRow card={card} onRelease={() => release(card.oracleId)} />
            </li>
          ))}
        </ul>
        </>
      )}
      <SocialToast toast={toast} onDone={() => setToast(null)} />
    </section>
  );
}

/** The board's `.stepper`: − value +, 44px tall on the phone, 36px from `md`. Saves as it changes, one save at a time. */
function Stepper({ value, saving, onStep }: { value: number; saving: boolean; onStep: (next: number) => void }) {
  const button =
    "flex h-full w-[44px] cursor-pointer items-center justify-center border-0 bg-transparent p-0 font-sans text-[18px] text-[color:var(--fg-body)] disabled:cursor-default disabled:text-[color:var(--fg-locked)]";
  return (
    <span
      role="group"
      aria-label={c.stepperLabel}
      className="inline-flex h-[44px] items-center overflow-hidden rounded-[10px] border border-solid border-[color:var(--border-strong)] md:h-[36px]"
    >
      <button type="button" aria-label={c.fewer} disabled={value <= SPARE_MIN_LOW} {...held(saving)} onClick={() => onStep(value - 1)} className={button}>
        −
      </button>
      <output
        aria-live="polite"
        className="flex h-full min-w-[40px] items-center justify-center font-mono text-[15px] font-semibold text-[color:var(--fg)] [border-left:1px_solid_var(--border-strong)] [border-right:1px_solid_var(--border-strong)]"
      >
        {value}
      </output>
      <button type="button" aria-label={c.more} disabled={value >= SPARE_MIN_HIGH} {...held(saving)} onClick={() => onStep(value + 1)} className={button}>
        +
      </button>
    </span>
  );
}

/** Past this many rows the box collapses to `WHO_SEES_COLLAPSED` with a Show all foot (W3; the board draws 8 of 24). */
const WHO_SEES_MAX = 9;
const WHO_SEES_COLLAPSED = 8;

type WhoRow = { kind: "ask" | "direct" | "pods"; friend: WhoSeesFriend; days?: number };

/**
 * Who sees them (W1 to W4): every friend who sees the reader's spares, how, and any open ask, each row a link to the
 * friend's page where the share is changed. Pointers only: nothing here switches a share. Nobody: one box saying how.
 */
function WhoSees({ who }: { who: WhoSees }) {
  const [all, setAll] = useState(false);
  const rows: WhoRow[] = [
    ...who.asks.map((friend) => ({ kind: "ask" as const, friend, days: friend.days })),
    ...who.direct.map((friend) => ({ kind: "direct" as const, friend })),
    ...who.throughPods.map((friend) => ({ kind: "pods" as const, friend })),
  ];
  const seers = who.direct.length + who.throughPods.length;
  const count = w.count(who.direct.length, who.throughPods.length, who.pods);
  const collapses = rows.length > WHO_SEES_MAX;
  const shown = collapses && !all ? rows.slice(0, WHO_SEES_COLLAPSED) : rows;
  // W1 pads the link 4px either side on the line under the box; W4's sits flush in the box.
  const friendsLink = (pad: string) => (
    <Link
      href="/friends"
      aria-label={w.friendsAria}
      className={`inline-flex min-h-[44px] items-center whitespace-nowrap ${pad} font-sans text-[13.5px] font-medium leading-none text-[color:var(--accent-text)] no-underline hover:text-[color:var(--accent-hover)]`}
    >
      {w.friends} ›
      <PendingReporter href="/friends" />
    </Link>
  );

  return (
    <div data-who-sees>
      <h3 className="m-0 mt-[24px] font-display text-[15px] font-semibold leading-[1.3] text-[color:var(--fg)]">{w.head}</h3>
      {count !== null && (
        <p data-who-sees-count className="m-0 mt-[6px] text-[13px] leading-[1.55] text-[color:var(--fg-muted)]"><PersonText text={count} /></p>
      )}
      {rows.length === 0 ? (
        <div data-who-sees-none className="mt-[10px] rounded-[10px] border border-solid border-[color:var(--border)] bg-[color:var(--surface-rail)] p-[14px]">
          <p className="m-0 text-[13.5px] font-medium leading-[1.5] text-[color:var(--fg)]">{w.noneTitle}</p>
          <p className="m-0 mt-[4px] text-[13px] leading-[1.55] text-[color:var(--fg-muted)]">{w.noneBody}</p>
          <div className="flex">{friendsLink("p-0")}</div>
        </div>
      ) : (
        <>
          <div className="mt-[10px] overflow-hidden rounded-[10px] border border-solid border-[color:var(--border)] bg-[color:var(--surface-rail)]">
            {shown.map((row, i) => {
              const prev = shown[i - 1];
              const band = row.kind !== "ask" && prev?.kind !== row.kind;
              return (
                <Fragment key={`${row.kind}:${row.friend.publicId}`}>
                  {band && (
                    <div
                      data-who-sees-band={row.kind}
                      className={`px-[12px] pb-[7px] pt-[9px] font-mono text-[9.5px] font-medium uppercase leading-[1.2] tracking-[0.12em] text-[color:var(--fg-faint)] bg-[color:var(--surface-sunken)] ${i === 0 ? "" : "[border-top:1px_solid_var(--border)]"}`}
                    >
                      {row.kind === "direct" ? w.bandDirect(who.direct.length) : w.bandPods(who.throughPods.length)}
                    </div>
                  )}
                  <WhoSeesRow row={row} divided={i > 0 && !band} />
                </Fragment>
              );
            })}
            {collapses && (
              <button
                type="button"
                aria-expanded={all}
                onClick={() => setAll((v) => !v)}
                className="flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-[6px] border-x-0 border-b-0 bg-transparent p-0 font-sans text-[13px] font-medium leading-none text-[color:var(--fg)] [border-top:1px_solid_var(--border)]"
              >
                {all ? w.showFewer : w.showAll(seers || rows.length)}
                <span aria-hidden className="text-[11px] text-[color:var(--fg-faint)]">{all ? "▴" : "▾"}</span>
              </button>
            )}
          </div>
          <div className="mt-[6px] flex items-center justify-between gap-[10px]">
            <p className="m-0 text-[13px] leading-[1.55] text-[color:var(--fg-muted)]">{w.foot}</p>
            {friendsLink("px-[4px]")}
          </div>
        </>
      )}
    </div>
  );
}

/** One friend: face, name, how they see the spares (or the open ask, in accent), and a chevron to their page. */
function WhoSeesRow({ row, divided }: { row: WhoRow; divided: boolean }) {
  const { friend } = row;
  const href = `/friends/${friend.publicId}`;
  const line = row.kind === "ask" ? w.asked(friendShareCopy.box.ago(row.days ?? 0)) : w.line(friend.direct, friend.pods);
  return (
    <Link
      href={href}
      data-who-sees-row={row.kind}
      {...personAttrs(
        { "aria-label": personText`${friend.displayName}, ${line}` },
        `flex min-h-[52px] items-center gap-[12px] py-0 pl-[12px] pr-[6px] no-underline ${divided ? "[border-top:1px_solid_var(--border)]" : ""}`,
      )}
    >
      <Face name={friend.displayName} commander={friend.commander} size={30} />
      <span className="flex min-w-0 flex-1 flex-col gap-[2px]">
        <span className="font-sans text-[14px] font-medium leading-[1.3] text-[color:var(--fg)]"><PersonName n={friend.displayName} /></span>
        <span className={`flex items-center gap-[6px] font-mono text-[11px] leading-[1.4] ${row.kind === "ask" ? "text-[color:var(--accent-text)]" : "text-[color:var(--fg-muted)]"}`}>
          {row.kind === "ask" && <span aria-hidden className="inline-block h-[6px] w-[6px] flex-none rotate-45 bg-[color:var(--accent)]" />}
          <span className="min-w-0"><PersonText text={line} /></span>
        </span>
      </span>
      <span aria-hidden className="flex w-[32px] flex-none justify-center font-sans text-[16px] leading-none text-[color:var(--fg-faint)]">›</span>
      <PendingReporter href={href} />
    </Link>
  );
}

/** Keep a card back (`.kpf`): a search over the reader's own spare cards; a press keeps the card back. */
function KeepSearch({ keptKey, onFail }: { keptKey: string; onFail: () => void }) {
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<{ for: string; items: SpareSearchHit[] } | null>(null);
  const [keeping, setKeeping] = useState<string | null>(null);
  const trimmed = query.trim();
  const active = trimmed.length >= SEARCH_MIN_CHARS;
  useEffect(() => {
    if (!active) return;
    let live = true;
    const timer = setTimeout(async () => {
      try {
        const r = await searchSpareCardsAction(trimmed);
        if (live) setHits({ for: trimmed, items: r.hits });
      } catch (e) {
        if (!live) return;
        captureClientError("settings.spares-search", e);
        onFail();
      }
    }, SEARCH_DEBOUNCE_MS);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [trimmed, active, keptKey, onFail]);

  async function keep(hit: SpareSearchHit) {
    if (keeping) return;
    setKeeping(hit.oracleId);
    try {
      const r = await keepCardAction(hit.oracleId);
      if (r.ok) {
        setQuery("");
        setHits(null);
      } else onFail();
    } catch (e) {
      captureClientError("settings.spares-keep", e);
      onFail();
    } finally {
      setKeeping(null);
    }
  }

  const shown = active && hits?.for === trimmed ? hits.items : null;
  return (
    <div className="mt-[12px]">
      <SearchField
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onClear={() => setQuery("")}
        placeholder={c.search}
        aria-label={c.searchLabel}
        maxLength={100}
        containerClassName="h-[44px] rounded-[10px] bg-transparent md:h-[40px]"
        className="text-[16px] [@media(pointer:fine)]:text-[14.5px]"
      />
      <div aria-live="polite">
        {shown && shown.length === 0 && (
          <p className="m-0 mt-[8px] text-[13px] text-[color:var(--fg-muted)]">{c.noMatch}</p>
        )}
        {shown && shown.length > 0 && (
          <ul className="m-0 mt-[6px] flex list-none flex-col gap-[4px] p-0">
            {shown.map((hit) => (
              <li key={hit.oracleId}>
                <button
                  type="button"
                  aria-label={c.keepAria(hit.name, hit.spare)}
                  aria-busy={keeping === hit.oracleId || undefined}
                  onClick={() => keep(hit)}
                  className="flex min-h-[44px] w-full cursor-pointer items-center justify-between gap-[10px] rounded-[10px] border border-solid border-[color:var(--border)] bg-[color:var(--surface)] px-[12px] text-left hover:border-[color:var(--border-strong)]"
                >
                  <span className="min-w-0 truncate text-[14px] font-semibold text-[color:var(--fg)]">{hit.name}</span>
                  <span className="shrink-0 font-mono text-[11px] text-[color:var(--fg-faint)]">{c.hitSpare(hit.spare)}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

/**
 * A kept card, 11.2: the one-line row (card at card shape, count, name, cost, set) at 44px, with the ✕ to let it go.
 * The full collection row's type and rarity columns said nothing a kept-back list needs, and drew each card 52px tall.
 */
function KeptRow({ card, onRelease }: { card: BrowseListCard; onRelease: () => void }) {
  const describedBy = useId();
  return (
    <div className="flex min-h-[52px] items-center gap-[12px] pl-[12px] pr-[2px] md:min-h-[44px]">
      <span aria-hidden className="relative h-[34px] w-[24px] flex-none overflow-hidden rounded-[3px] [border:1px_solid_var(--border-strong)]" style={{ background: "var(--surface-raised)" }}>
        {card.imageUri ? <ArtLayer src={card.imageUri} /> : null}
      </span>
      <span className="w-[26px] flex-none font-mono text-[12px] text-[color:var(--accent-text)]">{"×"}{card.quantity}</span>
      <span className="min-w-0 flex-1 truncate text-[14px] font-medium text-[color:var(--fg)]">{printedNameOf(card)}</span>
      {/* The standing facts, silent: the spoken row text below carries them once. */}
      {(card.facts ?? []).map((fact) => (
        <FactTooltip key={fact} fact={fact}>
          <CardFactMark fact={fact} silent />
        </FactTooltip>
      ))}
      {card.manaCost ? <CostPips cost={card.manaCost} /> : null}
      <span className="hidden w-[40px] flex-none text-right font-mono text-[10.5px] uppercase text-[color:var(--fg-faint)] md:inline">{card.primarySetCode}</span>
      <button
        type="button"
        aria-label={c.releaseAria(printedNameOf(card))}
        aria-describedby={describedBy}
        onClick={onRelease}
        className="flex h-[44px] w-[44px] flex-none cursor-pointer items-center justify-center border-0 bg-transparent p-0 text-[13px] text-[color:var(--fg-muted)] hover:text-[color:var(--fg)]"
      >
        ✕
      </button>
      <span id={describedBy} className="sr-only">{collectionRowSpoken(card)}</span>
    </div>
  );
}
