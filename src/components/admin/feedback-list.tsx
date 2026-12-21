"use client";

import { captureClientError } from "../../lib/sentry/capture-client";
import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import Link from "next/link";
import { PendingReporter } from "../shell/pending-reporter";
import { CheckInForm } from "../feedback/check-in-form";
import { loadMore, markDone, markRead, reopen } from "../../app/admin/feedback/actions";
import type { FeedbackRead } from "../../lib/admin/feedback";
import {
  issueBody,
  relativeTime,
  summaryOf,
  type CheckInAnswers,
  type FeedbackFilter,
  type FeedbackRow,
  type ProblemAnswers,
} from "../../lib/admin/feedback-rule";
import { feedbackAdminCopy as copy } from "../../lib/copy/admin";
import { usePublishedHeight } from "./admin-head";
import { waiting } from "../ui/pending-mark";
import { RIDES_HEADER } from "../ui/under-header";
import { COPIED_MS, useCopyText } from "../ui/use-copy-text";
import { FeedbackDoneToast, type TriageToast } from "./feedback-done-toast";

// The Feedback tab (flyer trial, board 11; `Admin-Feedback.dc.html` F1 desktop, F2 phone). One component at both widths.
// The shell scrolls the document, so the pill row and summary are pinned under the head at `--admin-head-h`, as on
// Accounts.
//
// PRIVACY (the owner assumes abuse): every free-text answer and every name is rendered as a plain React text child (no
// markup, no markdown, no links) under `ph-no-capture`, so PostHog's autocapture never reads it. No email reaches this
// component: a row carries the masked name, its own uuid (also its key) and the admin account page its name links to.
//
// Triage (admin redesign A6): Open leads and Done is the fourth pill. Mark done is Instant: the row leaves the list at the
// press and a toast holds Undo; a refusal puts it back. Copy as issue (problems only) writes a GitHub issue body that
// never carries the player's name, account or group. `?account=` narrows every pill to one account.

const PIN_HEIGHT_VAR = "--admin-pin-h";
const NO_CAPTURE = "ph-no-capture";
const PILLS: { filter: FeedbackFilter; label: string; count: keyof FeedbackRead["counts"] }[] = [
  { filter: "all", label: copy.pills.all, count: "all" },
  { filter: "problem", label: copy.pills.problems, count: "problem" },
  { filter: "check_in", label: copy.pills.checkIns, count: "check_in" },
  { filter: "done", label: copy.pills.done, count: "done" },
];
const t = copy.triage;

const ICON = { width: 16, height: 16, viewBox: "0 0 20 20", fill: "none", stroke: "currentColor", strokeWidth: 1.5, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true } as const;

function ago(nowMs: number, iso: string): string {
  const t = relativeTime(nowMs, Date.parse(iso));
  switch (t.kind) {
    case "minutes":
      return copy.ago.minutes(t.n);
    case "hours":
      return copy.ago.hours(t.n);
    case "yesterday":
      return copy.ago.yesterday;
    case "date":
      return copy.ago.date(t.month, t.day);
  }
}

/** A line of a row's definition list; an empty answer draws the faint stand-in. */
function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <dt className="font-mono text-[10.5px] uppercase leading-[20px] tracking-[0.06em] text-[color:var(--fg-faint)]">{label}</dt>
      <dd className={`${NO_CAPTURE} m-0 mb-[6px] text-[color:var(--fg-body)] [overflow-wrap:anywhere] md:mb-0`}>{children}</dd>
    </>
  );
}
const Faint = ({ children }: { children: ReactNode }) => <span className="text-[color:var(--fg-faint)]">{children}</span>;

function Problem({ a }: { a: ProblemAnswers }) {
  return (
    <>
      <Field label={copy.fields.what}>{a.what || <Faint>{copy.notGiven}</Faint>}</Field>
      <Field label={copy.fields.doing}>{a.doing || <Faint>{copy.notGiven}</Faint>}</Field>
    </>
  );
}

function CheckIn({ a }: { a: CheckInAnswers }) {
  return (
    <>
      <Field label={copy.fields.rating}>
        {a.rating === null ? (
          copy.noAnswer
        ) : (
          <>
            <b className="font-medium text-[color:var(--fg)]">{a.rating}</b> {copy.ratingOf}
          </>
        )}
      </Field>
      <Field label={copy.fields.uses}>{a.uses.length ? a.uses.join(", ") : copy.noAnswer}</Field>
      <Field label={copy.fields.pod}>{a.pod || copy.noAnswer}</Field>
      <Field label={copy.fields.more}>{a.note || copy.noAnswer}</Field>
    </>
  );
}

