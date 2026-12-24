"use client";
// Collection value over time (design handoff `design_handoff_the99_collection_value`, R1): the Value box at the top of
// Collection > History. What the collection is worth in the reader's store today, how that moved over the chosen range
// (split into price moves on cards held and cards added or taken away), a line drawn as the admin Costs trend draws
// its month (accent line, 12% wash, mono scale), dots on the days History lists below, and the cards that moved most.
// Reads `price_history` (PR #3900), which began on 2026-12-17, so the box has an early shape: day one is a figure
// alone, days two to six a short line with when tracking began, and the range switch only offers what the history spans.

import { useMemo, useRef, useState } from "react";
import { DeckBox, DeckBoxBand, DeckBoxFoot } from "../decks/deck-box";
import { SegmentedSwitch } from "../ui/segmented-switch";
import { collectionValueCopy as c, wholeDollars, type ValueRange } from "../../lib/copy/collection-value";
import { decksStatsCopy } from "../../lib/copy/decks-stats";
import type { StoreInfo } from "../../lib/stores/info";

import type { ValueMark, ValueMover, ValuePoint, ValueRangeRead as RangeRead } from "../../lib/collection/value-read";

export type { ValueMark, ValueMover, ValuePoint };
/** One range's read (`rangeRead`): its start and end days, the change and its split, and up to five movers. */
export type ValueRangeRead = RangeRead & { movers: ValueMover[] };
export type ValueBoxData =
  | { ok: false; store: StoreInfo }
  | {
      ok: true;
      store: StoreInfo;
      /** How long ago the store's prices were read (`3h ago`), pre-formatted on the server; null when unknown. */
      age: string | null;
      /** One point a day since tracking began, oldest first; the last is today. */
      series: ValuePoint[];
      /** Days History lists an entry on, inside the series: a dot on the line. */
      marks: ValueMark[];
      ranges: Partial<Record<ValueRange, ValueRangeRead>>;
      priced: number;
      copies: number;
    };

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const short = (day: string) => {
  const [, m, d] = day.split("-").map(Number);
  return `${MONTHS[m - 1]} ${d}`;
};
/**
 * The ranges the switch offers (V6): those the server could read, in order, and All once any fixed one is. No switch
 * until the history reaches back 30 days.
 */
export function offeredRanges(ranges: Partial<Record<ValueRange, unknown>>): ValueRange[] {
  const fixed = (["30", "90", "365"] as const).filter((r) => ranges[r] !== undefined);
  return fixed.length === 0 ? [] : [...fixed, "all"];
}

/** A round scale around the series: the low and high marks the chart draws between. */
function scale(values: number[]) {
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const span = Math.max(hi - lo, 2000);
  const step = [1000, 2500, 5000, 10000, 25000, 50000, 100000].find((s) => span / s <= 4) ?? 100000;
  const bottom = Math.floor((lo - span * 0.12) / step) * step;
  const top = Math.ceil((hi + span * 0.12) / step) * step;
  return { bottom: Math.max(0, bottom), top };
}

