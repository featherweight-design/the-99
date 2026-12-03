import { afterEach, describe, expect, it, vi } from "vitest";
import { reportMailCopy } from "../copy/report";
import { MAIL_WORDS_MAX, defangHtml, mailProblemReport, plainWords, reportMailBody, reportMailRecipient } from "./report-mail";
import type { ParsedReport } from "./report-rule";

const report: ParsedReport = {
  what: "<img src=x onerror=alert(1)> see https://evil.example/a",
  doing: null,
  page: "/decks",
  source: "about",
  digest: "abc123",
  sentryEventId: null,
};

describe("reportMailRecipient", () => {
  it("takes an address and nothing else", () => {
    expect(reportMailRecipient(" owner@example.com ")).toBe("owner@example.com");
    expect(reportMailRecipient(undefined)).toBeNull();
    expect(reportMailRecipient("")).toBeNull();
    expect(reportMailRecipient("a@b.com, c@d.com")).toBeNull();
    expect(reportMailRecipient("Name <a@b.com>")).toBeNull();
  });
});

const sent = vi.hoisted(() => ({ sendMail: vi.fn(), mailConfig: vi.fn(), warn: vi.fn(), error: vi.fn() }));
vi.mock("../invites/mail", () => ({ sendMail: sent.sendMail, mailConfig: sent.mailConfig, mailEnv: () => ({}) }));
vi.mock("../sentry/capture", () => ({ captureServerWarning: sent.warn, captureServerError: sent.error }));

describe("plainWords", () => {
  it("caps the length", () => {
    expect(plainWords("x".repeat(MAIL_WORDS_MAX + 50)).length).toBe(MAIL_WORDS_MAX + 1);
  });
});

describe("defangHtml", () => {
  it("leaves nothing a mail client would link: a scheme, www text, a domain or mailto", () => {
    const out = defangHtml("https://a.example/x www.b.example c.example/p mailto:d@e.example");
    expect(out).not.toMatch(/:\/\/|www\.b|c\.example|mailto:d|d@e/);
    expect(out.replaceAll("\u200b", "")).toBe("https://a.example/x www.b.example c.example/p mailto:d@e.example");
  });
});

describe("mailProblemReport", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetAllMocks();
  });

  it("sends nothing while the recipient variable is unset", async () => {
    vi.stubEnv("PROBLEM_REPORT_EMAIL_TO", "");
    await mailProblemReport(report, null, "about");
    expect(sent.sendMail).not.toHaveBeenCalled();
  });

  it("sends one mail to the recipient, and a refusal or a throw never escapes", async () => {
    vi.stubEnv("PROBLEM_REPORT_EMAIL_TO", "owner@example.com");
    sent.sendMail.mockResolvedValueOnce({ ok: false, reason: "limited", waitSec: 60 });
    await expect(mailProblemReport(report, null, "about")).resolves.toBeUndefined();
    expect(sent.sendMail).toHaveBeenCalledWith(undefined, expect.objectContaining({ to: "owner@example.com", template: "problem-report" }));
    expect(sent.warn).not.toHaveBeenCalled();
    sent.sendMail.mockResolvedValueOnce({ ok: false, reason: "failed" });
    await mailProblemReport(report, null, "about");
    expect(sent.warn).toHaveBeenCalledTimes(1);
    sent.sendMail.mockRejectedValueOnce(new Error("down"));
    await expect(mailProblemReport(report, null, "about")).resolves.toBeUndefined();
    expect(sent.error).toHaveBeenCalledTimes(1);
  });
});

describe("reportMailBody", () => {
  it("escapes the reader's words in the html and names no account", () => {
    const body = reportMailBody(report, "iPhone, Safari", "about");
    expect(body.html).not.toContain("<img");
    expect(body.html).toContain("&#60;img");
    expect(body.html).not.toContain("://");
    expect(body.text).toContain("https://evil.example/a");
    expect(body.text).toContain("/decks");
    expect(body.text).toContain("abc123");
    expect(body.text).toContain(`${reportMailCopy.labelDoing}: ${reportMailCopy.none}`);
    expect(body.subject).toBe(reportMailCopy.subjectOn("about", "/decks"));
  });
});