/** Problems only, in the board's order: page path, error code, device, where it was filed from. */
function contextChips(row: FeedbackRow): string[] {
  const from = row.source === "error" ? copy.contextSource.error : row.source === "about" ? copy.contextSource.about : null;
  return [row.page, row.digest ? copy.errorDigest(row.digest) : null, row.device, from].filter((c): c is string => !!c);
}

const CHIP = "inline-flex h-[22px] items-center rounded-[5px] border border-solid bg-[color:var(--surface-sunken)] px-[7px] font-mono text-[10.5px] [overflow-wrap:anywhere]";
const TEXT_PRESS = "relative cursor-pointer border-0 bg-transparent p-0 text-[13px] text-[color:var(--accent-text)] before:absolute before:-inset-[10px] before:content-['']";

function Row({
  row,
  unread,
  nowMs,
  onOpen,
  onDone,
  onReopen,
}: {
  row: FeedbackRow;
  unread: boolean;
  nowMs: number;
  onOpen: () => void;
  onDone: () => void;
  onReopen: () => void;
}) {
  const problem = row.kind === "problem";
  const chips = problem ? contextChips(row) : [];
  const errorChip = row.digest ? copy.errorDigest(row.digest) : null;
  const [copyFailed, setCopyFailed] = useState(false);
  // A refused copy reads *Couldn't copy* for as long as *Copied* would have stood, then the label comes back.
  const failTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (failTimer.current) clearTimeout(failTimer.current); }, []);
  const { copied, copy: copyText } = useCopyText((ok) => {
    if (failTimer.current) clearTimeout(failTimer.current);
    setCopyFailed(!ok);
    if (!ok) failTimer.current = setTimeout(() => setCopyFailed(false), COPIED_MS);
  });
  return (
    <li
      data-feedback={row.id}
      data-unread={unread ? "" : undefined}
      onClick={unread ? onOpen : undefined}
      className="flex gap-[12px] border-0 border-solid border-[color:var(--border)] px-[16px] py-[14px] [border-top-width:1px] first:[border-top-width:0]"
    >
      <span
        className={`relative inline-flex h-[30px] w-[30px] flex-none items-center justify-center rounded-[8px] border border-solid ${
          problem
            ? "border-[color:color-mix(in_srgb,var(--warning)_45%,var(--border-strong))] text-[color:var(--warning)]"
            : "border-[color:color-mix(in_srgb,var(--fact)_45%,var(--border-strong))] text-[color:var(--fact)]"
        }`}
      >
        {problem ? (
          <svg {...ICON}>
            <path d="M10 2.8 17.4 16H2.6z" />
            <path d="M10 8v3.6" />
            <path d="M10 13.6v.2" />
          </svg>
        ) : (
          <svg {...ICON}>
            <path d="M3.5 4.5h13v9h-7l-3.6 2.8v-2.8H3.5z" />
          </svg>
        )}
        {unread && (
          // The unread dot is the press target for a keyboard or a screen reader; a press anywhere on the row also opens it.
          <button
            type="button"
            aria-label={copy.markReadLabel}
            className="absolute right-[-3px] top-[-3px] m-0 h-[8px] w-[8px] cursor-pointer rounded-full border-0 bg-[color:var(--accent)] p-0 shadow-[0_0_0_2px_var(--surface)] before:absolute before:inset-[-18px] before:content-['']"
          />
        )}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-[6px]">
        <div className="flex flex-wrap items-baseline gap-[8px]">
          {row.accountHref && row.name !== null ? (
            <Link
              href={row.accountHref}
              aria-label={t.accountLabel(row.name)}
              className={`${NO_CAPTURE} text-[14px] font-semibold text-[color:var(--fg)] underline decoration-[color:var(--border-strong)] underline-offset-[3px] [overflow-wrap:anywhere]`}
            >
              {row.name}
              <PendingReporter href={row.accountHref} />
            </Link>
          ) : (
            <b className={`${NO_CAPTURE} text-[14px] font-semibold text-[color:var(--fg)] [overflow-wrap:anywhere]`}>{row.name ?? copy.signedOut}</b>
          )}
          <small className="font-mono text-[11px] text-[color:var(--fg-faint)]">{problem ? copy.kinds.problem : copy.kinds.checkIn}</small>
          {row.name !== null && row.group && (
            <span className={`${NO_CAPTURE} inline-flex h-[22px] items-center rounded-[6px] border border-solid border-[color:var(--border)] bg-[color:var(--surface-rail)] px-[9px] font-mono text-[11px] text-[color:var(--fg-body)]`}>
              {row.group}
            </span>
          )}
          <small className="ml-auto font-mono text-[11px] text-[color:var(--fg-faint)]">{ago(nowMs, row.at)}</small>
        </div>
        <dl className="m-0 grid grid-cols-1 gap-x-[14px] gap-y-[2px] text-[13.5px] leading-[1.5] md:grid-cols-[150px_minmax(0,1fr)] md:gap-y-[4px]">
          {problem ? <Problem a={row.answers as ProblemAnswers} /> : <CheckIn a={row.answers as CheckInAnswers} />}
        </dl>
        {chips.length > 0 && (
          <div data-feedback-chips="" className="flex flex-wrap gap-[6px]">
            {chips.map((c, i) =>
              c === errorChip && row.sentryHref ? (
                // A6: the error chip opens Sentry's search for this report's event (else its digest), in a new tab.
                <a
                  key={i}
                  href={row.sentryHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`${c}. ${t.sentryLabel}`}
                  className={`${NO_CAPTURE} ${CHIP} border-[color:var(--border-strong)] text-[color:var(--accent-text)] no-underline`}
                >
                  {c} ↗
                </a>
              ) : (
                <span key={i} className={`${NO_CAPTURE} ${CHIP} border-[color:var(--border)] text-[color:var(--fg-muted)]`}>
                  {c}
                </span>
              ),
            )}
          </div>
        )}
        <div data-feedback-actions="" className="flex flex-wrap items-center gap-[16px] pt-[2px]">
          {row.doneAt ? (
            <>
              <span className="font-mono text-[11px] text-[color:var(--success)]">✓ {t.doneOn(ago(nowMs, row.doneAt))}</span>
              <button type="button" onClick={onReopen} className={TEXT_PRESS}>
                {t.reopen}
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={onDone}
                className="inline-flex h-[30px] cursor-pointer items-center rounded-[8px] border border-solid border-[color:var(--border-strong)] bg-transparent px-[12px] text-[13px] text-[color:var(--fg)]"
              >
                {t.markDone}
              </button>
              {problem && (
                <button type="button" onClick={() => copyText(issueBody(row, t.issue))} className={TEXT_PRESS}>
                  <span aria-live="polite">{copied ? t.copied : copyFailed ? t.copyFailed : t.copyIssue}</span>
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </li>
  );
}

export function FeedbackList({
  filter,
  account,
  read,
  nowMs,
}: {
  filter: FeedbackFilter;
  account: { id: string; name: string | null } | null;
  read: FeedbackRead;
  nowMs: number;
}) {
  const [more, setMore] = useState<FeedbackRow[]>([]);
  const [hasMore, setHasMore] = useState(read.hasMore);
  const [moreFailed, setMoreFailed] = useState(false);
  // Rows this page opened, each with the read it was opened against (as `moved` below).
  const [opened, setOpened] = useState<ReadonlyMap<string, FeedbackRead>>(new Map());
  const [loading, startLoading] = useTransition();
  const [previewing, setPreviewing] = useState(false);
  // Ids an open is in flight for, so a press on the dot (which bubbles to the row) sends one write.
  const sent = useRef(new Set<string>());
  const pinRef = useRef<HTMLDivElement>(null);
  usePublishedHeight(pinRef, PIN_HEIGHT_VAR);
  // Rows this page moved out of its list (done from an open pill, reopened from Done), so they leave at the press. Each
  // keeps the read it was moved against: a landed write refreshes the layout, and the fresh read's counts already leave
  // the row out, so only a move made against the read still drawn adjusts the pills and the summary.
  const [moved, setMoved] = useState<ReadonlyMap<string, FeedbackRead>>(new Map());
  const [toast, setToast] = useState<(TriageToast & { n: number }) | null>(null);
  const toastN = useRef(0);
  // The write each moved row is waiting on, so Undo never overtakes the Mark done it undoes.
  const writes = useRef(new Map<string, Promise<unknown>>());

  const held = [...read.rows, ...more.filter((m) => !read.rows.some((r) => r.id === m.id))];
  const rows = held.filter((r) => !moved.has(r.id));
  const gone = held.filter((r) => moved.get(r.id) === read);
  // The pills move with the rows: a row marked done leaves Open and its kind for Done, a reopened row the other way.
  const sign = filter === "done" ? 1 : -1;
  const countOf = (key: keyof FeedbackRead["counts"]) => {
    const n = key === "done" ? -sign * gone.length : sign * gone.filter((r) => key === "all" || r.kind === key).length;
    return Math.max(0, read.counts[key] + n);
  };
  const unreadOf = (r: FeedbackRow) => r.unread && !opened.has(r.id);
  // The count falls by one per row this page opened or marked done against the read still drawn; a refreshed read already
  // counts those rows read, so a stale Load more copy is never subtracted twice.
  const fresh = Math.max(0, read.fresh - held.filter((r) => r.unread && (opened.get(r.id) === read || (filter !== "done" && moved.get(r.id) === read))).length);
  const { avg } = summaryOf(fresh, read.avg);
  const summary = avg === null ? copy.summaryNoAverage(fresh) : copy.summary(fresh, avg.toFixed(1));

  const open = (id: string) => {
    if (sent.current.has(id)) return;
    sent.current.add(id);
    setOpened((prev) => new Map(prev).set(id, read));
    const revert = () => {
      sent.current.delete(id);
      setOpened((prev) => {
        const next = new Map(prev);
        next.delete(id);
        return next;
      });
    };
    markRead(id).then((res) => (res.ok ? undefined : revert()), revert);
  };

  const setMovedOne = (id: string, on: boolean) =>
    setMoved((prev) => {
      const next = new Map(prev);
      if (on) next.set(id, read);
      else next.delete(id);
      return next;
    });
  const show = (receipt: TriageToast) => setToast({ ...receipt, n: ++toastN.current });

  // Instant (A6): the row leaves at the press; a refusal puts it back with the refused toast.
  const triage = (row: FeedbackRow, write: typeof markDone, receipt: TriageToast) => {
    setMovedOne(row.id, true);
    show(receipt);
    const refused = () => {
      setMovedOne(row.id, false);
      show({ kind: "refused", id: row.id });
    };
    const pending = write(row.id).then((res) => (res.ok ? undefined : refused()), (e) => {
      captureClientError("admin.feedback-triage", e);
      refused();
    });
    writes.current.set(row.id, pending);
    void pending.finally(() => {
      if (writes.current.get(row.id) === pending) writes.current.delete(row.id);
    });
  };
  const done = (row: FeedbackRow) => triage(row, markDone, { kind: "done", id: row.id, name: row.name });
  const reopenRow = (row: FeedbackRow) => triage(row, reopen, { kind: "reopened", id: row.id });
  // Undo puts the row back where it was; true lets the toast say so.
  const undo = async (id: string): Promise<boolean> => {
    try {
      await writes.current.get(id);
      const res = await reopen(id);
      if (res.ok) setMovedOne(id, false);
      return res.ok;
    } catch (e) {
      captureClientError("admin.feedback-undo", e);
      return false;
    }
  };

  const withAccount = (href: string) => (account ? `${href}${href.includes("?") ? "&" : "?"}account=${encodeURIComponent(account.id)}` : href);
  const everyone = filter === "all" ? "/admin/feedback" : `/admin/feedback?filter=${filter}`;
  const empty = filter === "done" ? t.emptyDone : filter === "all" && countOf("done") > 0 ? t.emptyOpen : copy.empty;

  const next = () => {
    if (loading) return;
    setMoreFailed(false);
    startLoading(async () => {
      let res: Awaited<ReturnType<typeof loadMore>>;
      try {
        // A row moved out of this list on the server no longer counts toward the window's offset.
        res = await loadMore(filter, rows.length, account?.id ?? null);
      } catch (e) {
        captureClientError("admin.feedback-more", e);
        res = { ok: false };
      }
      if (!res.ok) return setMoreFailed(true);
      setMore((prev) => {
          // A row filed since the first page shifts the window: keep each row once, against every page held.
          const held = new Set([...read.rows, ...prev].map((r) => r.id));
          return [...prev, ...res.rows.filter((r) => !held.has(r.id))];
        });
      setHasMore(res.hasMore);
    });
  };

  return (
    <>
      <div
        ref={pinRef}
        {...RIDES_HEADER}
        className="sticky top-[calc(var(--header-offset,0px)+var(--admin-head-h,0px))] z-[1] flex flex-none flex-wrap items-center gap-[8px] bg-[color:var(--bg)] px-[16px] pb-[12px] pt-[16px] md:px-[28px] md:pt-[22px]"
      >
        <nav aria-label={copy.filterLabel} className="contents">
          {PILLS.map((p) => {
            const on = p.filter === filter;
            const href = withAccount(p.filter === "all" ? "/admin/feedback" : `/admin/feedback?filter=${p.filter}`);
            return (
              <Link
                key={p.filter}
                href={href}
                aria-current={on ? "page" : undefined}
                scroll={false}
                className={`relative inline-flex h-[32px] items-center gap-[7px] rounded-full border border-solid px-[12px] text-[13px] no-underline before:absolute before:inset-x-0 before:-inset-y-[7px] before:content-[''] md:before:hidden ${
                  on
                    ? "border-[color:var(--fg-faint)] bg-[color:var(--elevated)] text-[color:var(--fg)]"
                    : "border-[color:var(--border-strong)] text-[color:var(--fg-body)]"
                }`}
              >
                {p.label}
                <PendingReporter href={href} />
                <small className="font-mono text-[11px] text-[color:var(--fg-faint)]">{countOf(p.count)}</small>
              </Link>
            );
          })}
        </nav>
        <span aria-live="polite" data-testid="feedback-summary" className="font-mono text-[11px] text-[color:var(--fg-faint)] md:ml-auto">
          {summary}
        </span>
        {/* Admin redesign C7: a quiet link beside the summary, not a pill beside the filters it is not one of. */}
        <button
          type="button"
          onClick={() => setPreviewing(true)}
          className="relative ml-auto cursor-pointer border-0 bg-transparent p-0 text-[12.5px] text-[color:var(--accent-text)] before:absolute before:-inset-[10px] before:content-[''] md:ml-[16px]"
        >
          {copy.previewCheckIn}
        </button>
      </div>
      {/* Outside the pin bar: its z-[1] stacking context would hold the sheet under the header (z-[2]), hiding the sheet's top. */}
      {previewing && <CheckInForm preview onClose={() => setPreviewing(false)} />}
      {toast && <FeedbackDoneToast key={toast.n} toast={toast} onUndo={undo} onDone={() => setToast(null)} />}
      <div className="flex flex-col gap-[12px] px-[16px] pb-[28px] md:px-[28px] md:pb-[40px]">
        {account && (
          <p data-feedback-account="" className="m-0 flex flex-wrap items-baseline gap-x-[12px] text-[13px] leading-[1.6] text-[color:var(--fg-body)]">
            <span className={NO_CAPTURE}>{account.name ? t.accountLine(account.name) : t.accountLineUnnamed}</span>
            <Link href={everyone} scroll={false} className="text-[color:var(--accent-text)]">
              {t.accountClear}
              <PendingReporter href={everyone} />
            </Link>
          </p>
        )}
        {rows.length === 0 ? (
          <p className="m-0 text-pretty text-[13px] leading-[1.6] text-[color:var(--fg-muted)]">{empty}</p>
        ) : (
          <ul aria-label={copy.listLabel} className="m-0 list-none overflow-clip rounded-[12px] border border-solid border-[color:var(--border-strong)] bg-[color:var(--surface)] p-0">
            {rows.map((r) => (
              <Row
                key={r.id}
                row={r}
                unread={unreadOf(r)}
                nowMs={nowMs}
                onOpen={() => open(r.id)}
                onDone={() => done(r)}
                onReopen={() => reopenRow(r)}
              />
            ))}
          </ul>
        )}
        {moreFailed && <p className="m-0 text-[13px] leading-[1.6] text-[color:var(--warning)]">{copy.loadFailed}</p>}
        {hasMore && (
          <button
            type="button"
            onClick={next}
            {...waiting(loading)}
            className="inline-flex h-[44px] cursor-pointer items-center justify-center self-start rounded-[8px] border border-solid border-[color:var(--border-strong)] bg-transparent px-[18px] text-[13.5px] font-medium text-[color:var(--fg)] md:h-[38px]"
          >
            {copy.loadMore}
          </button>
        )}
      </div>
    </>
  );
}
