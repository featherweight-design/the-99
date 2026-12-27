import { and, eq, gte, isNull, lt, ne, notInArray, or, sql } from "drizzle-orm";
import { db } from "../../db";
import { adminSettings, creditGrants, modelCalls } from "../../db/schema";
import { freeCreditAlertCopy as copy } from "../copy/free-credit-alert";
import { escapeHtml } from "../email/shell";
import { reportMailRecipient } from "../feedback/report-mail";
import { mailConfig, mailEnv, sendMail } from "../invites/mail";
import { modelOwnerUserId } from "../model/allowance";
import { PAID_SOURCES } from "../model/credit-rule";
import { usdToMicro } from "../model/spend-rule";
import { captureServerWarning } from "../sentry/capture";
import { monthOf, monthParam, monthStart, shiftMonth, usd } from "./costs-rule";

/**
 * Tells the owner by email when the month's free credits have cost $75, and again at $150 (Hugh, 2026-12-27). It only
 * tells: nothing here limits, slows or pauses a player (he turned a pause down on 2026-12-26). SERVER-ONLY. The hourly
 * invite sweep calls it. The month is the UTC one, as the bill's is.
 *
 * FREE is every player run no purchase funded: the free allowance, and a welcome, earned or gift lot (`PAID_SOURCES` is
 * the rest). The owner's own runs have their own share (`OWNER_SHARE_USD`) and are left out. A refunded run counts, since
 * its tokens were billed.
 *
 * The highest mark told is kept in `admin_settings`, one row a month, written only once the mail was taken. A mail that
 * failed is tried again on the next run.
 */
export const FREE_CREDIT_MARKS_USD = [75, 150] as const;
export const FREE_CREDIT_ALERT_KEY = "free_credit_alert_usd";

/** The highest mark `micro` has reached, in micro-dollars; 0 below the first. */
export function markReached(micro: number): number {
  return Math.max(0, ...FREE_CREDIT_MARKS_USD.map(usdToMicro).filter((mark) => micro >= mark));
}

/** The month's free runs: their cost, how many, and by how many players. */
export function freeSpendQuery(start: Date, end: Date, ownerId: string | null) {
  return db
    .select({
      micro: sql<string>`coalesce(sum(${modelCalls.costMicroUsd}), 0)`,
      runs: sql<number>`count(*)::int`,
      players: sql<number>`count(distinct ${modelCalls.userId})::int`,
    })
    .from(modelCalls)
    .leftJoin(creditGrants, eq(creditGrants.id, modelCalls.creditGrantId))
    .where(and(
      gte(modelCalls.createdAt, start),
      lt(modelCalls.createdAt, end),
      eq(modelCalls.origin, "player"),
      or(isNull(modelCalls.creditGrantId), notInArray(creditGrants.source, [...PAID_SOURCES])),
      ownerId ? ne(modelCalls.userId, ownerId) : undefined,
    ));
}

export type FreeCreditMail = { micro: number; runs: number; players: number; mark: number; monthName: string; costsUrl: string };

const markText = (mark: number) => `$${mark / usdToMicro(1)}`;

/** One mail: the figure, who it was, and that nothing changed. The html is the same lines, escaped. */
export function freeCreditMailBody({ micro, runs, players, mark, monthName, costsUrl }: FreeCreditMail): { subject: string; text: string; html: string } {
  const next = FREE_CREDIT_MARKS_USD.map(usdToMicro).find((m) => m > mark);
  const lines = [
    copy.spent(usd(micro), monthName),
    copy.who(runs, players),
    copy.unchanged,
    next === undefined ? copy.last : copy.next(markText(next)),
    copy.costs(costsUrl),
  ];
  const paragraphs = lines.map((line) => `<p>${escapeHtml(line)}</p>`).join("");
  return {
    subject: copy.subject(markText(mark), monthName),
    text: lines.join("\n\n"),
    html: `<div style="font:15px/1.6 -apple-system,Segoe UI,Helvetica,Arial,sans-serif">${paragraphs}</div>`,
  };
}

/** `told`: the mark mailed by this run, in dollars, or null when there was nothing new to say or the mail did not go. */
export async function alertFreeCredits(now: Date = new Date()): Promise<{ told: number | null }> {
  const month = monthOf(now);
  const key = monthParam(month);
  const [spend] = await freeSpendQuery(monthStart(month), monthStart(shiftMonth(month, 1)), modelOwnerUserId());
  const micro = Number(spend?.micro ?? 0);
  const mark = markReached(micro);
  if (!spend || mark === 0) return { told: null };
  const [last] = await db
    .select({ mark: adminSettings.valueMicroUsd })
    .from(adminSettings)
    .where(and(eq(adminSettings.key, FREE_CREDIT_ALERT_KEY), eq(adminSettings.month, key)));
  if ((last?.mark ?? 0) >= mark) return { told: null };

  const to = reportMailRecipient(process.env.PROBLEM_REPORT_EMAIL_TO);
  const config = mailConfig(mailEnv());
  if (!to || !config) {
    captureServerWarning("free-credit-alert", "Free credit alert has no address or mail set up");
    return { told: null };
  }
  const monthName = now.toLocaleDateString("en-US", { month: "long", timeZone: "UTC" });
  const body = freeCreditMailBody({ micro, runs: spend.runs, players: spend.players, mark, monthName, costsUrl: `${config.origin}/admin/money` });
  const sent = await sendMail(config, { to, ...body, template: "free-credit-alert" });
  if (!sent.ok) {
    captureServerWarning("free-credit-alert", "Free credit alert mail not sent", { reason: sent.reason });
    return { told: null };
  }
  const row = { valueMicroUsd: mark, asOf: now.toISOString().slice(0, 10), updatedBy: "system", updatedAt: now };
  await db
    .insert(adminSettings)
    .values({ key: FREE_CREDIT_ALERT_KEY, month: key, ...row })
    .onConflictDoUpdate({ target: [adminSettings.key, adminSettings.month], set: row });
  return { told: mark / usdToMicro(1) };
}
