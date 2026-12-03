import { describe, expect, it } from "vitest";
import { reportMailCopy } from "../copy/report";
import { MAIL_WORDS_MAX, plainWords, reportMailBody, reportMailRecipient } from "./report-mail";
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

describe("plainWords", () => {
  it("caps the length and splits a scheme so it does not autolink", () => {
    expect(plainWords("x".repeat(MAIL_WORDS_MAX + 50)).length).toBe(MAIL_WORDS_MAX + 1);
    expect(plainWords("https://evil.example")).not.toContain("://");
  });
});

describe("reportMailBody", () => {
  it("escapes the reader's words in the html and names no account", () => {
    const body = reportMailBody(report, "iPhone, Safari", "about");
    expect(body.html).not.toContain("<img");
    expect(body.html).toContain("&#60;img");
    expect(body.html).not.toContain("://");
    expect(body.text).toContain("/decks");
    expect(body.text).toContain("abc123");
    expect(body.text).toContain(`${reportMailCopy.labelDoing}: ${reportMailCopy.none}`);
    expect(body.subject).toBe(reportMailCopy.subjectOn("about", "/decks"));
  });
});
