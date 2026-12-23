import { beforeEach, describe, expect, it, vi } from "vitest";
const refusal = vi.hoisted(() => vi.fn());
vi.mock("./mail-limits", () => ({ mailRefusal: refusal }));
const survived = vi.hoisted(() => vi.fn());
vi.mock("../sentry/survived", () => ({ reportSurvived: survived }));
import { mailConfig, RESEND_URL, sendMail } from "./mail";
import { friendLinkCopy } from "../copy/friend-links";

const SECRET = "ab".repeat(32);
const FULL = { RESEND_API_KEY: "re_test_123", INVITE_EMAIL_FROM: "Fixture Sender <invites@mail.the-99.dev>", INVITE_CODE_SECRET: SECRET, APP_ORIGIN: "https://the-99.dev" };
const MAIL = { to: "new@x.dev", subject: friendLinkCopy.sheet.codeKicker, text: "123456", html: "<p>123456</p>" };

describe("mailConfig", () => {
  it("is configured only with the key, a sender address and the code secret", () => {
    expect(mailConfig(FULL)).toEqual({ apiKey: "re_test_123", from: "Fixture Sender <invites@mail.the-99.dev>", origin: "https://the-99.dev" });
    expect(mailConfig({ ...FULL, INVITE_EMAIL_FROM: "invites@mail.the-99.dev" })).not.toBeNull();
  });

  it("says once, without the value, that a malformed APP_ORIGIN refused the mail", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    mailConfig({ ...FULL, APP_ORIGIN: "http://secret-host.example" });
    mailConfig({ ...FULL, APP_ORIGIN: "http://secret-host.example" });
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls.flat().join(" ")).toContain("APP_ORIGIN");
    expect(warn.mock.calls.flat().join(" ")).not.toContain("secret-host");
    warn.mockRestore();
  });

  it("is null, failing closed, when any part is missing or malformed", () => {
    expect(mailConfig({})).toBeNull();
    expect(mailConfig({ ...FULL, RESEND_API_KEY: undefined })).toBeNull();
    expect(mailConfig({ ...FULL, RESEND_API_KEY: "sk_live_x" })).toBeNull();
    expect(mailConfig({ ...FULL, RESEND_API_KEY: "  " })).toBeNull();
    expect(mailConfig({ ...FULL, INVITE_EMAIL_FROM: undefined })).toBeNull();
    expect(mailConfig({ ...FULL, INVITE_EMAIL_FROM: "Fixture Sender" })).toBeNull();
    expect(mailConfig({ ...FULL, INVITE_EMAIL_FROM: "Fixture Sender <invites@mail.the-99.dev" })).toBeNull();
    expect(mailConfig({ ...FULL, INVITE_EMAIL_FROM: "invites@mail.the-99.dev>" })).toBeNull();
    expect(mailConfig({ ...FULL, INVITE_EMAIL_FROM: "<invites@mail.the-99.dev>" })).not.toBeNull();
    expect(mailConfig({ ...FULL, INVITE_CODE_SECRET: undefined })).toBeNull();
    // No origin, or one that is not a bare https origin: a mail never goes out with relative image paths or a guessed host.
    for (const bad of [undefined, "", "the-99.dev", "http://the-99.dev", "https://the-99.dev/path", "https://user@the-99.dev"]) {
      expect(mailConfig({ ...FULL, APP_ORIGIN: bad }), String(bad)).toBeNull();
    }
    expect(mailConfig({ ...FULL, INVITE_CODE_SECRET: "short" })).toBeNull();
  });
});

