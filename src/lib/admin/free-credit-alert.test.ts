import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const spend = vi.hoisted(() => ({ rows: [] as unknown[], told: [] as unknown[], saved: [] as unknown[] }));
const mail = vi.hoisted(() => ({ sendMail: vi.fn(), mailConfig: vi.fn() }));
const warn = vi.hoisted(() => vi.fn());

vi.mock("../../db", async () => {
  const { adminSettings } = await import("../../db/schema");
  const from = (table: unknown) =>
    table === adminSettings ? { where: async () => spend.told } : { leftJoin: () => ({ where: async () => spend.rows }) };
  const values = (row: unknown) => ({ onConflictDoUpdate: async () => { spend.saved.push(row); } });
  return { db: { select: () => ({ from }), insert: () => ({ values }) } };
});
vi.mock("../invites/mail", () => ({ sendMail: mail.sendMail, mailConfig: mail.mailConfig, mailEnv: () => ({}) }));
vi.mock("../sentry/capture", () => ({ captureServerWarning: warn, captureServerError: vi.fn() }));
vi.mock("../model/allowance", () => ({ modelOwnerUserId: () => "user_owner" }));

const { alertFreeCredits, FREE_CREDIT_ALERT_KEY, freeCreditMailBody, markReached } = await import("./free-credit-alert");

const USD = 1_000_000;
const now = new Date("2027-02-10T12:00:00Z");
const at = (dollars: number) => { spend.rows = [{ micro: String(dollars * USD), runs: 900, players: 41 }]; };

beforeEach(() => {
  spend.rows = [];
  spend.told = [];
  spend.saved = [];
  warn.mockReset();
  mail.sendMail.mockReset().mockResolvedValue({ ok: true });
  mail.mailConfig.mockReset().mockReturnValue({ origin: "https://app.example" });
  vi.stubEnv("PROBLEM_REPORT_EMAIL_TO", "owner@example.com");
});
afterEach(() => vi.unstubAllEnvs());

describe("markReached", () => {
  it("is the highest mark passed, from $75 and then $150", () => {
    expect([0, 74.99, 75, 149, 150, 400].map((d) => markReached(d * USD) / USD)).toEqual([0, 0, 75, 75, 150, 150]);
  });
});

describe("alertFreeCredits", () => {
  it("says nothing under $75", async () => {
    at(74);
    expect(await alertFreeCredits(now)).toEqual({ told: null });
    expect(mail.sendMail).not.toHaveBeenCalled();
  });

  it("mails the owner once at $75, and keeps the mark for the month", async () => {
    at(80);
    expect(await alertFreeCredits(now)).toEqual({ told: 75 });
    expect(mail.sendMail).toHaveBeenCalledTimes(1);
    expect(mail.sendMail.mock.calls[0]![1]).toMatchObject({ to: "owner@example.com", template: "free-credit-alert" });
    expect(spend.saved).toEqual([expect.objectContaining({ key: FREE_CREDIT_ALERT_KEY, month: "2027-02", valueMicroUsd: 75 * USD })]);
    spend.told = [{ mark: 75 * USD }];
    expect(await alertFreeCredits(now)).toEqual({ told: null });
    expect(mail.sendMail).toHaveBeenCalledTimes(1);
  });

  it("mails again at $150, and once alone when both were passed at once", async () => {
    at(160);
    spend.told = [{ mark: 75 * USD }];
    expect(await alertFreeCredits(now)).toEqual({ told: 150 });
    spend.told = [];
    expect(await alertFreeCredits(now)).toEqual({ told: 150 });
    expect(mail.sendMail).toHaveBeenCalledTimes(2);
  });

  it("keeps no mark when the mail did not go, so the next run tries again", async () => {
    at(80);
    mail.sendMail.mockResolvedValueOnce({ ok: false, reason: "failed" });
    expect(await alertFreeCredits(now)).toEqual({ told: null });
    expect(spend.saved).toEqual([]);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(await alertFreeCredits(now)).toEqual({ told: 75 });
  });

  it("warns when there is no address to tell", async () => {
    at(80);
    vi.stubEnv("PROBLEM_REPORT_EMAIL_TO", "");
    expect(await alertFreeCredits(now)).toEqual({ told: null });
    expect(warn).toHaveBeenCalledTimes(1);
    expect(mail.sendMail).not.toHaveBeenCalled();
  });
});

describe("freeCreditMailBody", () => {
  const facts = { micro: 80.12 * USD, runs: 900, players: 41, monthName: "February", costsUrl: "https://app.example/admin/money" };
  it("gives the figure, who it was, and the next mark", () => {
    const body = freeCreditMailBody({ ...facts, mark: 75 * USD });
    expect(body.subject).toContain("$75");
    for (const part of ["$80.12", "February", "900", "41", "$150", facts.costsUrl]) expect(body.text).toContain(part);
  });
  it("names no next mark after the last", () => {
    expect(freeCreditMailBody({ ...facts, mark: 150 * USD }).text).not.toContain("$75");
  });
});
