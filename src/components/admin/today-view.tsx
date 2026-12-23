import Link from "next/link";
import type { ReactNode } from "react";
import { SectionHead } from "./costs-detail";
import { AdminIcon, IconTile, toneInk, type AdminGlyph, type Tone } from "./admin-icons";
import { LinkOutIcon } from "../ui/link-out-icon";
import { PendingReporter } from "../shell/pending-reporter";
import { adminCopy } from "../../lib/copy/admin";
import { previewScreensCopy } from "../../lib/copy/preview-screens";
import { SCREENS_PATH } from "../../lib/preview/screens";
import type { OutGroup } from "../../lib/admin/elsewhere";

const copy = adminCopy.today;

// Admin R2: the Today page, the admin's landing. A daily scan on a phone: what needs you first, then the month's money,
// the newest feedback, the flags changed lately, and the dashboards that live elsewhere. Every line links into the tab
// that holds it. R2 gives each line a glyph in the Feedback rows' tinted square, the money tiles a sparkline, the flags a
// state chip, and the dashboards a grid of link tiles, so a glance reads the kind before the words.

export type NeedRow = { icon: AdminGlyph; tone: Tone; text: string; meta: string; href: string };
export type Tile = { icon: AdminGlyph; tone: Tone; label: string; fig: string; sub: string; bar?: { pct: number; mark?: number }; spark?: number[]; delta?: { text: string; up: boolean } };
export type FeedbackLine = { id: string; kind: "problem" | "check_in"; name: string; text: string; ago: string; unread: boolean; rating?: number };
export type FlagLine = { label: string; state: "on" | "off" | "killed" | "cleared"; scope: string; when: string; href: string };

export type TodayData = {
  asOf: string;
  needs: NeedRow[];
  month: string;
  tiles: Tile[];
  feedback: { meta: string; rows: FeedbackLine[] };
  flags: FlagLine[];
  out: OutGroup[];
};

const CARD = "overflow-hidden rounded-[12px] border border-solid border-[color:var(--border-strong)] bg-[color:var(--surface)]";
const ROW = "flex items-center gap-[12px] border-0 border-t border-solid border-[color:var(--border)] px-[12px] py-[11px] no-underline first:border-t-0 md:px-[14px]";

const Chevron = () => (
  <span aria-hidden className="flex-none font-mono text-[13px] text-[color:var(--fg-faint)]">
    ›
  </span>
);

