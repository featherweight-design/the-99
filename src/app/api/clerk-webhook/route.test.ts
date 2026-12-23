import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const verify = vi.hoisted(() => vi.fn());
const purge = vi.hoisted(() => vi.fn());
const record = vi.hoisted(() => vi.fn());
const spend = vi.hoisted(() => vi.fn());
const flyer = vi.hoisted(() => vi.fn());
const grant = vi.hoisted(() => vi.fn());
const switchEnv = vi.hoisted(() => vi.fn());
const after = vi.hoisted(() => vi.fn());
const captureSession = vi.hoisted(() => vi.fn());
const trackFunnel = vi.hoisted(() => vi.fn());
const warn = vi.hoisted(() => vi.fn());
const syncMailboxes = vi.hoisted(() => vi.fn());
const source = vi.hoisted(() => vi.fn());
vi.mock("../../../lib/source-links/store", () => ({ recordAccountSource: source }));
vi.mock("@clerk/nextjs/webhooks", () => ({ verifyWebhook: verify }));
vi.mock("../../../lib/payments/welcome", () => ({ grantWelcome: grant }));
vi.mock("../../../lib/sentry/capture", () => ({ captureServerError: vi.fn(), captureServerWarning: warn }));
vi.mock("../../../lib/flags/snapshot", () => ({ resolveFlagsStrict: switchEnv }));
vi.mock("../../../lib/account/mailboxes", async (orig) => ({
  ...(await orig<typeof import("../../../lib/account/mailboxes")>()), syncAccountMailboxes: syncMailboxes,
}));
vi.mock("../../../lib/account/purge", () => ({ purgeAccount: purge, recordDeletion: record }));
vi.mock("../../../lib/invites/spend", async (orig) => ({
  ...(await orig<typeof import("../../../lib/invites/spend")>()),
  spendInviteOnSignUp: spend,
}));

vi.mock("../../../lib/flyer/spend", () => ({ spendFlyerOnSignUp: flyer }));
vi.mock("../../../lib/analytics/funnel", () => ({ trackFunnel }));
vi.mock("next/server", async (orig) => ({ ...(await orig<typeof import("next/server")>()), after }));
vi.mock("../../../lib/analytics/session-events", async (orig) => ({
  ...(await orig<typeof import("../../../lib/analytics/session-events")>()), captureSessionEvent: captureSession,
}));

import { POST } from "./route";
import { SWITCH_NAMES } from "../../../lib/flags/registry";
import { mailboxHash } from "../../../lib/payments/canonical-email";

const req = () => new NextRequest("https://the99.test/api/clerk-webhook", { method: "POST", body: "{}" });
const report = { social: { podsLeft: 0, podsHandedOn: 0, podsDeleted: 0, friendLinks: 2 }, rows: { decks: 3 }, stamp: 1 };

beforeEach(() => {
  process.env.CLERK_WEBHOOK_SIGNING_SECRET = "whsec_test";
  verify.mockReset();
  trackFunnel.mockReset();
  warn.mockReset();
  vi.unstubAllEnvs();
  purge.mockReset();
  syncMailboxes.mockReset().mockResolvedValue(undefined);
  purge.mockResolvedValue(report);
  record.mockReset().mockResolvedValue(undefined);
  spend.mockReset().mockResolvedValue({ spent: true });
  source.mockReset().mockResolvedValue(undefined);
  flyer.mockReset().mockResolvedValue({ spent: true });
  grant.mockReset().mockResolvedValue({ granted: true, expiresAt: new Date(0) });
  switchEnv.mockReset().mockResolvedValue({ WELCOME_CREDITS_ENABLED: "true" });
  after.mockReset();
  captureSession.mockReset().mockResolvedValue(true);
});