function Chart({ points, marks, hover: hoverFix }: { points: ValuePoint[]; marks: ValueMark[]; hover?: number }) {
  const [hover, setHover] = useState<number | null>(hoverFix ?? null);
  const box = useRef<HTMLDivElement>(null);
  const { bottom, top } = scale(points.map((p) => p.cents));
  const last = points.length - 1;
  const x = (i: number) => (last === 0 ? 1000 : (i / last) * 1000);
  const y = (v: number) => 200 - ((v - bottom) / (top - bottom)) * 200;
  const pts = points.map((p, i) => `${x(i).toFixed(1)},${y(p.cents).toFixed(1)}`).join(" ");
  const markAt = new Map(marks.map((m) => [m.day, m.kind]));
  const ticks = points.length <= 7 ? points.map((_, i) => i) : [0, Math.round(last / 3), Math.round((2 * last) / 3), last];
  const move = (clientX: number) => {
    const r = box.current?.getBoundingClientRect();
    if (!r) return;
    setHover(Math.max(0, Math.min(last, Math.round(((clientX - r.left) / r.width) * last))));
  };
  const hp = hover !== null ? points[hover] : null;
  return (
    <div className="flex flex-col gap-[6px]">
      <div aria-hidden className="flex justify-between font-mono text-[10.5px] text-[color:var(--fg-faint)]">
        <span>{wholeDollars(top)}</span>
        {hp ? <span className="text-[color:var(--fg-body)]">{c.chart.readout(hover === last ? c.chart.today : short(hp.day), hp.cents)}</span> : null}
      </div>
      <div
        ref={box}
        role="img"
        aria-label={c.chart.aria(short(points[0].day), points[0].cents, c.chart.today, points[last].cents)}
        onPointerMove={(e) => move(e.clientX)}
        onPointerDown={(e) => move(e.clientX)}
        onPointerLeave={(e) => e.pointerType === "mouse" && setHover(hoverFix ?? null)}
        className="relative h-[120px] touch-pan-y md:h-[150px]"
      >
        <svg viewBox="0 0 1000 200" preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible">
          <line x1="0" y1="200" x2="1000" y2="200" stroke="var(--border-strong)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
          <polygon points={`0,200 ${pts} 1000,200`} fill="var(--accent)" fillOpacity="0.12" />
          <polyline points={pts} fill="none" stroke="var(--accent)" strokeWidth="2.5" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        </svg>
        {hp ? <span className="absolute inset-y-0 w-px bg-[color:var(--border-dashed)]" style={{ left: `${x(hover!) / 10}%` }} /> : null}
        {points.map((p, i) => {
          const kind = markAt.get(p.day);
          const on = i === hover;
          if (!kind && !on && i !== last) return null;
          const ink = kind === "removed" ? "var(--danger)" : kind === "added" ? "var(--success)" : "var(--accent)";
          return (
            <span
              key={p.day}
              className="absolute size-[9px] -translate-x-1/2 -translate-y-1/2 rounded-full"
              style={{ left: `${x(i) / 10}%`, top: `${y(p.cents) / 2}%`, background: on || (!kind && i === last) ? ink : "var(--surface-inset)", border: `2px solid ${ink}` }}
            />
          );
        })}
      </div>
      <div aria-hidden className="relative h-[14px] font-mono text-[10px] text-[color:var(--fg-faint)]">
        <span className="absolute left-0">{wholeDollars(bottom)}</span>
      </div>
      <div aria-hidden className="relative -mt-[4px] h-[14px]">
        {ticks.map((i) => (
          <span
            key={i}
            className={`absolute whitespace-nowrap font-mono text-[10px] text-[color:var(--fg-faint)] ${i === 0 ? "" : i === last ? "-translate-x-full" : "-translate-x-1/2"}`}
            style={{ left: `${x(i) / 10}%` }}
          >
            {i === last ? c.chart.today : short(points[i].day)}
          </span>
        ))}
      </div>
    </div>
  );
}