function Needs({ rows }: { rows: NeedRow[] }) {
  if (rows.length === 0) {
    return (
      <div className={`${CARD} flex items-center gap-[12px] px-[12px] py-[12px] md:px-[14px]`}>
        <IconTile name="spark" tone="success" />
        <span className="text-[14px] text-[color:var(--fg)]">{copy.nothing}</span>
      </div>
    );
  }
  return (
    <ul className={`${CARD} m-0 list-none p-0`}>
      {rows.map((r) => (
        <li key={r.text} className="contents">
          <Link href={r.href} className={ROW}>
            <IconTile name={r.icon} tone={r.tone} />
            <span className="flex min-w-0 flex-1 flex-col gap-[2px] md:flex-row md:items-baseline md:gap-[10px]">
              <span className="text-[14px] font-medium text-[color:var(--fg)]">{r.text}</span>
              <span className="font-mono text-[11px] text-[color:var(--fg-faint)]">{r.meta}</span>
            </span>
            <Chevron />
            <PendingReporter href={r.href} />
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** Day bars for the month so far, the Costs trend's By day in small, the last bar (today) at full ink. */
function Spark({ values, ink }: { values: number[]; ink: string }) {
  const max = Math.max(...values, 1);
  return (
    <div aria-hidden className="flex h-[26px] items-end gap-[2px]">
      {values.map((v, i) => (
        <span
          key={i}
          className="min-w-0 flex-1 rounded-[1.5px]"
          style={{ height: `${Math.max(8, (v / max) * 100)}%`, background: ink, opacity: i === values.length - 1 ? 1 : 0.45 }}
        />
      ))}
    </div>
  );
}

function Tiles({ tiles }: { tiles: Tile[] }) {
  return (
    <div className="grid grid-cols-2 gap-[8px] md:gap-[12px]">
      {tiles.map((t) => {
        const ink = toneInk(t.tone);
        return (
          <div key={t.label} className="flex min-w-0 flex-col gap-[6px] rounded-[12px] border border-solid border-[color:var(--border-strong)] bg-[color:var(--surface)] px-[12px] py-[11px] md:px-[14px] md:py-[13px]">
            <span className="flex items-center gap-[7px] text-[12px] text-[color:var(--fg-muted)]">
              <span style={{ color: ink }} className="inline-flex">
                <AdminIcon name={t.icon} size={14} />
              </span>
              {t.label}
            </span>
            <span className="flex flex-wrap items-baseline gap-x-[8px]">
              <span className="whitespace-nowrap font-mono text-[19px] font-medium text-[color:var(--fg)] md:text-[22px]">{t.fig}</span>
              {t.delta && (
                <span className="whitespace-nowrap font-mono text-[11px]" style={{ color: t.delta.up ? "var(--success)" : "var(--warning)" }}>
                  {t.delta.up ? "▲" : "▼"} {t.delta.text}
                </span>
              )}
            </span>
            {t.spark && <Spark values={t.spark} ink={ink} />}
            {t.bar && (
              <div className="relative my-[4px] h-[6px] rounded-[3px] bg-[color:var(--surface-sunken)]">
                <span className="absolute inset-y-0 left-0 rounded-[2px]" style={{ width: `${Math.min(t.bar.pct, 100)}%`, background: ink }} />
                {t.bar.mark !== undefined && (
                  <span className="absolute top-[-3px] h-[12px] w-[2px] bg-[color:var(--fg-muted)]" style={{ left: `${t.bar.mark}%` }} />
                )}
              </div>
            )}
            <span className="font-mono text-[10.5px] leading-[1.5] text-[color:var(--fg-faint)]">{t.sub}</span>
          </div>
        );
      })}
    </div>
  );
}

function Stars({ n }: { n: number }) {
  return (
    <span aria-label={copy.rating(n)} className="font-mono text-[10px] tracking-[1px] text-[color:var(--fact)]">
      {"◆".repeat(n)}
      <span className="text-[color:var(--border-strong)]">{"◆".repeat(5 - n)}</span>
    </span>
  );
}

function Feedback({ rows }: { rows: FeedbackLine[] }) {
  if (rows.length === 0) return <p className="m-0 text-[13.5px] text-[color:var(--fg-muted)]">{copy.feedbackNone}</p>;
  return (
    <ul className={`${CARD} m-0 list-none p-0`}>
      {rows.map((r) => (
        <li key={r.id} className="contents">
          <Link href="/admin/feedback" className={`${ROW} items-start`}>
            <span className="relative flex">
              <IconTile name={r.kind === "problem" ? "problem" : "checkin"} tone={r.kind === "problem" ? "warning" : "fact"} />
              {r.unread && <span className="absolute right-[-3px] top-[-3px] h-[8px] w-[8px] rounded-full bg-[color:var(--accent)] shadow-[0_0_0_2px_var(--surface)]" />}
            </span>
            <span className="flex min-w-0 flex-1 flex-col gap-[2px]">
              <span className="flex items-baseline gap-[8px]">
                <b className="ph-no-capture text-[13.5px] font-semibold text-[color:var(--fg)]">{r.name}</b>
                {r.rating !== undefined && <Stars n={r.rating} />}
                <small className="ml-auto font-mono text-[11px] text-[color:var(--fg-faint)]">{r.ago}</small>
              </span>
              <span className="ph-no-capture line-clamp-1 text-[13px] leading-[1.5] text-[color:var(--fg-body)]">{r.text}</span>
            </span>
            <PendingReporter href={"/admin/feedback"} />
          </Link>
        </li>
      ))}
    </ul>
  );
}

const STATE: Record<FlagLine["state"], { text: string; ink: string }> = {
  on: { text: copy.flagState.on, ink: "var(--success)" },
  off: { text: copy.flagState.off, ink: "var(--fg-muted)" },
  killed: { text: copy.flagState.killed, ink: "var(--danger)" },
  cleared: { text: copy.flagState.cleared, ink: "var(--fg-muted)" },
};

function Flags({ rows }: { rows: FlagLine[] }) {
  if (rows.length === 0) return <p className="m-0 text-[13.5px] text-[color:var(--fg-muted)]">{copy.flagsNone}</p>;
  return (
    <ul className={`${CARD} m-0 list-none p-0`}>
      {rows.map((r) => {
        const s = STATE[r.state];
        return (
          <li key={r.label + r.when} className="contents">
            <Link href={r.href} className={ROW}>
              <IconTile name="flag" tone={r.state === "on" ? "success" : r.state === "killed" ? "danger" : "muted"} />
              <span className="flex min-w-0 flex-1 flex-col gap-[4px]">
                <span className="text-[13.5px] font-medium text-[color:var(--fg)]">{r.label}</span>
                <span className="flex flex-wrap items-center gap-[8px]">
                  <span
                    className="inline-flex h-[20px] items-center gap-[5px] rounded-full border border-solid px-[8px] font-mono text-[10.5px]"
                    style={{ color: s.ink, borderColor: `color-mix(in srgb, ${s.ink} 45%, var(--border-strong))` }}
                  >
                    <i aria-hidden className="block h-[6px] w-[6px] rounded-full" style={{ background: s.ink }} />
                    {s.text} · {r.scope}
                  </span>
                  <span className="font-mono text-[11px] text-[color:var(--fg-faint)]">{r.when}</span>
                </span>
              </span>
              <Chevron />
              <PendingReporter href={r.href} />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function Elsewhere({ groups }: { groups: OutGroup[] }) {
  return (
    <div className="flex flex-col gap-[14px]">
      {groups.map((g) => (
        <div key={g.title} className="flex flex-col gap-[8px]">
          <span className="flex items-center gap-[8px] font-mono text-[10.5px] uppercase tracking-[0.08em] text-[color:var(--fg-faint)]">
            <i aria-hidden className="block h-[6px] w-[6px] rotate-45" style={{ background: toneInk(g.tone) }} />
            {g.title}
          </span>
          <ul className="m-0 grid list-none grid-cols-2 gap-[8px] p-0">
            {g.links.map((l) => (
              <li key={l.label} className="grid last:odd:col-span-2">
                <a
                  href={l.href}
                  target="_blank"
                  rel="noreferrer"
                  className="flex min-h-[92px] flex-col gap-[6px] rounded-[12px] border border-solid border-[color:var(--border-strong)] bg-[color:var(--surface)] px-[12px] py-[11px] no-underline"
                >
                  <span className="flex items-start justify-between">
                    <IconTile name={l.icon} tone={g.tone} size={28} />
                    <span className="text-[13px] text-[color:var(--fg-faint)]">
                      <LinkOutIcon />
                    </span>
                  </span>
                  <span className="text-[13.5px] font-medium leading-[1.3] text-[color:var(--fg)]">{l.label}</span>
                  <span className="font-mono text-[10.5px] leading-[1.4] text-[color:var(--fg-faint)]">{l.meta}</span>
                </a>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

function Block({ title, meta, more, children }: { title: string; meta?: string; more?: { text: string; href: string }; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-[10px]">
      <div className="flex items-baseline gap-[10px]">
        <SectionHead title={title} meta={meta} />
        {more && (
          <Link href={more.href} className="ml-auto whitespace-nowrap pt-[10px] text-[13px] text-[color:var(--accent-text)]">
            {more.text}
            <PendingReporter href={more.href} />
          </Link>
        )}
      </div>
      {children}
    </section>
  );
}

export function TodayView({ d }: { d: TodayData }) {
  const count = d.needs.length;
  return (
    <div className="flex flex-col gap-[14px] px-[16px] pb-[28px] pt-[16px] md:px-[28px] md:pb-[40px] md:pt-[22px]">
      <div className="grid grid-cols-1 gap-[14px] lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:gap-[28px]">
        <div className="flex flex-col gap-[14px]">
          <Block title={copy.needsHead(count)} meta={d.asOf}>
            <Needs rows={d.needs} />
          </Block>
          <Block title={copy.monthHead} meta={d.month} more={{ text: copy.moneyMore, href: "/admin/money" }}>
            <Tiles tiles={d.tiles} />
          </Block>
          <Block title={copy.feedbackHead} meta={d.feedback.meta} more={{ text: copy.feedbackMore, href: "/admin/feedback" }}>
            <Feedback rows={d.feedback.rows} />
          </Block>
        </div>
        <div className="flex flex-col gap-[14px]">
          <Block title={copy.flagsHead} meta={copy.flagsMeta} more={{ text: copy.flagsMore, href: "/admin/flags" }}>
            <Flags rows={d.flags} />
          </Block>
          <Block title={previewScreensCopy.title} more={{ text: previewScreensCopy.doorMore, href: SCREENS_PATH }}>
            <p className="m-0 text-[13.5px] leading-[1.6] text-[color:var(--fg-muted)]">{previewScreensCopy.door}</p>
          </Block>
          <Block title={copy.outHead} meta={copy.outMeta}>
            <Elsewhere groups={d.out} />
          </Block>
        </div>
      </div>
    </div>
  );
}
