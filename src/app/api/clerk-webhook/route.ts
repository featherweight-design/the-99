import { verifyWebhook } from "@clerk/nextjs/webhooks";
import { after, type NextRequest } from "next/server";
import { purgeAccount, recordDeletion } from "../../../lib/account/purge";
import { reservationIdFrom, spendInviteOnSignUp } from "../../../lib/invites/spend";
import { spendFlyerOnSignUp } from "../../../lib/flyer/spend";
import { mailboxEnv, mailboxPlan, syncAccountMailboxes } from "../../../lib/account/mailboxes";
import { primaryVerifiedEmail, welcomeEmailHash } from "../../../lib/payments/canonical-email";
import { grantWelcome } from "../../../lib/payments/welcome";
import { resolveFlagsStrict } from "../../../lib/flags/snapshot";
import { captureServerError, captureServerWarning } from "../../../lib/sentry/capture";
import { captureSessionEvent, isSessionEvent } from "../../../lib/analytics/session-events";
import { trackFunnel } from "../../../lib/analytics/funnel";
import { recordAccountSource } from "../../../lib/source-links/store";
import { isMeasureAccount } from "../../../lib/measure/account";

// Pin to Node: the neon-serverless websocket driver does not run on Edge.
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Clerk's webhook endpoint (Hugh's ruling Q8, 2026-10-12). Public in `src/proxy.ts`, because Clerk calls it
 * with no session; what authorizes it is the Svix signature, checked by `verifyWebhook` against
 * `CLERK_WEBHOOK_SIGNING_SECRET`, on every call. Until that secret is set the route answers 503 and does nothing;
 * an unsigned or forged request is refused with 400 before anything runs.
 *
 * Three events do something. `user.updated` keeps the account's mailboxes true (`syncMailboxes`). `user.deleted` purges every row the app holds for that account (`purgeAccount`).
 * `user.created` does four things, in this order: it records the account's mailboxes, then it spends the invite reservation (or flyer claim) the account's
 * invitation named, when it names one (`spendInviteOnSignUp`, invites plan R8), which reads no feature switch, since
 * an invitation already accepted is honored whatever the switches say, as a taken payment is; then it gives the
 * account its one welcome lot (`grantWelcome`, launch epic D1; gated by `WELCOME_CREDITS_ENABLED`, which only decides
 * whether to write), resolved AFTER the spend because the spend can put the account in a group that overrides it.
 * Either failing answers 500 for a retry (a failed spend skips the grant until the retry). Last, it records the account for
 * Admin's source links (`recordAccountSource`), whose failure is only reported. `session.ended`,
 * `session.removed` and `session.revoked` are sent to PostHog as sign-out evidence and always answer 200
 * (`lib/analytics/session-events.ts`). Any other event is acknowledged and ignored, so
 * subscribing to more events in the dashboard cannot break this. A purge that fails answers 500, and Clerk retries; the purge is one
 * transaction and idempotent, so a retry either finishes the job or finds nothing left.
 */
