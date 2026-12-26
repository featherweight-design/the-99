import type { ReactNode } from "react";
import { isFreeRewrite, type CostDetail } from "../../lib/admin/costs-detail-rule";
import { usd, type CostSummary, type MonthKey } from "../../lib/admin/costs-rule";
import type { AdminEnv } from "../../lib/admin/environment";
import { adminCopy } from "../../lib/copy/admin";
import { CopyLines } from "../copy-lines";

// The Costs detail (admin PR 3; design table, Costs `by-model row`, `split`, `tables`, `reserved
// bar`; the R2 canvas's costsSparse and costsBusy scenes, in their order). Pure render over
// `costDetail` and the core's summary, drawn as Money › Breakdown. A month with no runs draws its empty line and the
// keys only (STATES C3); the label runs and eval ledgers were cut (admin redesign C3).

const copy = adminCopy.costs;

// The series inks (design table, Costs `series inks`), fixed across themes.
export const INK = { player: "var(--accent)", labels: "var(--fact)", evals: "var(--warning)", rewrites: "var(--success)", elsewhere: "var(--fg-faint)" } as const;
export const fill = (ink: string, hatch = false) =>
  hatch ? `repeating-linear-gradient(135deg, ${ink} 0 3px, transparent 3px 6px)` : ink;

export function SectionHead({ title, meta, id }: { title: string; meta?: string; id?: string }) {
  return (
    <div className="flex flex-wrap items-baseline gap-[10px] pt-[10px]">
      <h2 id={id} className="m-0 text-[15px] font-semibold text-[color:var(--fg)]">{title}</h2>
      {meta && <span className="font-mono text-[10.5px] text-[color:var(--fg-faint)]">{meta}</span>}
    </div>
  );
}

const CARD = "overflow-hidden rounded-[12px] border border-solid border-[color:var(--border-strong)] bg-[color:var(--surface)]";
const ROW = "flex flex-col gap-[4px] border-0 border-t border-solid border-[color:var(--border)] px-[14px] pb-[13px] pt-[12px] first:border-t-0 md:px-[16px] md:pb-[14px] md:pt-[13px]";
const BODY = "m-0 text-pretty text-[13px] leading-[1.5] text-[color:var(--fg-muted)]";

const fmtDay = (d: Date) => new Intl.DateTimeFormat("en-US", { day: "numeric", month: "short", timeZone: "UTC" }).format(d);
/** A ledger's span, first entry to last, as the canvas's Window: `Oct 10–11`, `Sep 30–Oct 11`, or one day. */
export function fmtWindow(first: string | null, last: string | null): string {
  if (!first || !last) return "—";
  const a = new Date(first), b = new Date(last);
  if (a.toISOString().slice(0, 10) === b.toISOString().slice(0, 10)) return fmtDay(a);
  // Written out rather than `formatRange`, whose spaced dash outgrows the 92px column.
  return a.getUTCMonth() === b.getUTCMonth() && a.getUTCFullYear() === b.getUTCFullYear() ? `${fmtDay(a)}–${b.getUTCDate()}` : `${fmtDay(a)}–${fmtDay(b)}`;
}
const monthLabel = (m: MonthKey, month: "long" | "short") =>
  new Intl.DateTimeFormat("en-US", { month, ...(month === "long" ? { year: "numeric" } : {}), timeZone: "UTC" }).format(new Date(Date.UTC(m.year, m.month, 1)));
/**
 * A share as a reader can trust it: a part that is neither nothing nor everything never prints as an
 * endpoint, however thin. Rounding puts it at 0.1 or 99.9 instead, so the figure agrees with the
 * segment still drawn beside it.
 */
const clamped = (p: number, places: number): string => {
  if (p === 0 || p === 100) return String(p);
  const step = 1 / 10 ** places;
  return Math.min(Math.max(p, step), 100 - step).toFixed(places);
};
const share = (part: number, whole: number) => (whole > 0 ? `${clamped((part / whole) * 100, 1)}%` : "0%");
// One place near either end, whole numbers between.
const pctOf = (part: number, whole: number) => {
  const p = (part / whole) * 100;
  return p < 10 || p > 90 ? clamped(p, 1) : String(Math.round(p));
};
/** The same, for a share that is a floor: rounded DOWN, so it never claims more than is known. */
const pctFloorOf = (part: number, whole: number) => {
  const p = (part / whole) * 100;
  return p < 10 || p > 90 ? clamped(Math.floor(p * 10) / 10, 1) : String(Math.floor(p));
};
const featureName = (f: string) => copy.featureNames[f] ?? f;

