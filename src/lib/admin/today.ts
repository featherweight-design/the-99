import { and, desc, eq, gte, inArray, isNull, sql } from "drizzle-orm";
import { db } from "../../db";
import { adminEvents, flagGroups, flagOverrides, lorePieces, playerFeedback } from "../../db/schema";
import { adminCopy, feedbackAdminCopy, flagCopy } from "../copy/admin";
import { isSwitchName, type SwitchName } from "../flags/registry";
import { arcWeekOn, upcomingMondays } from "../lore/schedule";
import { shortDay } from "../lore/view";
import { disputesQuery, paymentAttention, revenueQuery } from "../payments/admin-read";
import { money, revenueOf } from "../payments/admin-read-rule";
import { listAccounts } from "./accounts";
import { loadCosts } from "./costs";
import { daysIn, monthOf, monthParam, monthStart, shiftMonth, usd, type CostSummary, type MonthKey } from "./costs-rule";
import { elsewhereGroups } from "./elsewhere";
import { readFeedback } from "./feedback";
import { relativeTime, type CheckInAnswers, type FeedbackRow, type ProblemAnswers } from "./feedback-rule";
import { readAppCost, type AppCost } from "./fwd-costs";
import { namesFor } from "./names";
import type { FeedbackLine, FlagLine, NeedRow, Tile, TodayData } from "../../components/admin/today-view";

/**
 * `/admin`, Today (admin redesign A1–A4, B2–B4): what needs the owner, the month's money, the newest feedback, the
 * flags changed in the last week, and the dashboards elsewhere. SERVER-ONLY, behind the page's `requireAdmin()`. Each
 * read settles on its own, so a slow or failed one drops its line (or reads "not read") rather than taking Today down.
 */

const copy = adminCopy.today;
const DAY_MS = 86_400_000;
/** A cap past this share of itself is a line in Needs you (A2). */
export const CAP_ALERT = 0.8;

const utcMonthName = (m: MonthKey) => new Intl.DateTimeFormat("en-US", { month: "long", timeZone: "UTC" }).format(new Date(Date.UTC(m.year, m.month, 1)));
const utcMonthShort = (m: MonthKey) => new Intl.DateTimeFormat("en-US", { month: "short", timeZone: "UTC" }).format(new Date(Date.UTC(m.year, m.month, 1)));
const utcDay = (d: Date) => new Intl.DateTimeFormat("en-US", { day: "numeric", month: "short", timeZone: "UTC" }).format(d);
const utcTime = (d: Date) => `${new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "UTC" }).format(d)} UTC`;

/** Pure: how long ago, in the Feedback tab's words. */
export function agoText(nowMs: number, thenMs: number): string {
  const t = relativeTime(nowMs, thenMs);
  switch (t.kind) {
    case "minutes":
      return feedbackAdminCopy.ago.minutes(t.n);
    case "hours":
      return feedbackAdminCopy.ago.hours(t.n);
    case "yesterday":
      return feedbackAdminCopy.ago.yesterday;
    default:
      return feedbackAdminCopy.ago.date(t.month, t.day);
  }
}

const pct = (part: number, whole: number) => Math.round((part / whole) * 100);

export type CapRead = { name: string; spentMicro: number; capMicro: number };

/** Pure: every cap at or past `CAP_ALERT` of itself, as Needs you lines. */
export function capNeeds(caps: readonly CapRead[]): NeedRow[] {
  return caps
    .filter((c) => c.capMicro > 0 && c.spentMicro >= c.capMicro * CAP_ALERT)
    .map((c) => ({
      icon: "cap",
      tone: c.spentMicro >= c.capMicro ? "danger" : "warning",
      text: copy.needs.cap(c.name, pct(c.spentMicro, c.capMicro)),
      meta: copy.needs.capMeta(usd(c.spentMicro), usd(c.capMicro)),
      href: "/admin/money",
    }));
}

