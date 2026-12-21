import { moneyHref } from "../../lib/admin/places";
import Link from "next/link";
import type { ReactNode } from "react";
import { WORKSPACE_NAME } from "../../lib/admin/anthropic-cost-rule";
import type { CostDetail } from "../../lib/admin/costs-detail-rule";
import type { AdminEnv } from "../../lib/admin/environment";
import {
  capMicro,
  daysIn,
  shiftMonth,
  usd,
  type CostSummary,
  type MonthKey,
  type WorkspaceBlock,
} from "../../lib/admin/costs-rule";
import { adminCopy } from "../../lib/copy/admin";
import { CopyLines } from "../copy-lines";
import { PendingReporter } from "../shell/pending-reporter";
import { CostsDetail, fill, INK, SectionHead } from "./costs-detail";
import { SettingAction } from "./setting-dialog";
import { RIDES_HEADER } from "../ui/under-header";

// The Costs core (admin STATES C1 to C7; design table, Costs and the R2 deltas): the pinned month
// bar, the four tiles, the caps and the player trend. Pure render over `costSummary`; the caps in
// code are read from `spend-rule.ts` here and never spelled, and the owner's share is the one the
// allowance enforces, read by `loadCosts`. A cap row with no cap (or a ceiling that starts after the
// viewed month) draws the bare track: a bar filled with spend against no cap reads as at the cap.
// The workspace row's figure is Anthropic's own bill for The 99 (`anthropic-cost.ts`); unread, it
// draws this environment's ledger alone on the bare track, with the reason. The org row is the
// same read against the org cap (The 99, then other workspaces hatched), and the key list under
// the caps names each key on The 99 by its name, hint and status only.

const copy = adminCopy.costs;

