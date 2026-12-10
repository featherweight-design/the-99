"use client";

// Stats on /decks (decks stats R1; was handoff `design_handoff_the99_lineup`, R2): every deck side by side, in the deck
// Stats tab's cards (`Shell`), every card open, no folds (L-S1). Deck by deck leads at full width; below it two columns
// from md, as the deck tab draws its six (L-S2). The shelves, search and tile filters leave; a folder never scopes Stats (ruling 3).
// The filter has two positions, held for this visit: `All decks` (brews included) and `Finished only`, which
// leaves brews out of every chart.

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { decksStatsCopy } from "../../../lib/copy/decks-stats";
import { defaultChosen } from "../../../lib/lineup/among";
import { recency, scoped, spread } from "../../../lib/lineup/figures";
import type { LineupData, LineupFilter } from "../../../lib/lineup/types";
import { CardDetailProvider } from "../../cards/card-detail-provider";
import { AmongBody } from "./among-card";
import { SharedBody } from "./shared-card";
import { CollectionBody, type WantedPick } from "./collection-card";
import { collectionScope, wantedRows } from "../../../lib/lineup/collection";
import { Shell } from "../deck-stats-shell";
import { DeckTableBody, DeckTableFoot } from "./deck-table-card";
import { useStoreInfo } from "../../stores/store-provider";
import { RecencyBody, RecencyFoot } from "./recency-card";
import { BracketsBody, ColorsBody } from "./spread-card";
import { viewPanelId, viewTabId } from "./stats-view-switch";
import { SegmentedSwitch } from "../../ui/segmented-switch";

const copy = decksStatsCopy;

const FILTERS = ["all", "finished"] as const;

/** One tab stop, arrows move the selection (the radiogroup contract). Drawn twice, for the two widths, so
 *  each copy's ids carry its width. Full width at phone, the two segments sharing it. */
function Filter({ filter, onFilter, phone }: { filter: LineupFilter; onFilter: (f: LineupFilter) => void; phone: boolean }) {
  return (
    <SegmentedSwitch
      kind="radio"
      size="compact"
      ariaLabel={copy.filter.aria}
      value={filter}
      onChange={onFilter}
      fill={phone}
      ids={{ tab: (f) => `stats-filter-${phone ? "phone" : "wide"}-${f}` }}
      segments={FILTERS.map((f) => ({
        value: f,
        label: f === "all" ? copy.filter.all : copy.filter.finished,
        data: { "data-stats-filter": f },
      }))}
    />
  );
}