function Movers({ movers }: { movers: ValueMover[] }) {
  return (
    <div className="flex flex-col">
      <p className="m-0 mb-[4px] font-mono text-[11px] uppercase tracking-[0.06em] text-[color:var(--fg-faint)]">{c.movers.head}</p>
      {movers.length === 0 ? (
        <p className="m-0 py-[6px] text-[13px] text-[color:var(--fg-muted)]">{c.movers.none}</p>
      ) : (
        <ul className="m-0 list-none p-0">
          {movers.map((m) => {
            const d = (m.toCents - m.fromCents) * m.copies;
            return (
              <li key={`${m.id}|${m.finish}`} className="flex min-h-[40px] items-center gap-[10px] border-b border-b-[color:var(--border)] py-[6px] last:border-b-0">
                <div className="min-w-0 flex-1">
                  <span className="block truncate text-[13.5px] text-[color:var(--fg)]">{m.name}</span>
                  <span className="block font-mono text-[11px] text-[color:var(--fg-faint)]">
                    {m.set}
                    {m.finish === "nonfoil" ? "" : ` · ${c.movers[m.finish]}`}
                    {m.copies > 1 ? ` · ${c.movers.copies(m.copies)}` : ""} · {c.movers.was(m.fromCents, m.toCents)}
                  </span>
                </div>
                <span className="flex-none font-mono text-[12.5px]" style={{ color: d > 0 ? "var(--success)" : "var(--critical-fg)" }}>
                  {/* A span's aria-label is not read, so the words ride as hidden text and the figure is hidden from them. */}
                  <span aria-hidden>{c.movers.delta(d)}</span>
                  <span className="sr-only">{d >= 0 ? c.movers.upAria(m.name, d) : c.movers.downAria(m.name, d)}</span>
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export function ValueBox({ data, initialRange, hover }: { data: ValueBoxData; initialRange?: ValueRange; hover?: number }) {
  const offered = data.ok ? offeredRanges(data.ranges) : [];
  const [picked, setRange] = useState<ValueRange>(initialRange && offered.includes(initialRange) ? initialRange : offered[0] ?? "all");
  // Re-checked on every render: new data can stop offering the range picked before it.
  const range: ValueRange = offered.includes(picked) ? picked : offered[0] ?? "all";
  const view = useMemo(() => {
    if (!data.ok) return null;
    const s = data.series;
    const r: ValueRange = offered.length === 0 ? "all" : range;
    const read = data.ranges[r];
    // The range's points start at its read's own start day, so the line, the change and the split agree.
    const from = read ? Math.max(0, s.findIndex((p) => p.day === read.from)) : 0;
    return { points: s.slice(from), read, since: r === "all" ? c.since(short(s[0].day)) : r === "365" ? c.overYear : c.overDays(r) };
  }, [data, range, offered.length]);
  const aside = <span className="font-sans text-[12.5px] font-normal text-[color:var(--fg-muted)]">{c.store(data.store.name)}</span>;
  if (!data.ok || !view) {
    return (
      <DeckBox id="value" aria-labelledby="collection-value" className="mt-0! md:mt-0!">
        <DeckBoxBand id="collection-value" title={c.band} aside={aside} />
        <p className="m-0 px-[14px] py-[14px] text-[13px] text-[color:var(--fg-muted)] md:px-[16px]">{c.failed}</p>
      </DeckBox>
    );
  }
  const { points, since, read } = view;
  const now = points[points.length - 1].cents;
  const start = points[0].cents;
  // A change under 50 cents prints as $0, so it is drawn as no change: never "$0 (−0.0%)" in red.
  const delta = Math.round((now - start) / 100) === 0 ? 0 : now - start;
  const pct = start === 0 ? null : (delta / start) * 100;
  const first = data.series.length === 1;
  const early = !first && data.series.length < 7;
  return (
    <DeckBox id="value" aria-labelledby="collection-value" className="mt-0! md:mt-0!">
      <DeckBoxBand id="collection-value" title={c.band} aside={aside} />
      <div className="flex flex-col gap-[14px] px-[14px] py-[14px] md:px-[16px] md:py-[16px]">
        <div className="flex flex-col gap-[10px] md:flex-row md:items-start md:justify-between">
          <div className="flex min-w-0 flex-col gap-[3px]">
            <p className="m-0 font-display text-[30px] font-bold leading-[1.15] text-[color:var(--fg)] md:text-[34px]">
              <span aria-hidden>{wholeDollars(now)}</span>
              <span className="sr-only">{c.figureAria(now)}</span>
            </p>
            {first ? null : (
              <p className="m-0 font-mono text-[12.5px]" style={{ color: delta > 0 ? "var(--success)" : delta < 0 ? "var(--critical-fg)" : "var(--fg-muted)" }}>
                {pct === null ? c.changeFromZero(delta, since) : c.change(delta, pct, since)}
              </p>
            )}
            {!first && read ? (
              <p className="m-0 text-[12.5px] leading-[1.5] text-[color:var(--fg-muted)]">
                {c.split.prices(read.split.prices)} · {c.split.cards(read.split.cards)}
              </p>
            ) : null}
          </div>
          {offered.length > 0 ? (
            <div className="self-start">
              <SegmentedSwitch kind="radio" size="compact" ariaLabel={c.rangeAria} value={range} onChange={setRange}
                segments={offered.map((r) => ({ value: r, label: c.ranges[r] }))} />
            </div>
          ) : null}
        </div>
        {first ? (
          <p className="m-0 text-[13px] leading-[1.55] text-[color:var(--fg-muted)]">{c.firstDay}</p>
        ) : (
          <Chart key={points[0].day /* a readout never carries over to another range's points */} points={points} marks={data.marks} hover={hover} />
        )}
        {!first && read ? <Movers movers={read.movers} /> : null}
      </div>
      <DeckBoxFoot>
        {!first ? (
          <span aria-hidden className="flex flex-wrap gap-[14px] font-mono text-[10.5px] text-[color:var(--fg-faint)]">
            <span className="inline-flex items-center gap-[6px]"><span className="size-[8px] rounded-full [border:2px_solid_var(--success)]" />{c.chart.keyAdded}</span>
            <span className="inline-flex items-center gap-[6px]"><span className="size-[8px] rounded-full [border:2px_solid_var(--danger)]" />{c.chart.keyRemoved}</span>
          </span>
        ) : null}
        <span className="text-[12px] leading-[1.5] text-[color:var(--fg-faint)]">
          {early ? `${c.tracking(short(data.series[0].day), data.series.length)} · ` : ""}
          {decksStatsCopy.collection.caption(data.store, data.age, data.priced, data.copies)}
        </span>
      </DeckBoxFoot>
    </DeckBox>
  );
}