export async function POST(req: NextRequest) {
  // Inert until configured: with no signing secret nothing can be verified, so nothing runs. Checked here
  // rather than left to `verifyWebhook`, so "not set up yet" can never depend on how a library fails.
  const secret = process.env.CLERK_WEBHOOK_SIGNING_SECRET;
  if (!secret) return new Response("Webhook not configured", { status: 503 });
  let evt;
  try {
    evt = await verifyWebhook(req, { signingSecret: secret });
  } catch {
    return new Response("Webhook verification failed", { status: 400 });
  }
  if (evt.type === "user.created") return handleCreated(evt.data, new URL(req.url).hostname);
  if (evt.type === "user.updated") return handleUpdated(evt.data);
  if (isSessionEvent(evt.type)) {
    // Sign-out evidence only (docs/agents/ops.md): answered 200 at once and captured after the response, so a slow
    // PostHog never holds the webhook and a capture that fails is never retried by Clerk.
    const type = evt.type;
    const data = evt.data as Parameters<typeof captureSessionEvent>[1];
    const hostname = new URL(req.url).hostname;
    after(() => captureSessionEvent(type, data, {
      hostname,
      key: process.env.NEXT_PUBLIC_POSTHOG_KEY,
      host: process.env.NEXT_PUBLIC_POSTHOG_HOST,
    }));
    return new Response("Noted", { status: 200 });
  }
  if (evt.type !== "user.deleted") return new Response("Ignored", { status: 200 });
  const userId = evt.data.id;
  if (typeof userId !== "string" || userId.length === 0) return new Response("No user id", { status: 400 });
  try {
    // The tombstone first, in its own commit: a purge that fails below is still re-run by the account sweep.
    await recordDeletion(userId);
    const report = await purgeAccount(userId);
    const direct = Object.values(report.rows).reduce((a, b) => a + b, 0);
    // Counts only, never the account id. `direct` is the PURGE_ORDER deletes alone: rows that went by
    // cascade (a deck's cards and versions) and the social half are not in it, and are reported apart.
    console.info(`[clerk-webhook] user.deleted: ${direct} rows deleted directly (cascades not counted); `
      + `${report.social.friendLinks} friend links; pods left ${report.social.podsLeft}, handed on `
      + `${report.social.podsHandedOn}, deleted ${report.social.podsDeleted}`);
    return new Response("Purged", { status: 200 });
  } catch (error) {
    // A fixed message and the SQLSTATE alone: a driver error's message and parameters can carry the id.
    const code = (error as { cause?: { code?: unknown }; code?: unknown })?.cause?.code ?? (error as { code?: unknown })?.code;
    console.error(`[clerk-webhook] purge failed${typeof code === "string" && /^[0-9A-Z]{5}$/.test(code) ? ` (${code})` : ""}`);
    captureServerError("clerk-webhook:purge", error);
    return new Response("Purge failed", { status: 500 });
  }
}

/**
 * A new account: its invite, THEN its welcome lot. The spend runs first because it can put the account in a flag group
 * (a flyer's), and a group's override can change the welcome switches the grant reads. Both are idempotent, so a retry
 * repeats whichever failed. A spend that throws answers 500 BEFORE the grant is attempted: a grant decided on switches
 * that predate the group could skip (or give) a lot nothing would correct, whereas the retry runs both in order.
 */
async function handleCreated(data: { id?: unknown; created_at?: unknown; first_name?: unknown; public_metadata?: unknown; email_addresses?: unknown; primary_email_address_id?: unknown }, hostname: string): Promise<Response> {
  if (typeof data.id !== "string" || data.id.length === 0) return new Response("No user id", { status: 400 });
  const mailboxes = await syncMailboxes(data);
  if (mailboxes !== null) return mailboxes;
  // The timing account (`lib/measure/account.ts`) is no player: no invite, no welcome credits, not a new account in the funnel.
  if (isMeasureAccount(data.public_metadata)) return new Response("Handled", { status: 200 });
  const invite = await spendOnCreated(data);
  if (invite.status >= 500) return invite;
  try {
    // The account's own creation time, so a redelivery cannot extend the lot; the event's clock only when it is absent.
    // A failed read of the overrides throws (a retryable 500) rather than reading as "switch off": nothing else would grant it later.
    const created = typeof data.created_at === "number" && Number.isFinite(data.created_at) ? new Date(data.created_at) : new Date();
    // One lot per mailbox: the primary address, only when Clerk verified it, folded and keyed. No such address, or no key to hash it
    // under, grants nothing (fail closed) and answers 200 like any other refusal: a sign-up under an alias looks the same as any other.
    const email = primaryVerifiedEmail(data);
    const emailHash = email ? welcomeEmailHash(email, { SENTRY_USER_HASH_KEY: process.env.SENTRY_USER_HASH_KEY, ANON_KEY_SALT: process.env.ANON_KEY_SALT }) : null;
    if (!email) captureServerWarning("clerk-webhook:welcome-email", "no verified primary email on user.created: no welcome lot granted");
    else if (!emailHash) captureServerWarning("clerk-webhook:welcome-key", "welcome claim key missing or too short: no welcome lot granted");
    const result = await grantWelcome(data.id, created, await resolveFlagsStrict(data.id), emailHash);
    // One structured line per outcome, the reason only (never an address, hash or id), so a skipped grant is countable in the logs.
    console.info(`[clerk-webhook] user.created: welcome ${result.granted ? "granted" : `skipped reason=${result.reason}`}`);
    // `switch`, `already` and `deleted` are expected. The rest mean a new account got no lot for a reason someone should be able to count:
    // `alias` (its mailbox was claimed), `expired` (a user.created older than the lot's 30 days), `unclaimable` (no address or key, warned above).
    if (!result.granted && (result.reason === "alias" || result.reason === "expired")) {
      captureServerWarning(`clerk-webhook:welcome-${result.reason}`, `welcome lot skipped on user.created: ${result.reason}`, { reason: result.reason });
    }
  } catch (error) {
    console.error("[clerk-webhook] user.created: welcome grant failed");
    captureServerError("clerk-webhook:welcome", error);
    return new Response("Grant failed", { status: 500 });
  }
  // Every new account counts in Admin's Links table, with or without a link. A failure costs a figure there, never the sign-up.
  try {
    await recordAccountSource(data.id, typeof data.created_at === "number" && Number.isFinite(data.created_at) ? new Date(data.created_at) : new Date());
  } catch (error) {
    captureServerError("clerk-webhook:source", error);
  }
  // The funnel's `account_created` (analytics/funnel-events.ts): the account's keyed hash only, sent after the response, and only once
  // every step above that answers 500 has succeeded, so a redelivery after one of their 500s does not count the account twice.
  void trackFunnel("account_created", { account: data.id }, {}, hostname);
  return invite;
}

