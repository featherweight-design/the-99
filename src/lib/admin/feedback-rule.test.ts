import { describe, expect, it } from "vitest";
import { feedbackAdminCopy } from "../copy/admin";
import { sentryIssueUrl } from "./elsewhere";
import { coerceAnswers, issueBody, parseFeedbackAccount, parseFeedbackFilter, relativeTime, summaryOf } from "./feedback-rule";

describe("parseFeedbackFilter", () => {
  it("accepts the four filters and defaults to all", () => {
    expect(parseFeedbackFilter("problem")).toBe("problem");
    expect(parseFeedbackFilter("check_in")).toBe("check_in");
    expect(parseFeedbackFilter("all")).toBe("all");
    expect(parseFeedbackFilter("done")).toBe("done");
    for (const v of [undefined, null, 3, [], {}, "", "PROBLEM", "x; drop table feedback", ["problem"]]) expect(parseFeedbackFilter(v)).toBe("all");
  });
});

const MALFORMED: unknown[] = [null, undefined, [], [1, 2], 7, "text", true, {}, { what: 3, doing: {} }, { rating: "4", uses: "Decks", pod: 1, note: [] }];

describe("coerceAnswers", () => {
  it("keeps a well-formed problem", () => {
    expect(coerceAnswers("problem", { what: "broke", doing: "saving" })).toEqual({ what: "broke", doing: "saving" });
  });
  it("never throws and returns only strings for a problem", () => {
    for (const raw of MALFORMED) {
      const a = coerceAnswers("problem", raw);
      expect(typeof a.what).toBe("string");
      expect(typeof a.doing).toBe("string");
    }
    expect(coerceAnswers("problem", { what: 3, doing: {} })).toEqual({ what: "", doing: "" });
  });
  it("caps huge strings", () => {
    const a = coerceAnswers("problem", { what: "x".repeat(50_000), doing: "y".repeat(50_000) });
    expect(a.what).toHaveLength(2000);
    expect(a.doing).toHaveLength(1000);
    const c = coerceAnswers("check_in", { note: "n".repeat(50_000), pod: "p".repeat(50_000) });
    expect(c.note).toHaveLength(1000);
    expect(c.pod.length).toBeLessThanOrEqual(64);
  });
  it("keeps a well-formed check-in and drops unknown uses", () => {
    expect(coerceAnswers("check_in", { rating: 4, uses: ["Decks", "Nope", 3, "Decks", "Friends"], pod: "Maybe", note: "fine" })).toEqual({
      rating: 4,
      uses: ["Decks", "Friends"],
      pod: "Maybe",
      note: "fine",
    });
  });
  it("accepts only an integer rating from 1 to 5", () => {
    for (const r of [0, 6, 2.5, NaN, Infinity, "4", null, [], {}, -1]) expect(coerceAnswers("check_in", { rating: r }).rating).toBeNull();
    for (const r of [1, 2, 3, 4, 5]) expect(coerceAnswers("check_in", { rating: r }).rating).toBe(r);
  });
  it("never throws on a malformed check-in and returns the shape", () => {
    for (const raw of MALFORMED) {
      const a = coerceAnswers("check_in", raw);
      expect(a.rating === null || typeof a.rating === "number").toBe(true);
      expect(Array.isArray(a.uses)).toBe(true);
      expect(typeof a.pod).toBe("string");
      expect(typeof a.note).toBe("string");
    }
  });
});

describe("summaryOf", () => {
  it("passes the unread count and rounds the average to one place", () => {
    expect(summaryOf(3, 4.26)).toEqual({ fresh: 3, avg: 4.3 });
    expect(summaryOf(0, null)).toEqual({ fresh: 0, avg: null });
    expect(summaryOf(1, NaN)).toEqual({ fresh: 1, avg: null });
  });
});