/** Pure: the three caps the Spend view draws, as this month reads them. */
export function capsOf(s: CostSummary): CapRead[] {
  const out: CapRead[] = [];
  if (s.ownerMicro !== null && s.ownerShareMicro > 0) out.push({ name: adminCopy.costs.capRows.owner, spentMicro: s.ownerMicro, capMicro: s.ownerShareMicro });
  const read = s.workspace.read;
  if (read.ok) {
    const ws = s.settings.account_cap_usd;
    if (ws) out.push({ name: adminCopy.costs.capRows.workspace, spentMicro: read.totalMicro, capMicro: ws.micro });
    const org = s.settings.org_cap_usd;
    if (org) out.push({ name: adminCopy.costs.capRows.org, spentMicro: read.orgMicro, capMicro: org.micro });
  }
  return out;
}

type Usd = { netCents: number; payments: number } | null;

/** Pure: the four This month tiles (A3, B3). Money is USD only; another currency stays on Revenue. */
export function tilesOf(input: { s: CostSummary; paid: Usd; previousPaid: Usd; previous: MonthKey; app: AppCost | null }): Tile[] {
  const { s, paid, previousPaid, app } = input;
  const read = s.workspace.read;
  const spent = read.ok ? read.totalMicro : s.calls.micro;
  const pace = s.current && s.elapsed > 0 ? Math.round((spent / s.elapsed) * s.daysInMonth) : null;
  const wsCap = s.settings.account_cap_usd?.micro ?? null;
  const spend: Tile = {
    icon: "spark",
    tone: "accent",
    label: copy.tiles.spend,
    fig: usd(spent),
    sub: wsCap ? copy.tiles.spendSub(pace === null ? null : usd(pace), pct(spent, wsCap), usd(wsCap)) : copy.tiles.spendSubNoCap(pace === null ? null : usd(pace)),
    spark: s.callsByDay,
    ...(wsCap ? { bar: { pct: pct(spent, wsCap), ...(pace !== null ? { mark: Math.min(100, pct(pace, wsCap)) } : {}) } } : {}),
  };
  const net = paid?.netCents ?? 0;
  const before = previousPaid?.netCents ?? 0;
  const paidTile: Tile = {
    icon: "coin",
    tone: "success",
    label: copy.tiles.paid,
    fig: money(net, "usd"),
    sub: copy.tiles.paidSub(paid?.payments ?? 0),
    ...(before !== net ? { delta: { text: copy.tiles.delta(money(Math.abs(net - before), "usd"), utcMonthShort(input.previous)), up: net > before } } : {}),
  };
  // Net less model spend: cents against micro-dollars, both to cents.
  const marginCents = net - Math.round(spent / 10_000);
  const kept = net > 0 ? Math.max(0, pct(marginCents, net)) : null;
  const margin: Tile = {
    icon: "scale",
    tone: marginCents >= 0 ? "fact" : "danger",
    label: copy.tiles.margin,
    fig: marginCents < 0 ? `−${money(-marginCents, "usd")}` : money(marginCents, "usd"),
    sub: copy.tiles.marginSub(kept),
    ...(kept !== null ? { bar: { pct: kept } } : {}),
  };
  const costs: Tile = app
    ? {
        icon: "receipt",
        tone: "muted",
        label: copy.tiles.costs,
        fig: `$${app.usd.toFixed(2)}`,
        sub: app.budgetUsd ? copy.tiles.costsSub(`$${app.budgetUsd}`, utcDay(new Date(app.at))) : utcDay(new Date(app.at)),
        ...(app.budgetUsd ? { bar: { pct: pct(app.usd, app.budgetUsd) } } : {}),
      }
    : { icon: "receipt", tone: "muted", label: copy.tiles.costs, fig: copy.tiles.costsUnread, sub: copy.tiles.costsUnreadSub };
  return [spend, paidTile, margin, costs];
}

const feedbackText = (r: FeedbackRow) => (r.kind === "problem" ? (r.answers as ProblemAnswers).what : (r.answers as CheckInAnswers).note);

/** Pure: the newest rows as Today's lines. */
export function feedbackLines(rows: readonly FeedbackRow[], nowMs: number): FeedbackLine[] {
  return rows.map((r) => {
    const rating = r.kind === "check_in" ? (r.answers as CheckInAnswers).rating : null;
    return {
      id: r.id,
      kind: r.kind,
      name: r.name ?? feedbackAdminCopy.signedOut,
      text: feedbackText(r) || feedbackAdminCopy.noAnswer,
      ago: agoText(nowMs, Date.parse(r.at)),
      unread: r.unread,
      ...(rating !== null ? { rating } : {}),
    };
  });
}