export function LineupView({ data, now, foldServer, viewSwitch, amongDeck = null }: {
  data: LineupData;
  /** The server's clock, ISO: every "N days ago" is measured against it. */
  now: string;
  /** The fold memory the page read from its cookie, so the server draws the cards this browser keeps open. */
  foldServer: string | null;
  viewSwitch: ReactNode;
  /** A tile's `See it among your decks`: the deck This deck among yours opens on, with that card open and focused. */
  amongDeck?: string | null;
}) {
  const [filter, setFilter] = useState<LineupFilter>("all");
  void foldServer; // The fold cookie retires with the folds (L-S1).
  const store = useStoreInfo();
  const decks = useMemo(() => scoped(data.decks, filter), [data.decks, filter]);
  const brews = data.decks.filter((d) => d.brew).length;
  const one = data.decks.length === 1;
  // `1 deck` is the All decks shorthand only: Finished only always counts what it kept, which can be none.
  const scope = filter === "finished" ? copy.filter.scopeFinished(decks.length, brews) : one ? copy.filter.one : copy.filter.scopeAll(decks.length, brews);
  const rec = useMemo(() => recency(decks, now), [decks, now]);
  const spr = useMemo(() => spread(decks), [decks]);
  // The deck This deck among yours compares, and that Worth and Jobs mark: the reader's pick while it is in
  // scope, else the one played most recently (a brew picked, then left out by Finished only, falls back).
  const [picked, setPicked] = useState<string | null>(amongDeck);
  // Held here, not in the card's body, so the folded summary counts what the select and the cut last showed.
  const [wantedPick, setWantedPick] = useState<WantedPick>({ deckId: null, cut: 40 });
  const chosen = decks.find((d) => d.id === picked) ?? defaultChosen(decks);
  // The build cards compare decks, so they need two with figures (T1: one deck draws none of them).
  const built = decks.filter((d) => d.build);
  const comparing = built.length >= 2 && chosen?.build ? chosen : null;
  // Arriving from a tile: open This deck among yours and put focus on its head, since the tile's menu that had
  // focus has gone with Tiles. Once per arrival (a later fold of that card is the reader's own). With no card to
  // compare in (one deck, or no build figures), nothing is opened or remembered and focus goes to the first head.
  const arrived = useRef<string | null>(null);
  const canCompare = comparing !== null;
  // Arriving from a tile's `See it among your decks`: This deck among yours scrolls into view with its select focused.
  useEffect(() => {
    if (!amongDeck || arrived.current === amongDeck) return;
    arrived.current = amongDeck;
    const el = document.querySelector<HTMLElement>(canCompare ? '[data-stats-card="among"] select' : '[data-stats-card="decks"]');
    el?.scrollIntoView({ block: "start" });
    el?.focus({ preventScroll: true });
  }, [amongDeck, canCompare]);
  const scopeLine = <span data-stats-scope className="font-mono text-[11px] text-[color:var(--fg-muted)]">{scope}</span>;

  const priced = data.pricesAsOf ? copy.worth.caption(store, copy.worth.age((Date.parse(now) - Date.parse(data.pricesAsOf)) / 60_000)) : null;
  const last = (
    <Shell id="recency" title={copy.recency.title} denom={copy.recency.denom(rec.lanes.length, decks.length)} foot={rec.axis ? <RecencyFoot /> : null}>
      <RecencyBody r={rec} total={decks.length} />
    </Shell>
  );
  const brackets = (
    <Shell id="brackets" title={copy.spread.title} denom={copy.spread.denom(spr.analyzed, decks.length)}>
      <BracketsBody s={spr} />
    </Shell>
  );
  const colors = (
    <Shell id="colors" title={copy.spread.colorsTitle} denom={copy.spread.colorsDenom(decks.length)}>
      <ColorsBody s={spr} decks={decks} />
    </Shell>
  );
  const shared = data.shared ? (
    <Shell id="shared" title={copy.shared.title} denom={decks.length === 1 ? copy.filter.one : copy.shared.denom(decks.length, filter === "finished" ? data.cardCounts.finished : data.cardCounts.all)}>
      <SharedBody shared={data.shared} decks={decks} />
    </Shell>
  ) : null;
  const collection = data.collection ? (() => {
    const c = data.collection;
    // Dated by the collection's own price read, not the decks', which ran first.
    const age = c.asOf ? copy.worth.age((Date.parse(now) - Date.parse(c.asOf)) / 60_000) : null;
    return (
      <Shell id="collection" title={copy.collection.title} denom={copy.collection.denom(c.copies, c.cards)}>
        <CollectionBody c={c} decks={decks} filter={filter} age={age} pick={wantedPick} onPick={setWantedPick} />
      </Shell>
    );
  })() : null;
  const among = comparing ? (
    <Shell id="among" title={copy.among.title} denom={copy.among.denom(decks.length)}>
      <AmongBody decks={decks} chosen={comparing} onChoose={setPicked} />
    </Shell>
  ) : null;

  return (
    // Every card name in Stats opens its card (handoff R1 call 11). The view takes the Tiles view's container and
    // gutters, the whole of `<main>` with 22px sides from md (Hugh, 2026-10-12).
    <CardDetailProvider>
    <div data-decks-stats className="flex min-h-0 w-full flex-auto flex-col">
      {/* The view row: the switch, then (from md) the filter and its scope line in the same row. Expand all retires with the folds. */}
      <div className="flex items-center gap-[8px] px-[16px] pt-[8px] pb-[10px] md:flex-wrap md:gap-[6px] md:border-t md:border-t-[color:var(--border)] md:px-[22px] md:py-[10px]">
        {viewSwitch}
        <span aria-hidden="true" className="mx-[6px] hidden h-[22px] w-[1px] flex-none bg-[var(--border-strong)] md:block" />
        <span className="hidden md:contents">
          <Filter filter={filter} onFilter={setFilter} phone={false} />
          {scopeLine}
        </span>
      </div>
      <div className="flex flex-col gap-[8px] px-[16px] pb-[12px] md:hidden">
        <Filter filter={filter} onFilter={setFilter} phone />
        {scopeLine}
      </div>

      <div role="tabpanel" id={viewPanelId("stats")} aria-labelledby={viewTabId("stats")} className="flex flex-col gap-[14px] px-[16px] pt-[4px] pb-[24px] md:border-t md:border-t-[color:var(--border)] md:px-[22px] md:pt-[16px]">
        {one ? <p className="order-first m-0 text-[13px] leading-[1.55] text-[color:var(--fg-body)] [text-wrap:pretty]">{copy.one}</p> : null}
        {/* R2 (Hugh): Last played back near the top. From md: Last played beside Brackets and Colors, then Deck by
            deck at full width, then the rest in two stacks. A phone reads one column in the `order` given (the rows and
            stacks are `contents` there). */}
        <div className="contents md:grid md:grid-cols-2 md:items-start md:gap-[14px]">
          <div className="order-1 min-w-0 md:order-none">{last}</div>
          <div className="contents md:flex md:min-w-0 md:flex-col md:gap-[14px]">
            <div className="order-3 min-w-0 md:order-none">{brackets}</div>
            <div className="order-4 min-w-0 md:order-none">{colors}</div>
          </div>
        </div>
        <div className="order-2 min-w-0 md:order-none">
          <Shell id="decks" title={copy.table.title} denom={copy.table.denom(decks.length)} foot={<DeckTableFoot priced={priced} />}>
            <DeckTableBody decks={decks} chosenId={comparing?.id ?? null} />
          </Shell>
        </div>
        <div className="contents md:grid md:grid-cols-2 md:items-start md:gap-[14px]">
          <div className="contents md:flex md:min-w-0 md:flex-col md:gap-[14px]">
            <div className="order-5 min-w-0 md:order-none">{shared}</div>
            <div className="order-6 min-w-0 md:order-none">{among}</div>
          </div>
          <div className="order-7 min-w-0 md:order-none">{collection}</div>
        </div>
      </div>
    </div>
    </CardDetailProvider>
  );
}