/**
 * Each non-zero segment's width in percent: its share of `scale`, with a sliver held at `min`. The
 * widths a sliver gains are taken back from the segments above `min`, in proportion, so the stack
 * never draws wider than its shares do and the bar's overflow clip never hides the last segment.
 */
export function segWidths(values: readonly number[], scale: number, min: number): number[] {
  const shares = values.filter((v) => v > 0).map((v) => (v / scale) * 100);
  const total = Math.min(shares.reduce((a, b) => a + b, 0), 100);
  const slivers = shares.filter((sh) => sh < min).length;
  const big = shares.filter((sh) => sh >= min).reduce((a, b) => a + b, 0);
  const room = total - slivers * min;
  // Nothing to take back from (or nothing above the minimum): the shares as they are, floored.
  if (big <= 0 || room >= big) return shares.map((sh) => Math.max(sh, min));
  return shares.map((sh) => (sh < min ? min : (sh / big) * Math.max(room, 0)));
}

/** A stacked bar's segments, each a share of `scale`; a non-zero one keeps a sliver. */
function Segs({ parts, scale, min }: { parts: { micro: number; ink: string }[]; scale: number; min: number }) {
  const drawn = parts.filter((p) => p.micro > 0);
  const widths = segWidths(drawn.map((p) => p.micro), scale, min);
  return (
    <>
      {drawn.map((p, i) => (
        <span key={i} className="flex-none" style={{ width: `${widths[i]}%`, background: p.ink }} />
      ))}
    </>
  );
}

export type Row = { cells: ReactNode[]; foot?: boolean; title: ReactNode; fig: ReactNode; meta: ReactNode };