describe("POST /api/clerk-webhook", () => {
  it("answers a session event at once and captures it after the response, touching nothing else", async () => {
    const data = { user_id: "user_1", status: "removed" };
    verify.mockResolvedValue({ type: "session.removed", data });
    const res = await POST(req());
    expect(res.status).toBe(200);
    expect(captureSession).not.toHaveBeenCalled();
    expect(after).toHaveBeenCalledTimes(1);
    await after.mock.calls[0][0]();
    expect(captureSession).toHaveBeenCalledWith("session.removed", data, expect.objectContaining({ hostname: "the99.test" }));
    expect(purge).not.toHaveBeenCalled();
    expect(spend).not.toHaveBeenCalled();
  });

  it("ignores session.created", async () => {
    verify.mockResolvedValue({ type: "session.created", data: { user_id: "user_1" } });
    expect((await POST(req())).status).toBe(200);
    expect(after).not.toHaveBeenCalled();
  });

  it("is inert until its signing secret is set: 503, nothing verified, nothing purged", async () => {
    delete process.env.CLERK_WEBHOOK_SIGNING_SECRET;
    verify.mockResolvedValue({ type: "user.deleted", data: { id: "user_gone" } });
    expect((await POST(req())).status).toBe(503);
    expect(verify).not.toHaveBeenCalled();
    expect(purge).not.toHaveBeenCalled();
  });

  it("verifies every call against the configured secret", async () => {
    verify.mockResolvedValue({ type: "user.updated", data: { id: "user_here" } });
    await POST(req());
    expect(verify).toHaveBeenCalledWith(expect.any(NextRequest), { signingSecret: "whsec_test" });
  });

  it("refuses a request whose signature does not verify, and purges nothing", async () => {
    verify.mockRejectedValue(new Error("bad signature"));
    expect((await POST(req())).status).toBe(400);
    expect(purge).not.toHaveBeenCalled();
  });

  it("purges the deleted account named by a verified user.deleted", async () => {
    verify.mockResolvedValue({ type: "user.deleted", data: { id: "user_gone", deleted: true } });
    expect((await POST(req())).status).toBe(200);
    expect(purge).toHaveBeenCalledWith("user_gone");
  });

  it("records the deletion before it purges, so a purge that fails is still swept", async () => {
    verify.mockResolvedValue({ type: "user.deleted", data: { id: "user_gone" } });
    const order: string[] = [];
    record.mockImplementation(async () => { order.push("record"); });
    purge.mockImplementation(async () => { order.push("purge"); throw new Error("x"); });
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect((await POST(req())).status).toBe(500);
    expect(record).toHaveBeenCalledWith("user_gone");
    expect(order).toEqual(["record", "purge"]);
  });

  it("acknowledges any other event and purges nothing", async () => {
    verify.mockResolvedValue({ type: "user.updated", data: { id: "user_here" } });
    expect((await POST(req())).status).toBe(200);
    expect(purge).not.toHaveBeenCalled();
  });

  it("refuses a user.deleted with no id", async () => {
    verify.mockResolvedValue({ type: "user.deleted", data: { deleted: true } });
    expect((await POST(req())).status).toBe(400);
    expect(purge).not.toHaveBeenCalled();
  });

  it("answers 500 when the purge fails, so Clerk retries, and logs no part of the error that could hold the id", async () => {
    verify.mockResolvedValue({ type: "user.deleted", data: { id: "user_gone" } });
    purge.mockRejectedValue(Object.assign(new Error("Failed query: delete ... params: user_gone"), { cause: { code: "40P01" } }));
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      expect((await POST(req())).status).toBe(500);
      const text = logged.mock.calls.flat().map(String).join(" ");
      expect(text).not.toContain("user_gone");
      expect(text).toContain("40P01");
    } finally {
      logged.mockRestore();
    }
  });

  it("answers 500 and logs fixed words when the purge is stopped by a Stripe failure, so Clerk retries", async () => {
    verify.mockResolvedValue({ type: "user.deleted", data: { id: "user_gone" } });
    purge.mockRejectedValue(new Error("Stripe customer deletion failed"));
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      expect((await POST(req())).status).toBe(500);
      expect(record).toHaveBeenCalledWith("user_gone");
      expect(logged.mock.calls.flat().map(String).join(" ")).not.toContain("user_gone");
    } finally {
      logged.mockRestore();
    }
  });

  describe("the account's mailboxes (the gate against an alias redeeming as a second person)", () => {
    const KEY = "k".repeat(40);
    const env = { SENTRY_USER_HASH_KEY: KEY };
    const addr = (id: string, email: string, status = "verified") => ({ id, email_address: email, verification: { status } });
    const payload = (type: string, ...emails: ReturnType<typeof addr>[]) =>
      ({ type, data: { id: "user_m", email_addresses: emails, primary_email_address_id: emails[0]?.id } });
    const hashes = () => [...syncMailboxes.mock.calls[0][1].hashes].sort();

    beforeEach(() => vi.stubEnv("SENTRY_USER_HASH_KEY", KEY));

    it("user.created records a row for every verified address, not only the primary, before the welcome grant", async () => {
      verify.mockResolvedValue(payload("user.created", addr("a", "one@example.com"), addr("b", "Two+x@example.com"), addr("c", "three@example.com", "unverified")));
      expect((await POST(req())).status).toBe(200);
      expect(syncMailboxes).toHaveBeenCalledWith("user_m", expect.anything());
      expect(hashes()).toEqual([mailboxHash("one@example.com", env)!, mailboxHash("two@example.com", env)!].sort());
      expect(syncMailboxes.mock.invocationCallOrder[0]).toBeLessThan(grant.mock.invocationCallOrder[0]);
    });

    it("user.updated syncs the account's rows to its verified addresses, and nothing else", async () => {
      verify.mockResolvedValue(payload("user.updated", addr("a", "ab@gmail.com")));
      const res = await POST(req());
      expect(res.status).toBe(200);
      expect(hashes()).toEqual([mailboxHash("a.b@gmail.com", env)!]);
      expect(grant).not.toHaveBeenCalled();
      expect(spend).not.toHaveBeenCalled();
      expect(purge).not.toHaveBeenCalled();
    });

    it("user.updated with every address dropped still syncs, so the rows go", async () => {
      verify.mockResolvedValue({ type: "user.updated", data: { id: "user_m", email_addresses: [] } });
      expect((await POST(req())).status).toBe(200);
      expect(syncMailboxes.mock.calls[0][1]).toEqual({ hashes: [], unhashed: 0 });
    });

    it("user.updated with no email list touches nothing: a payload that lacks them must not wipe the rows", async () => {
      verify.mockResolvedValue({ type: "user.updated", data: { id: "user_m" } });
      expect((await POST(req())).status).toBe(200);
      expect(syncMailboxes).not.toHaveBeenCalled();
    });

    it("refuses a user.updated with no id", async () => {
      verify.mockResolvedValue({ type: "user.updated", data: { email_addresses: [] } });
      expect((await POST(req())).status).toBe(400);
      expect(syncMailboxes).not.toHaveBeenCalled();
    });

    it("answers 500 for a retry when the write fails, on user.updated and before any grant on user.created", async () => {
      syncMailboxes.mockRejectedValue(new Error("db down"));
      verify.mockResolvedValueOnce(payload("user.updated", addr("a", "one@example.com")));
      expect((await POST(req())).status).toBe(500);
      verify.mockResolvedValueOnce(payload("user.created", addr("a", "one@example.com")));
      expect((await POST(req())).status).toBe(500);
      expect(grant).not.toHaveBeenCalled();
    });

    it("warns, and still syncs what it can, when no key is usable", async () => {
      vi.stubEnv("SENTRY_USER_HASH_KEY", "short");
      vi.stubEnv("ANON_KEY_SALT", "");
      verify.mockResolvedValue(payload("user.updated", addr("a", "one@example.com")));
      expect((await POST(req())).status).toBe(200);
      expect(warn).toHaveBeenCalledWith("clerk-webhook:mailbox-key", expect.any(String));
      expect(syncMailboxes.mock.calls[0][1]).toEqual({ hashes: [], unhashed: 1 });
    });
  });

  describe("user.created (an invited sign-up, invites plan R8)", () => {
    const RES = "0b3f2c9e-6a41-4d8e-9c53-1f0a7e2d4b68";
    const created = (public_metadata: unknown, extra: object = {}) =>
      ({ type: "user.created", data: { id: "user_new", first_name: "Ana", public_metadata, ...extra } });

    it("counts every new account for the source links from its own creation time, and a failure there costs nothing else", async () => {
      source.mockRejectedValue(new Error("down"));
      verify.mockResolvedValue(created({}, { created_at: 1_760_000_000_000 }));
      expect((await POST(req())).status).toBe(200);
      expect(source).toHaveBeenCalledWith("user_new", new Date(1_760_000_000_000));
      expect(grant).toHaveBeenCalled();
    });

    it("gives every new account its welcome lot, from the account's own creation time and its resolved switches", async () => {
      verify.mockResolvedValue(created({}, { created_at: 1_760_000_000_000 }));
      expect((await POST(req())).status).toBe(200);
      expect(switchEnv).toHaveBeenCalledWith("user_new");
      expect(grant).toHaveBeenCalledWith("user_new", new Date(1_760_000_000_000), { WELCOME_CREDITS_ENABLED: "true" }, null);
      expect(spend).not.toHaveBeenCalled();
    });

    it("gives the timing account no credits and counts no new player", async () => {
      verify.mockResolvedValue(created({ measure: true }));
      expect((await POST(req())).status).toBe(200);
      expect(spend).not.toHaveBeenCalled();
      expect(grant).not.toHaveBeenCalled();
      expect(trackFunnel).not.toHaveBeenCalled();
    });

    describe("every welcome skip is observable", () => {
      // A verified primary address and a usable key, so the only warnings are the ones the skip reason itself raises.
      const withMailbox = () => {
        vi.stubEnv("SENTRY_USER_HASH_KEY", "k".repeat(40));
        vi.stubEnv("ANON_KEY_SALT", "");
        return created({}, { email_addresses: [{ id: "idn_1", email_address: "a@example.com", verification: { status: "verified" } }], primary_email_address_id: "idn_1" });
      };
      it("logs the reason of every outcome and warns, with the reason as a tag and no value, on alias and expired only", async () => {
        const info = vi.spyOn(console, "info").mockImplementation(() => {});
        verify.mockResolvedValue(withMailbox());
        for (const reason of ["switch", "deleted", "already", "alias", "expired", "unclaimable"] as const) {
          grant.mockResolvedValueOnce({ granted: false, reason });
          expect((await POST(req())).status).toBe(200);
          expect(info).toHaveBeenCalledWith(`[clerk-webhook] user.created: welcome skipped reason=${reason}`);
        }
        expect(warn.mock.calls.map((c) => c.slice(0, 3))).toEqual([
          ["clerk-webhook:welcome-alias", expect.any(String), { reason: "alias" }],
          ["clerk-webhook:welcome-expired", expect.any(String), { reason: "expired" }],
        ]);
      });

      it("logs a grant as granted and warns of nothing", async () => {
        const info = vi.spyOn(console, "info").mockImplementation(() => {});
        verify.mockResolvedValue(withMailbox());
        await POST(req());
        expect(info).toHaveBeenCalledWith("[clerk-webhook] user.created: welcome granted");
        expect(warn).not.toHaveBeenCalled();
      });
    });

    describe("one welcome lot per mailbox", () => {
      const KEY = "k".repeat(40);
      const withEmail = (address: string, status = "verified") => ({
        email_addresses: [{ id: "idn_1", email_address: address, verification: { status } }], primary_email_address_id: "idn_1",
      });
      const stubKey = () => { vi.stubEnv("SENTRY_USER_HASH_KEY", KEY); vi.stubEnv("ANON_KEY_SALT", ""); };
      const hashOf = (call: number) => grant.mock.calls[call][3];

      it("hands the grant the keyed hash of the CANONICAL primary address: an alias hashes the same as the original", async () => {
        stubKey();
        verify.mockResolvedValueOnce(created({}, withEmail("Ab@gmail.com")));
        await POST(req());
        verify.mockResolvedValueOnce(created({}, withEmail("a.b+promo@googlemail.com")));
        await POST(req());
        expect(hashOf(0)).toMatch(/^[0-9a-f]{64}$/);
        expect(hashOf(1)).toBe(hashOf(0));
        expect(hashOf(0)).not.toContain("gmail");
      });

      it("answers an aliased sign-up exactly as a granted one: same status, body and headers, no redirect", async () => {
        stubKey();
        grant.mockResolvedValueOnce({ granted: true, expiresAt: new Date(0) });
        verify.mockResolvedValueOnce(created({}, withEmail("first@example.com")));
        const ok = await POST(req());
        grant.mockResolvedValueOnce({ granted: false, reason: "alias" });
        verify.mockResolvedValueOnce(created({}, withEmail("first+again@example.com")));
        const aliased = await POST(req());
        expect(aliased.status).toBe(200);
        expect(aliased.status).toBe(ok.status);
        expect(await aliased.text()).toBe(await ok.text());
        expect([...aliased.headers]).toEqual([...ok.headers]);
        expect(aliased.headers.get("location")).toBeNull();
      });

      it("uses no address Clerk has not verified, nor a non-primary one", async () => {
        stubKey();
        verify.mockResolvedValueOnce(created({}, withEmail("x@example.com", "unverified")));
        await POST(req());
        verify.mockResolvedValueOnce(created({}, { ...withEmail("y@example.com"), primary_email_address_id: "idn_2" }));
        await POST(req());
        expect(hashOf(0)).toBeNull();
        expect(hashOf(1)).toBeNull();
        // No usable address is told to Sentry (a mailbox that never earns a lot should not be silent), and the key warning is not used for it.
        expect(warn.mock.calls.map((c) => c[0])).toEqual(["clerk-webhook:welcome-email", "clerk-webhook:welcome-email"]);
      });

      it("grants nothing and warns, never hashing unkeyed, when no key is usable; still answers 200", async () => {
        vi.stubEnv("SENTRY_USER_HASH_KEY", "short");
        vi.stubEnv("ANON_KEY_SALT", "");
        verify.mockResolvedValueOnce(created({}, withEmail("x@example.com")));
        expect((await POST(req())).status).toBe(200);
        expect(hashOf(0)).toBeNull();
        expect(warn).toHaveBeenCalledWith("clerk-webhook:welcome-key", expect.any(String));
      });
    });

    it("counts the account in the funnel (its id, the hostname), only after every step succeeded: a failed grant counts nothing", async () => {
      verify.mockResolvedValue(created({}));
      expect((await POST(req())).status).toBe(200);
      expect(trackFunnel).toHaveBeenCalledTimes(1);
      expect(trackFunnel).toHaveBeenCalledWith("account_created", { account: "user_new" }, {}, expect.any(String));
      trackFunnel.mockClear();
      grant.mockRejectedValue(new Error("db down"));
      vi.spyOn(console, "error").mockImplementation(() => {});
      expect((await POST(req())).status).toBe(500);
      expect(trackFunnel).not.toHaveBeenCalled();
    });

    it("answers 500 for a retry when the grant throws, after the invite was spent", async () => {
      grant.mockRejectedValue(new Error("db down"));
      verify.mockResolvedValue(created({ inviteReservation: RES }));
      expect((await POST(req())).status).toBe(500);
      expect(spend).toHaveBeenCalledWith("user_new", RES, "Ana");
    });

    it("answers 500 when the invite spend fails and attempts no grant, so the retry decides it with the group in place", async () => {
      spend.mockRejectedValue(new Error("x"));
      verify.mockResolvedValue(created({ inviteReservation: RES }));
      vi.spyOn(console, "error").mockImplementation(() => {});
      expect((await POST(req())).status).toBe(500);
      expect(grant).not.toHaveBeenCalled();
      expect(switchEnv).not.toHaveBeenCalled();
    });

    it("spends the invite (and the flyer fallback) BEFORE the welcome switches are resolved and the lot granted", async () => {
      const order: string[] = [];
      spend.mockImplementation(async () => { order.push("spend"); return { spent: false, reason: "unknown" }; });
      flyer.mockImplementation(async () => { order.push("flyer"); return { spent: true }; });
      switchEnv.mockImplementation(async () => { order.push("switches"); return { WELCOME_CREDITS_ENABLED: "true" }; });
      grant.mockImplementation(async () => { order.push("grant"); return { granted: true, expiresAt: new Date(0) }; });
      verify.mockResolvedValue(created({ inviteReservation: RES }));
      expect((await POST(req())).status).toBe(200);
      expect(order).toEqual(["spend", "flyer", "switches", "grant"]);
    });

    it("answers 500 and grants nothing when the switch overrides cannot be read, so Clerk retries", async () => {
      switchEnv.mockRejectedValue(new Error("switch overrides could not be read"));
      verify.mockResolvedValue(created({}));
      expect((await POST(req())).status).toBe(500);
      expect(grant).not.toHaveBeenCalled();
    });

    it("refuses an event with no user id and writes nothing", async () => {
      verify.mockResolvedValue({ type: "user.created", data: { first_name: "Ana" } });
      expect((await POST(req())).status).toBe(400);
      expect(grant).not.toHaveBeenCalled();
      expect(spend).not.toHaveBeenCalled();
    });

    it("spends the reservation the invitation named, for the new account and its first name", async () => {
      verify.mockResolvedValue(created({ inviteReservation: RES }));
      expect((await POST(req())).status).toBe(200);
      expect(spend).toHaveBeenCalledWith("user_new", RES, "Ana");
      expect(purge).not.toHaveBeenCalled();
    });

    it("spends nothing for an account with no reservation, or a malformed one, and still answers 200", async () => {
      for (const meta of [{}, null, { inviteReservation: "not-a-uuid" }, { inviteReservation: 7 }]) {
        verify.mockResolvedValue(created(meta));
        expect((await POST(req())).status).toBe(200);
      }
      expect(spend).not.toHaveBeenCalled();
    });

    it("answers 500 when the spend fails, so Clerk retries, and logs nothing that could hold an id", async () => {
      verify.mockResolvedValue(created({ inviteReservation: RES }));
      spend.mockRejectedValue(new Error(`Failed query: user_new ${RES}`));
      const logged = vi.spyOn(console, "error").mockImplementation(() => {});
      try {
        expect((await POST(req())).status).toBe(500);
        const text = logged.mock.calls.flat().map(String).join(" ");
        expect(text).not.toContain("user_new");
        expect(text).not.toContain(RES);
      } finally {
        logged.mockRestore();
      }
    });

    it("never tries the flyer spend for a personal invite that was found (its inviter is still befriended)", async () => {
      verify.mockResolvedValue(created({ inviteReservation: RES }));
      for (const result of [{ spent: true }, { spent: false, reason: "already" }, { spent: false, reason: "lapsed" }, { spent: false, reason: "deleted" }]) {
        spend.mockResolvedValue(result);
        expect((await POST(req())).status).toBe(200);
      }
      expect(flyer).not.toHaveBeenCalled();
    });

    it("falls through to the flyer spend once when no reservation has that id", async () => {
      verify.mockResolvedValue(created({ inviteReservation: RES }));
      spend.mockResolvedValue({ spent: false, reason: "unknown" });
      expect((await POST(req())).status).toBe(200);
      expect(flyer).toHaveBeenCalledTimes(1);
      expect(flyer).toHaveBeenCalledWith("user_new", RES, "Ana");
    });

    it("answers a redelivery as a no-op: the flyer spend says already and the event still answers 200", async () => {
      verify.mockResolvedValue(created({ inviteReservation: RES }));
      spend.mockResolvedValue({ spent: false, reason: "unknown" });
      flyer.mockResolvedValue({ spent: false, reason: "already" });
      expect((await POST(req())).status).toBe(200);
      expect((await POST(req())).status).toBe(200);
    });

    it("answers 500 when the flyer spend fails, so Clerk retries", async () => {
      verify.mockResolvedValue(created({ inviteReservation: RES }));
      spend.mockResolvedValue({ spent: false, reason: "unknown" });
      flyer.mockRejectedValue(new Error("x"));
      vi.spyOn(console, "error").mockImplementation(() => {});
      expect((await POST(req())).status).toBe(500);
    });

    it("reads no feature switch: an invitation already accepted is honored", async () => {
      verify.mockResolvedValue(created({ inviteReservation: RES }));
      // Every registry switch off, in the environment and in the reader's resolved env, so a switch read added to
      // the path cannot hide behind one left on.
      const off = Object.fromEntries(SWITCH_NAMES.map((name) => [name, "off"]));
      for (const name of SWITCH_NAMES) vi.stubEnv(name, "off");
      switchEnv.mockResolvedValue(off);
      try {
        expect((await POST(req())).status).toBe(200);
        expect(spend).toHaveBeenCalledTimes(1);
      } finally {
        vi.unstubAllEnvs();
      }
    });
  });
});