/** One read per line of Needs you, each its own statement so one failing never drops the rest. */
async function readAttention(now: Date) {
  const [problems] = await settle(db
    .select({
      n: sql<number>`(count(*) filter (where ${playerFeedback.kind} = 'problem'))::int`,
      fresh: sql<number>`count(*)::int`,
      newest: sql<string | null>`max(${playerFeedback.createdAt}) filter (where ${playerFeedback.kind} = 'problem')`,
    })
    .from(playerFeedback)
    .where(isNull(playerFeedback.readAt))) ?? [];
  const killed = (await settle(db.select({ name: flagOverrides.switchName }).from(flagOverrides).where(eq(flagOverrides.value, "killed")))) ?? [];
  const payments = (await settle(paymentAttention())) ?? { openDisputes: 0, paused: 0 };
  return {
    problems: problems?.n ?? 0,
    unread: problems?.fresh ?? 0,
    problemsNewest: problems?.newest ? new Date(problems.newest).getTime() : null,
    killed: killed.map((k) => k.name).filter(isSwitchName),
    paused: payments.paused,
    openDisputes: payments.openDisputes,
    nowMs: now.getTime(),
  };
}

/** Next Monday's Lore slot, when it has no piece or only a draft (A2). */
async function readLoreNeed(now: Date): Promise<NeedRow | null> {
  const [monday] = upcomingMondays(now, 1);
  if (!monday) return null;
  const at = arcWeekOn(monday);
  if (!at) return null;
  const [piece] = await db
    .select({ id: lorePieces.id, state: lorePieces.state })
    .from(lorePieces)
    .where(and(eq(lorePieces.arcId, at.arc.id), eq(lorePieces.week, at.week)))
    .limit(1);
  const day = shortDay(monday);
  if (!piece) return { icon: "lore", tone: "accent", text: copy.needs.loreEmpty, meta: copy.needs.loreMeta(day), href: `/admin/lore/new?arc=${encodeURIComponent(at.arc.id)}&week=${at.week}` };
  if (piece.state === "draft") return { icon: "lore", tone: "accent", text: copy.needs.lore, meta: copy.needs.loreMeta(day), href: `/admin/lore/${piece.id}` };
  return null;
}

/** The override writes of the last week, newest first (A1 Flags changed lately). */
async function readFlagChanges(now: Date) {
  return db
    .select({ at: adminEvents.at, kind: adminEvents.kind, actorId: adminEvents.actorId, name: adminEvents.switchName, scope: adminEvents.scope, value: adminEvents.newValue, group: flagGroups.name })
    .from(adminEvents)
    .leftJoin(flagGroups, eq(flagGroups.id, adminEvents.groupId))
    .where(and(inArray(adminEvents.kind, ["override_set", "override_cleared"]), gte(adminEvents.at, new Date(now.getTime() - 7 * DAY_MS))))
    .orderBy(desc(adminEvents.at))
    .limit(5);
}

async function readUsd(month: MonthKey): Promise<Usd> {
  const rows = revenueOf(await revenueQuery(monthStart(month), monthStart(shiftMonth(month, 1))));
  const r = rows.find((x) => x.currency.toLowerCase() === "usd");
  return r ? { netCents: r.netCents, payments: r.payments } : null;
}

const settle = <T,>(p: Promise<T>): Promise<T | null> => p.catch(() => null);