/** A grid on desktop and a card per row on the phone (design table, Costs `tables`). */
export function Table({ head, right, grid, rows, label }: { head: string[]; right: number[]; grid: string; rows: Row[]; label: string }) {
  const align = (i: number) => (right.includes(i) ? "text-right" : "text-left");
  return (
    <div className={CARD}>
      <div role="table" aria-label={label} className="hidden md:block">
        <div role="row" className="grid gap-[12px] bg-[color:var(--surface-rail)] px-[14px] py-[9px] font-mono text-[9.5px] uppercase tracking-[0.12em] text-[color:var(--fg-faint)]" style={{ gridTemplateColumns: grid }}>
          {head.map((h, i) => <span role="columnheader" key={h} className={align(i)}>{h}</span>)}
        </div>
        {rows.map((r, ri) => (
          <div
            role="row"
            key={ri}
            className={`grid items-baseline gap-[12px] border-0 border-t border-solid border-[color:var(--border)] px-[14px] py-[11px] ${r.foot ? "bg-[color:var(--surface-rail)] font-semibold" : ""}`}
            style={{ gridTemplateColumns: grid }}
          >
            {r.cells.map((c, i) => (
              <span
                role="cell"
                key={i}
                className={`min-w-0 ${align(i)} ${i === 0 ? "text-[13.5px] text-[color:var(--fg)]" : `font-mono text-[12.5px] ${r.foot || i === r.cells.length - 1 ? "text-[color:var(--fg)]" : "text-[color:var(--fg-body)]"}`} ${i === 0 && !r.foot ? "font-medium" : ""}`}
              >
                {c}
              </span>
            ))}
          </div>
        ))}
      </div>
      <div className="md:hidden">
        {rows.map((r, ri) => (
          <div key={ri} className={`flex flex-col gap-[4px] border-0 border-t border-solid border-[color:var(--border)] px-[14px] py-[11px] ${r.foot ? "bg-[color:var(--surface-rail)]" : ""}`}>
            <div className="flex items-baseline gap-[10px]">
              <span className={`min-w-0 flex-1 text-[14px] text-[color:var(--fg)] ${r.foot ? "font-semibold" : "font-medium"}`}>{r.title}</span>
              <span className="font-mono text-[13px] text-[color:var(--fg)]">{r.fig}</span>
            </div>
            <span className="font-mono text-[10.5px] leading-[1.6] text-[color:var(--fg-muted)]">{r.meta}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function ByModel({ d }: { d: CostDetail }) {
  const total = d.modelsTotal;
  // A share of a total that is only a lower bound is not a share: drawn as a dash until it is whole.
  // Evals are not here: they are no environment's spend, and are drawn apart (`EvalsApart`).
  const partial = d.labelsIncomplete;
  const rows: { key: string; label: string; micro: number; fig: string; sub: string[]; parts: { micro: number; ink: string }[] }[] = d.models.map((m) => ({
    key: m.model,
    label: prettyModel(m.model),
    micro: m.micro,
    // Nothing priced at an unpriceable model is unknown, not $0; a partial figure says so.
    fig: m.unpriced && m.micro === 0 ? copy.unpriced : m.incomplete ? copy.soFar(usd(m.micro)) : usd(m.micro),
    sub: [
      m.calls > 0 ? (m.features.length === 1 ? copy.modelSub.calls(m.calls, featureName(m.features[0])) : copy.modelSub.callsFeatures(m.calls, m.features.length)) : null,
      m.batches > 0 ? copy.modelSub.batches(m.batches) : null,
      m.composite ? copy.modelSub.composite : null,
      m.incomplete ? copy.labelsPartial : null,
    ].filter((x): x is string => Boolean(x)),
    parts: [{ micro: m.segs.player, ink: INK.player }, { micro: m.segs.rewrites, ink: INK.rewrites }, { micro: m.segs.labels, ink: INK.labels }],
  }));
  return (
    <div className={CARD}>
      {rows.map((r) => (
        <div key={r.key} className={ROW} data-model={r.key}>
          <div className="flex flex-wrap items-baseline gap-[10px]">
            <span className="min-w-0 flex-1 text-[14px] font-medium text-[color:var(--fg)] md:text-[13.5px]">{r.label}</span>
            <span className="font-mono text-[13px] text-[color:var(--fg)]">{r.fig}</span>
            <span className="w-[44px] text-right font-mono text-[11px] text-[color:var(--fg-faint)]">{partial ? "—" : share(r.micro, total)}</span>
          </div>
          <div aria-hidden className="mt-[4px] flex h-[10px] gap-[2px] overflow-hidden rounded-[3px] bg-[color:var(--surface-sunken)]">
            <Segs parts={r.parts} scale={total} min={0.6} />
          </div>
          <span className="text-[12px] leading-[1.5] text-[color:var(--fg-muted)]"><CopyLines lines={r.sub} sep="; " /></span>
        </div>
      ))}
    </div>
  );
}

function Split({ s, month }: { s: CostSummary; month: MonthKey }) {
  const sys = s.systemSplit;
  const parts = [
    { key: "player", t: copy.series.player, micro: s.player.micro, ink: INK.player },
    ...(sys.labels > 0 || sys.labelsPartial ? [{ key: "labels", t: copy.series.labels, micro: sys.labels, ink: INK.labels, partial: sys.labelsPartial }] : []),
    { key: "rewrites", t: copy.series.rewrites, micro: sys.rewrites, ink: INK.rewrites },
  ];
  const total = s.player.micro + sys.total;
  const monthName = monthLabel(month, "long").split(" ")[0];
  // With system spend still coming in, its share is a floor: the headline says so, and the
  // legend's shares, whose denominator is not whole, are not drawn.
  const pctSystem = total <= 0 ? "0" : sys.incomplete ? pctFloorOf(sys.total, total) : pctOf(sys.total, total);
  return (
    <div className={`${CARD} flex flex-col gap-[12px] p-[14px]`}>
      <span className="text-[14px] text-[color:var(--fg)]">{sys.incomplete ? copy.splitLineAtLeast(pctSystem, monthName) : copy.splitLine(pctSystem, monthName)}</span>
      <div aria-hidden className="flex h-[14px] gap-[2px] overflow-hidden rounded-[3px] bg-[color:var(--surface-sunken)]">
        <Segs parts={parts} scale={total || 1} min={0.8} />
      </div>
      <div className="grid grid-cols-1 gap-x-[28px] gap-y-[8px] md:grid-cols-2">
        {parts.map((p) => (
          <div key={p.key} className="flex min-w-0 items-baseline gap-[8px]" data-series={p.key}>
            <span aria-hidden className="h-[9px] w-[9px] flex-none self-center rounded-[2px]" style={{ background: p.ink }} />
            <span className="min-w-0 flex-1 text-[13px] text-[color:var(--fg-body)]">{p.t}</span>
            <span className="font-mono text-[12.5px] text-[color:var(--fg)]">{"partial" in p && p.partial ? copy.soFar(usd(p.micro)) : usd(p.micro)}</span>
            <span className="w-[46px] text-right font-mono text-[11px] text-[color:var(--fg-faint)]">{sys.incomplete ? "—" : share(p.micro, total)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

/** `claude-sonnet-5-5` reads `Sonnet 5.5`; a composite run joins its parts with `+`. */
export const prettyModel = (model: string) =>
  model.split("+").map((m) => m.replace(/^claude-/, "").replace(/^(\w)(\w*)-(\d+)-(\d+)$/, (_x, a: string, b: string, maj: string, min: string) => `${a.toUpperCase()}${b} ${maj}.${min}`)).join(" + ");

/** A small mono chip: a model, an effort, `free`. Information, never a control. */
export function Chip({ children, tone = "muted" }: { children: ReactNode; tone?: "muted" | "accent" }) {
  return (
    <span className={`inline-flex h-[20px] items-center whitespace-nowrap rounded-[5px] border border-solid px-[6px] font-mono text-[10.5px] ${tone === "accent" ? "border-[color:color-mix(in_srgb,var(--accent)_45%,transparent)] text-[color:var(--accent-text)]" : "border-[color:var(--border-strong)] text-[color:var(--fg-muted)]"}`}>
      {children}
    </span>
  );
}

/** A labelled figure: the label small above, the value in mono. Phone stat strips and desktop cells share it. */
function Stat({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return (
    <span className="flex min-w-0 flex-col gap-[1px]">
      <span className="text-[10.5px] text-[color:var(--fg-faint)] md:sr-only">{label}</span>
      <span className={`font-mono text-[12.5px] ${strong ? "text-[color:var(--fg)]" : "text-[color:var(--fg-body)]"}`}>{value}</span>
    </span>
  );
}

const FEATURE_GRID = "md:grid md:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)_64px_72px_64px_88px] md:items-center md:gap-[14px]";

/**
 * R4: By feature and model as a ranked list. Each feature: its name and chips (model, effort when recorded, free),
 * a bar for its share of the month's model calls, then runs, average run, p90 and the month, labelled. One look on a
 * phone (stat strip under the bar) and a desktop (columns), with the total last.
 */
function ByFeature({ d }: { d: CostDetail }) {
  const h = copy.featureHead;
  const top = Math.max(1, ...d.features.map((f) => f.micro));
  return (
    <div role="table" aria-label={copy.byFeature} className={CARD}>
      <div role="row" className={`hidden bg-[color:var(--surface-rail)] px-[14px] py-[9px] font-mono text-[9.5px] uppercase tracking-[0.12em] text-[color:var(--fg-faint)] ${FEATURE_GRID}`}>
        <span role="columnheader">{h.feature}</span>
        <span role="columnheader">{h.share}</span>
        <span role="columnheader" className="text-right">{h.runs}</span>
        <span role="columnheader" className="text-right">{h.perRun}</span>
        <span role="columnheader" className="text-right">{h.p90}</span>
        <span role="columnheader" className="text-right">{h.month}</span>
      </div>
      {d.features.map((f, i) => {
        const free = isFreeRewrite(f);
        const share = d.callsMicro > 0 ? Math.round((f.micro / d.callsMicro) * 100) : 0;
        return (
          <div role="row" key={i} data-feature={f.feature} className={`flex flex-col gap-[7px] border-0 border-t border-solid border-[color:var(--border)] px-[14px] py-[11px] first:border-t-0 md:py-[10px] ${FEATURE_GRID}`}>
            <div role="cell" className="flex min-w-0 flex-col gap-[5px]">
              <div className="flex items-baseline gap-[10px]">
                <span className="min-w-0 flex-1 text-[14px] font-medium text-[color:var(--fg)] md:text-[13.5px]">{featureName(f.feature)}{f.step && f.step !== "call" ? <span className="font-normal text-[color:var(--fg-muted)]">{`, ${f.step}`}</span> : null}</span>
                <span className="font-mono text-[13px] text-[color:var(--fg)] md:hidden">{usd(f.micro)}</span>
              </div>
              <span className="hidden flex-wrap gap-[5px] md:flex">
                <Chip>{prettyModel(f.model)}</Chip>
                {f.effort && <Chip>{f.effort}</Chip>}
                {free && <Chip tone="accent">{copy.freeChip}</Chip>}
              </span>
            </div>
            <div role="cell" className="flex items-center gap-[8px]">
              <span className="flex flex-none gap-[5px] md:hidden">
                <Chip>{prettyModel(f.model)}</Chip>
                {f.effort && <Chip>{f.effort}</Chip>}
                {free && <Chip tone="accent">{copy.freeChip}</Chip>}
              </span>
              <span aria-hidden className="relative h-[6px] min-w-0 flex-1 rounded-full bg-[color:var(--surface-sunken)]">
                <span className="absolute inset-y-0 left-0 rounded-full bg-[color:var(--accent)]" style={{ width: `${Math.max(2, (f.micro / top) * 100)}%` }} />
              </span>
              <span className="w-[32px] text-right font-mono text-[10.5px] text-[color:var(--fg-muted)]">{share}%</span>
            </div>
            <div className="grid grid-cols-3 gap-[10px] md:contents">
              <span role="cell" className="md:text-right"><Stat label={h.runs} value={String(f.runs)} /></span>
              <span role="cell" className="md:text-right"><Stat label={h.perRun} value={usd(f.meanMicro)} /></span>
              <span role="cell" className="md:text-right"><Stat label={h.p90} value={f.p90Micro === null ? "—" : usd(f.p90Micro)} /></span>
            </div>
            <span role="cell" className="hidden text-right font-mono text-[13px] text-[color:var(--fg)] md:block">{usd(f.micro)}</span>
          </div>
        );
      })}
      <div role="row" className="flex items-baseline justify-between gap-[10px] border-0 border-t border-solid border-[color:var(--border)] bg-[color:var(--surface-rail)] px-[14px] py-[10px]">
        <span role="cell" className="text-[13.5px] font-semibold text-[color:var(--fg)]">{copy.callsRow}</span>
        <span role="cell" className="font-mono text-[12px] text-[color:var(--fg-muted)]">{copy.runsCell(d.runs)}</span>
        <span role="cell" className="ml-auto font-mono text-[13px] font-semibold text-[color:var(--fg)]">{usd(d.callsMicro)}</span>
      </div>
    </div>
  );
}

/** R4: refunds as rows, one per feature, under a one-line head; the rule they follow is one faint line below. */
function Refunds({ d }: { d: CostDetail }) {
  if (d.refunds.runs === 0) return <p className={BODY}>{copy.noRefunds}</p>;
  const top = Math.max(1, ...d.refunds.byFeature.map((f) => f.micro));
  return (
    <>
      <div role="table" aria-label={copy.refunds} className={CARD}>
        {d.refunds.byFeature.map((f) => (
          <div role="row" key={f.feature} className="grid grid-cols-[minmax(0,1fr)_56px_64px] items-center gap-x-[12px] gap-y-[6px] border-0 border-t border-solid border-[color:var(--border)] px-[14px] py-[10px] first:border-t-0 md:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_72px_72px]">
            <span role="cell" className="min-w-0 text-[13.5px] text-[color:var(--fg)]">{featureName(f.feature)}</span>
            <span aria-hidden className="relative col-span-3 row-start-2 h-[5px] rounded-full bg-[color:var(--surface-sunken)] md:col-span-1 md:row-start-auto">
              <span className="absolute inset-y-0 left-0 rounded-full bg-[color:var(--fg-muted)]" style={{ width: `${Math.max(3, (f.micro / top) * 100)}%` }} />
            </span>
            <span role="cell" className="text-right font-mono text-[12px] text-[color:var(--fg-muted)]">{copy.runsCell(f.runs)}</span>
            <span role="cell" className="text-right font-mono text-[12.5px] text-[color:var(--fg)]">{usd(f.micro)}</span>
          </div>
        ))}
      </div>
      <p className="m-0 text-[12px] leading-[1.5] text-[color:var(--fg-faint)]">{copy.refundsRule}</p>
    </>
  );
}

function Reserved({ d }: { d: CostDetail }) {
  return (
    <div className={CARD}>
      {d.reserved.map((r) => (
        <div key={r.feature} className={ROW} data-feature={r.feature}>
          <div className="flex flex-wrap items-baseline gap-[10px]">
            <span className="min-w-0 flex-1 text-[13.5px] font-medium text-[color:var(--fg)]">{featureName(r.feature)}</span>
            <span className="font-mono text-[12px] text-[color:var(--fg-body)]">
              {r.meanMicro === null ? copy.reservedOnly(usd(r.reservedMicro)) : copy.of(usd(r.meanMicro), usd(r.reservedMicro))}
            </span>
          </div>
          <div aria-hidden className="relative mt-[4px] h-[12px] rounded-[3px] border border-dashed border-[color:var(--border-dashed)]">
            {r.meanMicro !== null && r.reservedMicro > 0 && (
              <span className="absolute inset-y-0 left-0 rounded-[2px] bg-[color:var(--accent)]" style={{ width: `${Math.min((r.meanMicro / r.reservedMicro) * 100, 100)}%` }} />
            )}
          </div>
          <span className="font-mono text-[10.5px] text-[color:var(--fg-faint)]">
            {r.meanMicro !== null ? copy.reservedShare(pctOf(r.meanMicro, r.reservedMicro)) : r.runs > 0 ? copy.noCostYet(r.runs) : copy.noPress}
          </span>
        </div>
      ))}
    </div>
  );
}

function PerAccount({ d, names, viewerId }: { d: CostDetail; names: Readonly<Record<string, string>>; viewerId?: string }) {
  const h = copy.accountHead;
  // Masked, never the Clerk id (Admin R3, C5); `You` for the viewer.
  const nameOf = (id: string) => (id === viewerId ? adminCopy.flag.history.you : (names[id] ?? id));
  const total = d.accounts.reduce((n, a) => ({ presses: n.presses + a.presses, credits: n.credits + a.credits, micro: n.micro + a.micro, returned: n.returned + a.returned, returnedMicro: n.returnedMicro + a.returnedMicro }), { presses: 0, credits: 0, micro: 0, returned: 0, returnedMicro: 0 });
  const rows: Row[] = d.accounts.map((a) => ({
    cells: [<span key="name" className="[overflow-wrap:anywhere]">{nameOf(a.userId)}</span>, a.presses, a.credits, a.returned, usd(a.returnedMicro), usd(a.micro)],
    title: <span className="[overflow-wrap:anywhere]">{nameOf(a.userId)}</span>,
    fig: usd(a.micro),
    meta: copy.accountMeta(a.presses, a.credits, a.returned, usd(a.returnedMicro)),
  }));
  rows.push({ cells: [copy.playersRow, total.presses, total.credits, total.returned, usd(total.returnedMicro), usd(total.micro)], foot: true, title: copy.playersRow, fig: usd(total.micro), meta: copy.accountMeta(total.presses, total.credits, total.returned, usd(total.returnedMicro)) });
  return <Table label={copy.perAccount} head={[h.account, h.presses, h.credits, h.returned, h.returnedCost, h.spent]} right={[1, 2, 3, 4, 5]} grid="minmax(0,1fr) 70px 110px 90px 140px 90px" rows={rows} />;
}

export function CostsDetail({
  s,
  d,
  names,
  viewerId,
  month,
  keys,
  models,
}: {
  s: CostSummary;
  d: CostDetail;
  names: Readonly<Record<string, string>>;
  viewerId?: string;
  month: MonthKey;
  env: AdminEnv | null;
  /** R3: the keys on The 99, drawn under By model; the models and their jobs, drawn last. */
  keys?: ReactNode;
  models?: ReactNode;
}) {
  const monthName = monthLabel(month, "long").split(" ")[0];
  // A month with no runs draws no table (STATES C3); the eval ledgers and label runs were cut (admin redesign C3).
  const empty = s.calls.runs === 0 && d.labelRuns.length === 0;
  const refundShare = s.calls.micro > 0 ? Math.round((d.refunds.micro / s.calls.micro) * 100) : 0;
  return (
    <>
      {empty && <p className={BODY}>{copy.empty(monthLabel(month, "long"))}</p>}
      {empty && keys}
      {!empty && (
        <>
          <SectionHead title={copy.byModel} meta={copy.byModelMeta} />
          <ByModel d={d} />
          {keys}

          <SectionHead title={copy.byFeature} meta={copy.byFeatureMeta} />
          <ByFeature d={d} />

          <SectionHead title={copy.split} />
          <Split s={s} month={month} />

          <SectionHead title={copy.perAccount} meta={d.accounts.length > 0 ? copy.perAccountMeta(d.accounts.length) : undefined} />
          {d.accounts.length > 0 ? <PerAccount d={d} names={names} viewerId={viewerId} /> : <p className={BODY}>{copy.noPresses(monthName)}</p>}

          <SectionHead title={copy.refunds} meta={d.refunds.runs > 0 ? copy.refundsMeta(usd(d.refunds.micro), refundShare) : undefined} />
          <Refunds d={d} />
        </>
      )}
      {models}
      {!empty && (
        <>
          <SectionHead title={copy.reserved} meta={copy.reservedMeta} />
          <Reserved d={d} />
        </>
      )}
    </>
  );
}