describe("relativeTime", () => {
  const now = Date.UTC(2026, 10, 10, 12, 0, 0);
  it("reads minutes, hours, yesterday, then a UTC date", () => {
    expect(relativeTime(now, now - 5 * 60_000)).toEqual({ kind: "minutes", n: 5 });
    expect(relativeTime(now, now - 10_000)).toEqual({ kind: "minutes", n: 1 });
    expect(relativeTime(now, now + 10_000)).toEqual({ kind: "minutes", n: 1 });
    expect(relativeTime(now, now - 3 * 3_600_000)).toEqual({ kind: "hours", n: 3 });
    expect(relativeTime(now, now - 30 * 3_600_000)).toEqual({ kind: "yesterday" });
    expect(relativeTime(now, now - 47 * 3_600_000)).toEqual({ kind: "yesterday" });
    expect(relativeTime(now, Date.UTC(2026, 9, 3, 23, 59))).toEqual({ kind: "date", month: 10, day: 3 });
    expect(relativeTime(now, now - 48 * 3_600_000)).toEqual({ kind: "date", month: 11, day: 8 });
  });
});

describe("parseFeedbackAccount (A6)", () => {
  it("takes a Clerk user id and nothing else", () => {
    expect(parseFeedbackAccount("user_2abcDEF123")).toBe("user_2abcDEF123");
    expect(parseFeedbackAccount("user_ab")).toBe("user_ab");
    for (const v of [undefined, null, 5, "", "user_", "abc", "user_abcdef'; drop", "user_abc def", ["user_abcdef1"]]) {
      expect(parseFeedbackAccount(v)).toBeNull();
    }
  });
});

describe("issueBody (A6)", () => {
  const words = feedbackAdminCopy.triage.issue;
  const row = {
    answers: { what: "The deck page went blank.", doing: "" },
    page: "/decks/thopter-works",
    device: "iPhone · Safari",
    digest: "a81f3c2e",
    source: "error",
    at: "2026-12-19T15:04:00.000Z",
    sentryHref: "https://fw-design.sentry.io/issues/?query=x",
  };

  it("writes the answers and the context, with not given for an empty one", () => {
    const body = issueBody(row, words);
    expect(body.startsWith(`## ${words.title}\n`)).toBe(true);
    expect(body).toContain(`**${words.what}**\n\`\`\`text\nThe deck page went blank.\n\`\`\``);
    expect(body).toContain(`**${words.doing}**\n${words.none}`);
    expect(body).toContain(`- ${words.page}: \`/decks/thopter-works\``);
    expect(body).toContain(`- ${words.error}: \`a81f3c2e\``);
    expect(body).toContain(`- ${words.sentry}: https://fw-design.sentry.io/issues/?query=x`);
    expect(body).toContain(`- ${words.filed}: \`2026-12-19\``);
    expect(issueBody({ ...row, device: null, sentryHref: null }, words)).toContain(`- ${words.device}: ${words.none}`);
  });

  it("fences what the player wrote past any backtick run, so a mention, image or heading in it stays inert", () => {
    const evil = "@featherweight-design/core ![x](https://evil.example/p.png)\n```\n## Context";
    const body = issueBody({ ...row, answers: { what: evil, doing: "" } }, words);
    expect(body).toContain(`\`\`\`\`text\n${evil}\n\`\`\`\``);
    expect(issueBody({ ...row, page: "/x`y" }, words)).toContain(`- ${words.page}: \`/xy\``);
  });

  it("takes no name, account or group, so none can reach the issue", () => {
    const withExtras = { ...row, name: "Rosa", group: "mox-boston", accountHref: "/admin/accounts/user_rosa1234" };
    expect(issueBody(withExtras, words)).not.toMatch(/Rosa|mox-boston|user_/);
  });
});

describe("sentryIssueUrl (A6)", () => {
  it("opens the event by id, else searches the digest, else nothing", () => {
    expect(sentryIssueUrl({ eventId: "0123456789abcdef0123456789abcdef", digest: "a81f" })).toMatch(/\/issues\/\?query=0123456789abcdef0123456789abcdef$/);
    expect(sentryIssueUrl({ eventId: "not-an-id", digest: "a81f" })).toMatch(/query=digest%3Aa81f$/);
    expect(sentryIssueUrl({ eventId: null, digest: null })).toBeNull();
  });
});