/**
 * An invited sign-up. A missing or unknown reservation spends nothing and still answers 200, so Clerk does not retry
 * an event that has nothing to do; a failure to spend answers 500, and the retry (or the newcomer's first `/friends`)
 * finishes it, since the spend is one transaction and idempotent.
 */
async function spendOnCreated(data: { id?: unknown; first_name?: unknown; public_metadata?: unknown }): Promise<Response> {
  const reservationId = reservationIdFrom(data.public_metadata);
  if (reservationId === null) return new Response("Ignored", { status: 200 });
  if (typeof data.id !== "string" || data.id.length === 0) return new Response("No user id", { status: 400 });
  try {
    const result = await spendInviteOnSignUp(data.id, reservationId, data.first_name);
    console.info(`[clerk-webhook] user.created: invite ${result.spent ? "spent" : result.reason}`);
    // A flyer hand-over names its CLAIM in the same metadata: no reservation by that id means it may be one.
    if (!result.spent && result.reason === "unknown") {
      const flyer = await spendFlyerOnSignUp(data.id, reservationId, data.first_name);
      console.info(`[clerk-webhook] user.created: flyer ${flyer.spent ? "spent" : flyer.reason}`);
    }
    return new Response("Handled", { status: 200 });
  } catch (error) {
    console.error("[clerk-webhook] user.created: invite spend failed");
    captureServerError("clerk-webhook:invite", error);
    return new Response("Spend failed", { status: 500 });
  }
}

/**
 * An account's addresses changed: its mailbox rows follow (`account_mailboxes`, the gate against an alias redeeming as a second
 * person). Needs the `user.updated` event subscribed in the Clerk dashboard (docs/agents/ops.md); until it is, the rows hold what
 * `user.created` and the backfill wrote. Idempotent, so a retry is harmless.
 */
async function handleUpdated(data: { id?: unknown; email_addresses?: unknown }): Promise<Response> {
  if (typeof data.id !== "string" || data.id.length === 0) return new Response("No user id", { status: 400 });
  return (await syncMailboxes(data)) ?? new Response("Synced", { status: 200 });
}

/** Write the account's mailbox rows from its payload; null when done (or nothing to do), a 500 for a retry when the write fails. */
async function syncMailboxes(data: { id?: unknown; email_addresses?: unknown }): Promise<Response | null> {
  if (typeof data.id !== "string" || data.id.length === 0 || !Array.isArray(data.email_addresses)) return null;
  try {
    const plan = mailboxPlan(data, mailboxEnv());
    if (plan.unhashed > 0) captureServerWarning("clerk-webhook:mailbox-key", "mailbox key missing or too short: an address went unrecorded");
    await syncAccountMailboxes(data.id, plan);
    return null;
  } catch (error) {
    console.error("[clerk-webhook] mailbox sync failed");
    captureServerError("clerk-webhook:mailbox", error);
    return new Response("Mailbox sync failed", { status: 500 });
  }
}