describe("sendMail", () => {
  beforeEach(() => { refusal.mockReset(); });

  it("unconfigured, fetches nothing and says so", async () => {
    const fetchImpl = vi.fn();
    expect(await sendMail(null, MAIL, fetchImpl as unknown as typeof fetch)).toEqual({ ok: false, reason: "unconfigured" });
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(refusal).not.toHaveBeenCalled();
  });

  it("sends nothing, and says why, when the recipient or the day's cap refuses it", async () => {
    const fetchImpl = vi.fn();
    refusal.mockResolvedValueOnce({ reason: "limited", waitSec: 1800 });
    expect(await sendMail(mailConfig(FULL), MAIL, fetchImpl as unknown as typeof fetch)).toEqual({ ok: false, reason: "limited", waitSec: 1800 });
    refusal.mockResolvedValueOnce({ reason: "capped" });
    expect(await sendMail(mailConfig(FULL), MAIL, fetchImpl as unknown as typeof fetch)).toEqual({ ok: false, reason: "capped" });
    expect(refusal).toHaveBeenCalledWith("new@x.dev");
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("does not count a mail its caller already checked", async () => {
    const fetchImpl = vi.fn(async () => new Response("{}", { status: 200 }));
    expect(await sendMail(mailConfig(FULL), { ...MAIL, limitsChecked: true }, fetchImpl as unknown as typeof fetch)).toEqual({ ok: true });
    expect(refusal).not.toHaveBeenCalled();
    expect(JSON.parse((fetchImpl.mock.calls[0] as unknown as [string, RequestInit])[1].body as string)).not.toHaveProperty("limitsChecked");
  });

  it("posts one message to Resend with the key as a bearer token", async () => {
    const fetchImpl = vi.fn(async () => new Response("{}", { status: 200 }));
    expect(await sendMail(mailConfig(FULL), MAIL, fetchImpl as unknown as typeof fetch)).toEqual({ ok: true });
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(RESEND_URL);
    expect(init.method).toBe("POST");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer re_test_123");
    expect(JSON.parse(init.body as string)).toEqual({
      from: FULL.INVITE_EMAIL_FROM, to: ["new@x.dev"], subject: friendLinkCopy.sheet.codeKicker, text: "123456", html: "<p>123456</p>",
    });
  });

  it("sends a mail's template as a Resend tag (the bounce webhook reads it), and no tags for a mail without one", async () => {
    const fetchImpl = vi.fn(async () => new Response("{}", { status: 200 }));
    await sendMail(mailConfig(FULL), { ...MAIL, template: "invite" }, fetchImpl as unknown as typeof fetch);
    await sendMail(mailConfig(FULL), MAIL, fetchImpl as unknown as typeof fetch);
    const body = (n: number) => JSON.parse((fetchImpl.mock.calls[n] as unknown as [string, RequestInit])[1].body as string);
    expect(body(0).tags).toEqual([{ name: "template", value: "invite" }]);
    expect(body(1)).not.toHaveProperty("tags");
  });

  it("sends the one-click unsubscribe headers only for a mail that carries a listUnsubscribe URL", async () => {
    const fetchImpl = vi.fn(async () => new Response("{}", { status: 200 }));
    await sendMail(mailConfig(FULL), { ...MAIL, listUnsubscribe: "https://the-99.dev/api/unsubscribe?t=abc" }, fetchImpl as unknown as typeof fetch);
    await sendMail(mailConfig(FULL), MAIL, fetchImpl as unknown as typeof fetch);
    const body = (n: number) => JSON.parse((fetchImpl.mock.calls[n] as unknown as [string, RequestInit])[1].body as string);
    expect(body(0).headers).toEqual({ "List-Unsubscribe": "<https://the-99.dev/api/unsubscribe?t=abc>", "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" });
    expect(body(0)).not.toHaveProperty("listUnsubscribe");
    expect(body(1)).not.toHaveProperty("headers");
  });

  it("sends Resend's Idempotency-Key only for a mail that carries one, never in the body", async () => {
    const fetchImpl = vi.fn(async () => new Response("{}", { status: 200 }));
    await sendMail(mailConfig(FULL), { ...MAIL, idempotencyKey: "invite-email/abc" }, fetchImpl as unknown as typeof fetch);
    await sendMail(mailConfig(FULL), MAIL, fetchImpl as unknown as typeof fetch);
    const [, keyed] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    const [, plain] = fetchImpl.mock.calls[1] as unknown as [string, RequestInit];
    expect((keyed.headers as Record<string, string>)["Idempotency-Key"]).toBe("invite-email/abc");
    expect(JSON.parse(keyed.body as string)).not.toHaveProperty("idempotencyKey");
    expect(plain.headers as Record<string, string>).not.toHaveProperty("Idempotency-Key");
  });

  it("answers a refusal as failed and no answer as indeterminate, logging no address", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(await sendMail(mailConfig(FULL), MAIL, (async () => new Response("no", { status: 422 })) as typeof fetch))
      .toEqual({ ok: false, reason: "failed" });
    expect(survived).toHaveBeenLastCalledWith("mail.rejected", expect.any(Error));
    expect(await sendMail(mailConfig(FULL), MAIL, (async () => { throw new Error("down"); }) as typeof fetch))
      .toEqual({ ok: false, reason: "indeterminate" });
    expect(survived).toHaveBeenLastCalledWith("mail.send", expect.any(Error));
    for (const [line] of warn.mock.calls) expect(String(line)).not.toContain("new@x.dev");
    warn.mockRestore();
  });
});
