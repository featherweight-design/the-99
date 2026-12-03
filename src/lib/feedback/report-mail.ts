// The owner's email for a problem report (C4, walkthrough 12.4). The report is already saved before this runs; the mail is a
// courtesy that fires after the response and never blocks or fails the form. It carries the page, the coarse device, the
// error ids and the reader's words, and never a user id, an email address or a name. The reader's words are plain text:
// escaped, capped, and kept from autolinking.

import { escapeHtml } from "../email/shell";
import { mailConfig, mailEnv, sendMail } from "../invites/mail";
import { reportMailCopy as copy } from "../copy/report";
import type { ParsedReport } from "./report-rule";

/** The longest a reader's box reaches the mail; the form's own caps are looser (`WHAT_MAX`, `DOING_MAX`). */
export const MAIL_WORDS_MAX = 1200;

/** The owner's address from `PROBLEM_REPORT_EMAIL_TO`, or null (unset, or not an address): nothing is mailed then. */
export function reportMailRecipient(raw: string | undefined): string | null {
  const to = raw?.trim();
  return to && /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(to) ? to : null;
}

/** A reader's words as safe plain text: capped, and a scheme's slashes split so a mail client does not link it. */
export function plainWords(text: string): string {
  const capped = text.length > MAIL_WORDS_MAX ? `${text.slice(0, MAIL_WORDS_MAX)}…` : text;
  return capped.replace(/:\/\//g, ":​//");
}

/** The mail's subject, text and html for one report. The html is the same text, escaped, in one pre-wrapped block. */
export function reportMailBody(report: ParsedReport, device: string | null, source: string): { subject: string; text: string; html: string } {
  const none = copy.none;
  const rows: [string, string][] = [
    [copy.labelWhat, plainWords(report.what)],
    [copy.labelDoing, report.doing ? plainWords(report.doing) : none],
    [copy.labelPage, report.page ?? none],
    [copy.labelDevice, device ?? none],
    [copy.labelError, report.digest ?? none],
    [copy.labelSentry, report.sentryEventId ?? none],
  ];
  const text = `${rows.map(([label, value]) => `${label}: ${value}`).join("\n\n")}\n\n${copy.footer}`;
  return {
    subject: report.page ? copy.subjectOn(source, report.page) : copy.subject(source),
    text,
    html: `<pre style="font:14px/1.5 -apple-system,Segoe UI,Helvetica,Arial,sans-serif;white-space:pre-wrap;margin:0">${escapeHtml(text)}</pre>`,
  };
}

/** Mail one saved report to the owner. Never throws: a failed send is a warning in the logs and the report is already stored. */
export async function mailProblemReport(report: ParsedReport, device: string | null, source: string): Promise<void> {
  try {
    const to = reportMailRecipient(process.env.PROBLEM_REPORT_EMAIL_TO);
    if (!to) return;
    const config = mailConfig(mailEnv());
    const result = await sendMail(config, { to, ...reportMailBody(report, device, source), template: "problem-report" });
    if (!result.ok) console.warn(`[report] mail not sent reason=${result.reason}`);
  } catch {
    console.warn("[report] mail not sent reason=error");
  }
}