const fmt = (m: MonthKey, opts: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("en-US", { ...opts, timeZone: "UTC" }).format(new Date(Date.UTC(m.year, m.month, 1)));
const monthLong = (m: MonthKey) => fmt(m, { month: "long", year: "numeric" });
const monthName = (m: MonthKey) => fmt(m, { month: "long" });
const monthShort = (m: MonthKey) => fmt(m, { month: "short" });
// Money keeps its view as the month steps (admin redesign A5).
const hrefFor = (m: MonthKey, current: MonthKey, part: "spend" | "breakdown" = "spend") => moneyHref(part, m, current);
/** When the workspace was read: `14:05 UTC` today, `Oct 17, 14:05 UTC` on another day. */
function readAt(asOf: string, now: Date): string {
  const at = new Date(asOf);
  const time = `${String(at.getUTCHours()).padStart(2, "0")}:${String(at.getUTCMinutes()).padStart(2, "0")} UTC`;
  if (at.toISOString().slice(0, 10) === now.toISOString().slice(0, 10)) return time;
  return `${new Intl.DateTimeFormat("en-US", { month: "short", timeZone: "UTC" }).format(at)} ${at.getUTCDate()}, ${time}`;
}

/** Why the workspace was not read, in the page's words. */
function unreadReason(read: Extract<WorkspaceBlock["read"], { ok: false }>): string {
  const u = copy.unread;
  switch (read.kind) {
    case "no_workspace":
      return u.no_workspace(WORKSPACE_NAME);
    case "ambiguous_workspace":
      return u.ambiguous(read.count ?? 2, WORKSPACE_NAME);
    default:
      return u[read.kind];
  }
}

type Seg = { micro: number; ink: string; hatch?: boolean };
type Tick = { micro: number; label: string; ink: string };

/** Each segment's left edge and width in percent, laid end to end and held inside the bar. */
function layout(segs: Seg[], scale: number) {
  const out: { left: number; width: number; seg: Seg }[] = [];
  for (const seg of segs) {
    const left = out.length ? out[out.length - 1].left + out[out.length - 1].width : 0;
    out.push({ left, width: Math.min(Math.max((seg.micro / scale) * 100, seg.micro > 0 ? 0.6 : 0), 100 - left), seg });
  }
  return out;
}

function CapBar({ scale, segs, ticks }: { scale: number; segs: Seg[]; ticks: Tick[] }) {
  return (
    <>
      <div className="relative mt-[6px] h-[10px] rounded-[3px] bg-[color:var(--surface-sunken)]">
        {layout(segs, scale).map(({ left, width, seg }, i) => (
          <span key={i} className="absolute inset-y-0 rounded-[2px]" style={{ left: `${left}%`, width: `${width}%`, background: fill(seg.ink, seg.hatch) }} />
        ))}
        {ticks.map((t) => {
          const x = Math.min((t.micro / scale) * 100, 100);
          return <span key={t.label} className="absolute top-[-4px] h-[18px] w-[2px]" style={{ left: `${x}%`, marginLeft: x >= 100 ? -2 : -1, background: t.ink }} />;
        })}
      </div>
      <div className="relative h-[15px]">
        {ticks.map((t) => {
          const x = Math.min((t.micro / scale) * 100, 100);
          const shift = x >= 98 ? "-translate-x-full" : x <= 2 ? "" : "-translate-x-1/2";
          return (
            <span key={t.label} className={`absolute top-[2px] whitespace-nowrap font-mono text-[10px] text-[color:var(--fg-faint)] ${shift}`} style={{ left: `${x}%` }}>
              <span className="md:hidden">{t.label.split(" ")[0]}</span>
              <span className="hidden md:inline">{t.label}</span>
            </span>
          );
        })}
      </div>
    </>
  );
}

function CapRow({ label, source = "code", figure, children, sub, actions }: { label: string; source?: "code" | "here" | "anthropic"; figure: string; children: ReactNode; sub: ReactNode; actions?: ReactNode }) {
  return (
    <div className="flex flex-col gap-[4px] border-0 border-t border-solid border-[color:var(--border)] px-[14px] pb-[13px] pt-[12px] first:border-t-0 md:px-[16px] md:pb-[14px] md:pt-[13px]">
      <div className="flex flex-wrap items-baseline gap-[10px]">
        {/* Where the figure comes from, LEFT of the name (Hugh, 2026-10-13), drawn as a plain label
            rather than a bordered chip, which read as a control to press. */}
        <span className="whitespace-nowrap font-mono text-[9.5px] uppercase tracking-[0.08em] text-[color:var(--fg-faint)]">
          {copy.capSource[source]}
        </span>
        <span className="text-[13.5px] font-medium text-[color:var(--fg)]">{label}</span>
        <span className="flex-1" />
        <span className="font-mono text-[13px] text-[color:var(--fg)]">{figure}</span>
      </div>
      {children}
      <span className="text-pretty text-[12px] leading-[1.5] text-[color:var(--fg-muted)]">{sub}</span>
      {actions && <div className="flex flex-wrap gap-[14px]">{actions}</div>}
    </div>
  );
}

/** The keys on The 99: the detail tables' row card, one row a key, the same at every width. */
export function KeyListCard({ read }: { read: WorkspaceBlock["read"] }) {
  const k = copy.keys;
  const empty = (text: string) => <p className="m-0 px-[14px] py-[12px] text-[13px] text-[color:var(--fg-muted)] md:px-[16px]">{text}</p>;
  return (
    <div className="overflow-hidden rounded-[12px] border border-solid border-[color:var(--border-strong)] bg-[color:var(--surface)]">
      {!read.ok || !read.keys.ok ? empty(k.unread) : read.keys.rows.length === 0 ? empty(k.none) : (
        <ul className="m-0 list-none p-0">
          {read.keys.rows.map((key, i) => (
            <li key={i} className="flex flex-wrap items-baseline gap-x-[10px] gap-y-[2px] border-0 border-t border-solid border-[color:var(--border)] px-[14px] pb-[13px] pt-[12px] first:border-t-0 md:px-[16px] md:pb-[14px] md:pt-[13px]">
              <span className="min-w-0 flex-1 break-words text-[14px] font-medium text-[color:var(--fg)]">{key.name}</span>
              <span className={`font-mono text-[11px] ${key.status === "active" ? "text-[color:var(--fg-body)]" : "text-[color:var(--fg-faint)]"}`}>{k.status[key.statusWord]}</span>
              {key.hint && <span className="basis-full break-all font-mono text-[10.5px] text-[color:var(--fg-muted)]">{key.hint}</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** A round scale top at or above `v`: 1, 1.5, 2, 2.5, 3, 4, 5, 6 or 8 times a power of ten. */
function niceTop(v: number) {
  if (v <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(v));
  return ([1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find((m) => m * p >= v) ?? 10) * p;
}

/**
 * R4: the month's player spend. The figures sit ABOVE the plot, never inside it, so nothing overlaps the line at
 * month end; the plot holds marks only. Cumulative area to today, a dashed pace line to the last day, today's dot;
 * day bars below on the same x, each with its own hover line. The x labels at the two ends align inward.
 */
function Trend({ s, month }: { s: CostSummary; month: MonthKey }) {
  const n = s.daysInMonth;
  const cum = s.playerCumulative;
  const last = cum.length - 1;
  const total = s.player.micro;
  // The pace line only while days are left: on the last day the month total is the figure.
  const pace = s.current && cum.length < n ? s.playerPaceMicro : null;
  const top = niceTop(Math.max(pace ?? 0, total, 1));
  // A gridline's figure is exact: whole dollars when it falls on one, else to the cent ($0.50 on a $1 top, $7.50 on $15).
  const dollars = (m: number) => {
    const cents = Math.round(m / 10_000);
    return cents % 100 === 0 ? `$${cents / 100}` : `$${(cents / 100).toFixed(2)}`;
  };
  // Day d (1-based) sits at the middle of its column, so the line and the bars line up.
  const cx = (i: number) => ((i + 0.5) / n) * 100;
  const cy = (v: number) => 100 - (v / top) * 100;
  const pts = cum.map((v, i) => `${cx(i).toFixed(2)},${cy(v).toFixed(2)}`);
  const area = last >= 0 ? `${cx(0).toFixed(2)},100 ${pts.join(" ")} ${cx(last).toFixed(2)},100` : "";
  const tallest = Math.max(0, ...s.playerByDay);
  const empty = s.calls.runs === 0;
  const short = monthShort(month);
  const ticks = [1, 8, 15, 22, n].filter((d, i, a) => a.indexOf(d) === i && (d === n || n - d >= 4));
  const tickAt = (d: number) => (d === 1 ? { left: "0%", transform: "none" } : d === n ? { right: "0%", transform: "none" } : { left: `${cx(d - 1)}%`, transform: "translateX(-50%)" });
  return (
    <div className="flex flex-col gap-[14px] rounded-[12px] border border-solid border-[color:var(--border-strong)] bg-[color:var(--surface)] px-[14px] pb-[12px] pt-[14px] md:px-[18px] md:pt-[16px]">
      <p className="sr-only">{copy.trend.label(monthLong(month), usd(total), pace !== null ? usd(pace) : null)}</p>
      <div aria-hidden className="grid grid-cols-2 gap-[12px] md:flex md:items-end md:gap-[36px]">
        <span className="flex flex-col gap-[2px]">
          <span className="inline-flex items-center gap-[6px] text-[12px] text-[color:var(--fg-muted)]"><span className="h-[2px] w-[14px] rounded-full bg-[color:var(--accent)]" />{s.current && cum.length < n ? copy.trend.soFarHead : copy.trend.totalHead}</span>
          <span className="font-mono text-[20px] font-medium text-[color:var(--fg)]">{usd(total)}</span>
        </span>
        {pace !== null && (
          <span className="flex flex-col gap-[2px]">
            <span className="inline-flex items-center gap-[6px] text-[12px] text-[color:var(--fg-muted)]"><span className="w-[14px] border-0 border-t-2 border-dashed border-[color:var(--fg-muted)]" />{copy.trend.paceHead(n, short)}</span>
            <span className="font-mono text-[20px] font-medium text-[color:var(--fg-body)]">{usd(pace)}</span>
          </span>
        )}
      </div>
      {empty ? (
        <p className="m-0 text-[13px] text-[color:var(--fg-muted)]">{copy.empty(monthLong(month))}</p>
      ) : (
        <div aria-hidden className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-[8px]">
          <div className="relative h-[120px] w-[38px] font-mono text-[10px] text-[color:var(--fg-faint)] md:h-[150px]">
            <span className="absolute right-0 top-0 -translate-y-1/2">{dollars(top)}</span>
            <span className="absolute right-0 top-1/2 -translate-y-1/2">{dollars(top / 2)}</span>
            <span className="absolute bottom-0 right-0 translate-y-1/2">$0</span>
          </div>
          <div className="relative h-[120px] md:h-[150px]">
            <span className="absolute inset-x-0 top-0 h-px bg-[color:var(--border)]" />
            <span className="absolute inset-x-0 top-1/2 h-px bg-[color:var(--border)]" />
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible">
              <line x1="0" y1="100" x2="100" y2="100" stroke="var(--border-strong)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
              {last >= 0 && <polygon points={area} fill="var(--accent)" fillOpacity="0.14" />}
              {pace !== null && last >= 0 && last < n - 1 && (
                <polyline points={`${cx(last).toFixed(2)},${cy(total).toFixed(2)} ${cx(n - 1).toFixed(2)},${cy(pace).toFixed(2)}`} fill="none" stroke="var(--fg-muted)" strokeWidth="2" strokeDasharray="5 5" vectorEffect="non-scaling-stroke" />
              )}
              {last >= 0 && <polyline points={pts.join(" ")} fill="none" stroke="var(--accent)" strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />}
            </svg>
            {last >= 0 && (
              <span className="absolute size-[9px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[color:var(--accent)] shadow-[0_0_0_2px_var(--surface)]" style={{ left: `${cx(last)}%`, top: `${cy(total)}%` }} />
            )}
            {pace !== null && last < n - 3 && (
              <span className="absolute size-[7px] -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-solid border-[color:var(--fg-muted)] bg-[color:var(--surface)]" style={{ left: `${cx(n - 1)}%`, top: `${cy(pace)}%` }} />
            )}
          </div>
          <span className="pt-[10px] text-right font-mono text-[10px] leading-[1.2] text-[color:var(--fg-faint)]">{copy.trend.dayHead}</span>
          <div className="flex h-[44px] items-end gap-[2px] pt-[10px] [border-bottom:1px_solid_var(--border-strong)]">
            {Array.from({ length: n }, (_, i) => {
              const v = s.playerByDay[i];
              const future = v === undefined;
              const h = future || !v || tallest === 0 ? "2px" : `${Math.max(6, (v / tallest) * 100)}%`;
              return (
                <span key={i} className="group relative flex h-full min-w-0 flex-1 items-end">
                  <span className="w-full rounded-t-[2px]" style={{ height: h, background: future ? "var(--surface-sunken)" : v ? "var(--accent)" : "var(--border-strong)" }} />
                  {!future && (
                    <span className={`pointer-events-none absolute bottom-full z-[2] mb-[6px] hidden whitespace-nowrap rounded-[6px] border border-solid border-[color:var(--border-strong)] bg-[color:var(--surface-raised)] px-[7px] py-[4px] font-mono text-[10.5px] text-[color:var(--fg)] group-hover:block ${i > n / 2 ? "right-0" : "left-0"}`}>
                      {copy.trend.dayTip(short, i + 1, usd(v ?? 0))}
                    </span>
                  )}
                </span>
              );
            })}
          </div>
          <span />
          <div className="relative h-[16px] font-mono text-[10px] text-[color:var(--fg-faint)]">
            {ticks.map((d) => (
              <span key={d} className="absolute top-[3px] whitespace-nowrap" style={tickAt(d)}>{d === 1 || d === n ? `${short} ${d}` : d}</span>
            ))}
          </div>
        </div>
      )}
      <p className="m-0 border-0 border-t border-solid border-[color:var(--border)] pt-[10px] text-[12px] leading-[1.5] text-[color:var(--fg-faint)]">{copy.trendNote}</p>
    </div>
  );
}

export function CostsView({
  s,
  month,
  current,
  detail,
  names,
  env,
  viewerId,
  now = new Date(),
  part = "spend",
  models,
}: {
  /** R3: Money's switch. Spend is the month's tiles, caps and trend; Breakdown is the detail, keys and models. */
  part?: "spend" | "breakdown";
  models?: ReactNode;
  s: CostSummary;
  month: MonthKey;
  current: MonthKey;
  detail?: CostDetail;
  /** The masked name of each account id the page draws (`namesFor`). */
  names: Readonly<Record<string, string>>;
  env?: AdminEnv;
  viewerId?: string;
  now?: Date;
}) {
  const prev = shiftMonth(month, -1);
  const prevHref = hrefFor(prev, current, part);
  const nextHref = hrefFor(shiftMonth(month, 1), current, part);
  const share = s.ownerShareMicro;
  const cap = s.settings.account_cap_usd;
  const orgCap = s.settings.org_cap_usd;
  const sys = s.systemSplit;
  const systemSegs: Seg[] = [
    { micro: sys.labels, ink: INK.labels },
    { micro: sys.rewrites, ink: INK.rewrites },
  ].filter((seg) => seg.micro > 0);
  // This environment's ledger (evals are never in it), and Anthropic's bill for the workspace.
  const ws = s.workspace;
  const wsRead = ws.read;
  // A label run still collecting, or unpriced, leaves every figure holding system spend partial.
  const sysUsd = (micro: number) => (sys.incomplete ? copy.soFar(usd(micro)) : usd(micro));
  const note = (text: string | null | undefined) =>
    text ? (
      <>
        {" "}
        <span>{copy.note(text)}</span>
      </>
    ) : null;

  const tiles = [
    { label: copy.tiles.calls, fig: usd(s.calls.micro), sub: <CopyLines lines={[copy.tileSub.runs(s.calls.runs), s.callsPaceMicro !== null && s.calls.runs > 0 ? copy.tileSub.pace(usd(s.callsPaceMicro)) : null]} sep=" · " /> },
    { label: copy.tiles.player, fig: usd(s.player.micro), sub: <CopyLines lines={[copy.tileSub.runs(s.player.runs), s.playerPaceMicro !== null && s.player.runs > 0 ? copy.tileSub.pace(usd(s.playerPaceMicro)) : null]} sep=" · " /> },
    { label: copy.tiles.system, fig: sysUsd(sys.total), sub: copy.tileSub.system },
    { label: copy.tiles.perAccount, fig: usd(s.perAccountMicro ?? 0), sub: copy.tileSub.accounts(s.accounts) },
  ];


  return (
    <>
      <div {...RIDES_HEADER} className="sticky top-[calc(var(--header-offset,0px)+var(--admin-head-h,0px))] z-[1] flex flex-none flex-col items-start justify-between gap-[10px] border-0 border-solid border-[color:var(--border)] [border-bottom-width:1px] bg-[color:var(--bg)] px-[16px] pb-[12px] pt-[14px] md:flex-row md:items-center md:px-[28px] md:pb-[14px] md:pt-[18px]">
        <div className="flex items-center gap-[10px]">
          <Link href={prevHref} aria-label={copy.period.previous} className="px-[6px] text-[18px] text-[color:var(--fg-muted)]">
            ‹<PendingReporter href={prevHref} />
          </Link>
          <div className="flex flex-col gap-[2px]">
            <span className="font-display text-[19px] text-[color:var(--fg)]">{monthLong(month)}</span>
            <span className="font-mono text-[10.5px] text-[color:var(--fg-faint)]">
              {copy.period.range(s.elapsed, monthShort(month), s.current ? s.elapsed : null, daysIn(month))}
            </span>
          </div>
          {s.current ? (
            <span aria-hidden className="px-[6px] text-[18px] text-[color:var(--fg-disabled)]">›</span>
          ) : (
            <Link href={nextHref} aria-label={copy.period.next} className="px-[6px] text-[18px] text-[color:var(--fg-muted)]">
              ›<PendingReporter href={nextHref} />
            </Link>
          )}
        </div>
        <span className="text-[12.5px] leading-[1.5] text-[color:var(--fg-muted)]">{copy.period.compare(monthName(prev), usd(s.previous.micro), s.previous.runs)}</span>
      </div>

      <div className="flex flex-col gap-[12px] px-[16px] pb-[28px] pt-[16px] md:px-[28px] md:pb-[40px] md:pt-[22px]">
        {part === "breakdown" ? (detail && <CostsDetail s={s} d={detail} names={names} viewerId={viewerId} month={month} env={env ?? null} keys={<><SectionHead title={copy.keys.title} meta={copy.keys.meta} /><KeyListCard read={wsRead} /></>} models={models} />) : (<>
        <div className="grid grid-cols-2 gap-[8px] md:grid-cols-4 md:gap-[12px]">
          {tiles.map((t) => (
            <div key={t.label} className="flex min-w-0 flex-col gap-[4px] rounded-[12px] border border-solid border-[color:var(--border-strong)] bg-[color:var(--surface)] px-[12px] py-[11px] md:px-[14px] md:py-[13px]">
              <span className="text-[12px] text-[color:var(--fg-muted)]">{t.label}</span>
              <span className="whitespace-nowrap font-mono text-[19px] font-medium text-[color:var(--fg)] md:text-[22px]">{t.fig}</span>
              <span className="font-mono text-[10.5px] text-[color:var(--fg-faint)]">{t.sub}</span>
            </div>
          ))}
        </div>

        <SectionHead title={copy.caps} meta={copy.capsMeta} />
        <div className="overflow-hidden rounded-[12px] border border-solid border-[color:var(--border-strong)] bg-[color:var(--surface)]">
          <CapRow
            label={copy.capRows.owner}
            figure={s.ownerMicro === null ? copy.notSet(usd(0)) : copy.of(usd(s.ownerMicro), capMicro(share))}
            sub={s.ownerMicro === null ? copy.capSub.noOwner : copy.capSub.owner}
          >
            <CapBar scale={share} segs={[{ micro: s.ownerMicro ?? 0, ink: INK.player }]} ticks={[{ micro: share, label: capMicro(share), ink: "var(--fg-muted)" }]} />
          </CapRow>
          <CapRow
            label={copy.capRows.workspace}
            source="anthropic"
            figure={wsRead.ok
              ? cap ? copy.of(usd(wsRead.totalMicro), capMicro(cap.micro)) : copy.notSet(usd(wsRead.totalMicro))
              : copy.workspaceUnread(sysUsd(ws.ledgerMicro))}
            sub={wsRead.ok ? (
              <>
                <span>{copy.capSub.workspace}</span>
                {note(cap?.note)}
                <span>{wsRead.ledgerAhead ? copy.capSub.ledgerAhead : copy.capSub.elsewhere(usd(wsRead.elsewhereMicro))}</span>
                <span>{copy.asOf(readAt(wsRead.asOf, now))}</span>
              </>
            ) : (
              <>
                <span>{unreadReason(wsRead)}</span>
                {note(cap?.note)}
              </>
            )}
            actions={s.current && <SettingAction kind="cap" label={copy.changeCap} />}
          >
            <CapBar
              scale={Math.max(cap?.micro ?? 0, wsRead.ok ? wsRead.totalMicro : 0, ws.ledgerMicro, 1)}
              segs={cap && wsRead.ok ? [
                { micro: s.player.micro, ink: INK.player },
                ...systemSegs,
                { micro: wsRead.elsewhereMicro, ink: INK.elsewhere, hatch: true },
              ] : []}
              ticks={cap && wsRead.ok ? [{ micro: cap.micro, label: capMicro(cap.micro), ink: "var(--danger)" }] : []}
            />
          </CapRow>
          <CapRow
            label={copy.capRows.org}
            source="anthropic"
            figure={wsRead.ok ? (orgCap ? copy.of(usd(wsRead.orgMicro), capMicro(orgCap.micro)) : copy.notSet(usd(wsRead.orgMicro))) : copy.orgUnread}
            sub={
              <>
                <span>{wsRead.ok ? copy.capSub.org(usd(wsRead.totalMicro), usd(wsRead.otherMicro)) : copy.capSub.orgUnread}</span>
                {note(orgCap?.note)}
              </>
            }
            actions={s.current && <SettingAction kind="org" label={copy.changeOrgCap} />}
          >
            <CapBar
              scale={Math.max(orgCap?.micro ?? 0, wsRead.ok ? wsRead.orgMicro : 0, 1)}
              segs={orgCap && wsRead.ok ? [
                { micro: wsRead.totalMicro, ink: INK.player },
                // A credit could take the rest of the org below zero; the bar draws none rather than a negative width,
                // while the line beside it still names the signed figure.
                { micro: Math.max(0, wsRead.otherMicro), ink: INK.elsewhere, hatch: true },
              ] : []}
              ticks={orgCap && wsRead.ok ? [{ micro: orgCap.micro, label: capMicro(orgCap.micro), ink: "var(--danger)" }] : []}
            />
          </CapRow>
        </div>
        <p className="m-0 text-[12.5px] leading-[1.5] text-[color:var(--fg-faint)]">{copy.capsReference}</p>


        <SectionHead title={copy.trendPlayer} />
        <Trend s={s} month={month} />
        </>)}
      </div>
    </>
  );
}