export async function loadToday(now: Date = new Date()): Promise<TodayData> {
  const month = monthOf(now);
  const previous = shiftMonth(month, -1);
  const [costs, paid, previousPaid, disputes, attention, lore, changes, feedback, app, accounts] = await Promise.all([
    settle(loadCosts(month, now)),
    settle(readUsd(month)),
    settle(readUsd(previous)),
    settle(disputesQuery(monthStart(month), monthStart(shiftMonth(month, 1)))),
    settle(readAttention(now)),
    settle(readLoreNeed(now)),
    settle(readFlagChanges(now)),
    settle(readFeedback({ limit: 3 })),
    readAppCost(monthParam(month)),
    settle(listAccounts()),
  ]);
  const open = (disputes ?? []).filter((d) => d.status === "open");
  const names = namesFor(
    [...open.flatMap((d) => (d.userId ? [d.userId] : [])), ...(changes ?? []).map((c) => c.actorId)],
    accounts?.accounts ?? [],
  );

  const needs: NeedRow[] = [];
  if (attention && attention.problems > 0) {
    needs.push({
      icon: "problem",
      tone: "warning",
      text: copy.needs.problems(attention.problems),
      meta: attention.problemsNewest ? copy.needs.newest(agoText(attention.nowMs, attention.problemsNewest)) : "",
      href: "/admin/feedback?filter=problem",
    });
  }
  if (open.length > 0) {
    const first = open[0];
    needs.push({
      icon: "dispute",
      tone: "danger",
      text: copy.needs.disputes(open.length),
      meta: copy.needs.disputeMeta(first.amountCents !== null ? money(first.amountCents, first.currency ?? "usd") : "", first.userId ? (names[first.userId] ?? null) : null),
      href: "/admin/money?view=revenue",
    });
  }
  if (attention && attention.paused > 0) {
    needs.push({ icon: "dispute", tone: "warning", text: copy.needs.paused(attention.paused), meta: copy.needs.pausedMeta, href: "/admin/money?view=revenue" });
  }
  if (attention && attention.killed.length > 0) {
    const labels = attention.killed.map((n: SwitchName) => flagCopy[n].label).join(", ");
    needs.push({ icon: "flag", tone: "danger", text: copy.needs.killed(attention.killed.length), meta: labels, href: attention.killed.length === 1 ? `/admin/flags/${attention.killed[0]}` : "/admin/flags" });
  }
  if (lore) needs.push(lore);
  if (costs) {
    needs.push(...capNeeds(capsOf(costs.summary)));
    const read = costs.summary.workspace.read;
    if (!read.ok && read.kind !== "no_key") needs.push({ icon: "cap", tone: "muted", text: copy.needs.anthropic, meta: copy.needs.anthropicMeta, href: "/admin/money" });
  }
  if (accounts?.clerk === "down") needs.push({ icon: "newcomer", tone: "muted", text: copy.needs.clerk, meta: copy.needs.clerkMeta, href: "/admin/accounts" });

  const flags: FlagLine[] = (changes ?? []).flatMap((c) => {
    if (!c.name || !isSwitchName(c.name)) return [];
    const state = c.kind === "override_cleared" ? "cleared" : c.value === "on" || c.value === "off" || c.value === "killed" ? c.value : null;
    if (!state) return [];
    const scope = c.scope === "group" ? (c.group ?? copy.flagScope.deletedGroup) : c.scope === "user" ? copy.flagScope.user : copy.flagScope.app;
    return [{ label: flagCopy[c.name].label, state, scope, when: copy.flagWhen(names[c.actorId] ?? "", utcDay(c.at)), href: `/admin/flags/${c.name}` }];
  });

  const fb = feedback ? { meta: copy.feedbackMeta(feedback.fresh, feedback.avg === null ? null : (Math.round(feedback.avg * 10) / 10).toString()), rows: feedbackLines(feedback.rows, now.getTime()) } : { meta: "", rows: [] };

  return {
    asOf: copy.asOf(utcTime(now)),
    needs,
    month: copy.month(utcMonthName(month), now.getUTCDate(), daysIn(month)),
    tiles: costs ? tilesOf({ s: costs.summary, paid, previousPaid, previous, app }) : [],
    feedback: fb,
    flags,
    out: elsewhereGroups({ param: monthParam(month), name: utcMonthName(month) }),
  };
}

/**
 * The head's counts on every admin page (B1): Feedback's unread rows, and whether any of the cheap Needs you lines holds
 * (problem reports, an open dispute, a paused buyer, a killed flag) for Today's ◆. Database only; caps and the
 * Anthropic and Clerk reads wait for Today itself. A failed read draws no count.
 */
export async function adminHeadCounts(): Promise<{ feedback: number; needs: boolean }> {
  try {
    const a = await readAttention(new Date());
    return { feedback: a.unread, needs: a.problems > 0 || a.openDisputes > 0 || a.paused > 0 || a.killed.length > 0 };
  } catch {
    return { feedback: 0, needs: false };
  }
}
