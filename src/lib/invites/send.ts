/**
 * The sender's two ways (plan `2026-10-16-invites.md`, §The sender's two ways). SERVER-ONLY. The actions decide the
 * reader and the switch; these decide everything about the invite.
 *
 * Every write that holds an invite takes the sender's lock (`lockSenderIn`) and re-reads what is left under it, so
 * two presses cannot both take the last one, and the invariant (`held` ≥ the rows holding) holds: a hold needs one
 * left.
 */
import { randomUUID } from "node:crypto";
import { and, desc, eq, gt, isNull, sql } from "drizzle-orm";
import { db } from "../../db";
import { isUniqueViolation } from "../db-error";
import { inviteReservations } from "../../db/schema";
import { inviteEmailParts, type InviteMailInput } from "../email/invite-mail";
import { ownDisplayName, readInviteSender } from "../social/friends";
import { clerkInvites, INVITATION_DAYS, type ClerkInvites } from "./clerk";
import { mailRefusal } from "./mail-limits";
import { mailConfig, mailEnv, sendMail, type Mail, type MailConfig, type MailEnv, type MailResult } from "./mail";
import { readCountIn, type Tx } from "./read";
import { HOLD_MS, isEmailShape, normalizeEmail, QR_TTL_MS } from "./rules";
import { heroKey, inviteSecret, qrToken, secretHash } from "./tokens";
import { reportSurvived } from "../sentry/survived";

/**
 * The sender's lock: every write that spends, holds or sets one sender's invites takes it first. It answers the time
 * to count by, read AFTER the lock is held (or the one a test gave), so a row that lapsed while the write waited for
 * the lock is counted as lapsed.
 */
export async function lockSenderIn(tx: Tx, senderId: string, given?: Date): Promise<Date> {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`invites:${senderId}`}))`);
  return given ?? new Date();
}

/** `limited` and `capped` are our own mail limits (`mailRefusal`): nothing was sent, and `waitMs` is how long until this address can be. */
export type SendResult =
  | { ok: true }
  | { ok: false; reason: "invalid" | "out" | "failed" | "capped" }
  | { ok: false; reason: "limited"; waitMs: number };

/**
 * The email invite: the sender's name, the one link (Clerk's invitation ticket) and, when the sender has commander art, the
 * address of their hand image. A thin wrapper over the pure builder in `src/lib/email/invite-mail.ts`.
 */
export function inviteMail(input: InviteMailInput): Mail {
  return { to: input.to, template: "invite" as const, ...inviteEmailParts(input) };
}
const PRIOR_COLUMNS = { state: inviteReservations.state, email: inviteReservations.email };
export type PriorSend = { state: string; email: string | null };

/**
 * What a repeated send (the same request id) answers, from the first one's row. It never reserves, asks Clerk or mails
 * again, so a repeat can never send a second email or hold a second invite.
 *
 * The id scheme: the client keeps one id per address until a send of it answers `ok`; every other answer (`failed`,
 * `out`, `invalid`, a throw, a give-up) keeps it, so Try again repeats the same request. The server frees an id only
 * where it KNOWS nothing was mailed: a send that Resend refused, whose Clerk request was rejected, or whose lost
 * Clerk answer was followed by its invitation ending (`revokeFor`), returns its invite and clears its `request_id` in
 * the same write (`returnReservation`), so the repeat finds no row and sends afresh. A failure with no row at all (out, unconfigured, the rate rule, a throw before the insert) leaves nothing to
 * find either. So a row found here is one whose outcome may have reached the inbox:
 *
 * - `reserved` → `ok`: the invite is holding for this address. The first mailed it (or perhaps did: a lost Resend
 *   answer), Clerk refused the address (answered `ok` too, R5), or the first is still sending: `ok` is what it answers
 *   unless its mail is refused, and answering `failed` would invite a send that could mail twice. A reserved row for
 *   another address (the client keeps one id per address, so only a forged repeat) answers `failed`.
 * - `spent` → `ok`: it was mailed and used.
 * - `returned` or `revoked` → `failed`, doing nothing: a row whose id was kept on purpose (the sweep's return of a
 *   row whose outcome was unknown, an admin revoke) or a legacy row. Mailing again could be a second email.
 *
 * The limits, accepted (none of them sends a second email):
 * - a first send that failed but whose return could not be written stays `reserved` until the sweep, so its repeat
 *   answers `ok` though nobody was mailed;
 * - a repeat that lands while the first is still sending answers `ok`, and if Resend then refuses the first's mail
 *   the sender was told "sent" for a mail that never went;
 * - the client keeps its id only while path 2 stays open: a send to the same address after Close or Back carries a new
 *   id, and if the first is still pending at Clerk, Clerk refuses the duplicate address (answered `ok`, no mail) while
 *   the second reservation holds an invite until the sweep returns it.
 */
export function repeatAnswer(prior: PriorSend, email: string): SendResult {
  if (prior.state === "spent") return { ok: true };
  if (prior.state === "reserved" && prior.email === email) return { ok: true };
  return { ok: false, reason: "failed" };
}

/**
 * An invite by email (R5). The reservation is committed BEFORE Clerk is asked, so an invitation Clerk makes always
 * names a row that exists. Clerk makes the invitation without mailing it (`notify: false`); the app mails its own
 * through Resend, which a misconfigured deployment refuses before anything is held (`failed`, nothing sent).
 *
 * After the commit, a refusal (an address with an account, or someone else's pending invitation) answers as a
 * success and keeps its reservation, so the sender learns nothing about the address. An invitation the app could not
 * mail (Resend refused it, or Clerk's answer was lost and its invitation is ended) is revoked and its invite returned:
 * `failed`, and the sender may try again. One whose ending is not known keeps holding for the sweep, still `failed`,
 * since nobody was mailed. A Resend send with no answer may have been delivered, so it keeps its invitation and
 * answers as sent.
 */
export async function sendEmailInvite(
  senderId: string,
  rawEmail: string,
  deps: {
    /** Where the invitation's link lands (`invitationRedirectUrl`), resolved by the action. */
    redirectUrl: string | null;
    clerk?: ClerkInvites;
    now?: Date;
    env?: MailEnv;
    senderName?: string | null;
    mail?: (config: MailConfig | null, mail: Mail) => Promise<MailResult>;
    /** The press's own id (`repeatAnswer`); none sends as before, with nothing to find a repeat by. */
    requestId?: string | null;
  },
): Promise<SendResult> {
  if (!isEmailShape(rawEmail)) return { ok: false, reason: "invalid" };
  const email = normalizeEmail(rawEmail);
  const clerk = deps.clerk ?? clerkInvites;
  const config = mailConfig(deps.env ?? mailEnv());
  if (!config) {
    console.warn("[invites] invite-email unconfigured");
    return { ok: false, reason: "failed" };
  }
  // The profile is made before the send (`ensureSenderProfile`); read beside the reservation, not before it.
  const senderName = deps.senderName !== undefined ? Promise.resolve(deps.senderName)
    : ownDisplayName(senderId).catch((error) => {
      reportSurvived("invites.sender-name", error);
      return null;
    });

  const requestId = deps.requestId ?? null;
  let reserved: { id: string } | { prior: PriorSend } | null;
  try {
    reserved = await db.transaction(async (tx) => {
      const now = await lockSenderIn(tx, senderId, deps.now);
      // A repeat of a send, read under the lock, so two presses with one id serialize: the second sees the first's row.
      // Read before the count, so a repeat of the send that took the last invite is not answered `out`.
      if (requestId !== null) {
        const [prior] = await tx.select(PRIOR_COLUMNS).from(inviteReservations)
          .where(and(eq(inviteReservations.userId, senderId), eq(inviteReservations.requestId, requestId)));
        if (prior) return { prior };
      }
      const { count } = await readCountIn(tx, senderId, now);
      if (count.out) return null;
      const [row] = await tx.insert(inviteReservations).values({
        userId: senderId,
        kind: "email",
        state: "reserved",
        email,
        holdsUntil: new Date(now.getTime() + HOLD_MS),
        createdAt: now,
        requestId,
      }).returning({ id: inviteReservations.id });
      return { id: row.id };
    });
  } catch (error) {
    // The unique index is the backstop for the lock: a row with this id committed first, so this is a repeat.
    if (requestId === null || !isUniqueViolation(error)) throw error;
    const [prior] = await db.select(PRIOR_COLUMNS).from(inviteReservations)
      .where(and(eq(inviteReservations.userId, senderId), eq(inviteReservations.requestId, requestId)));
    if (!prior) throw error;
    reserved = { prior };
  }
  if (reserved === null) return { ok: false, reason: "out" };
  if ("prior" in reserved) return repeatAnswer(reserved.prior, email);
  const reservationId = reserved.id;

  // Our recipient and daily mail limits, before Clerk is asked for an invitation: a refusal after it would create and then revoke
  // one per press. The reservation is given back and the sender is told which limit stopped it, never that it was sent.
  const refused = await mailRefusal(email);
  if (refused) {
    console.warn("[invites] invite-email refused by the mail limits");
    await returnReservation(reservationId);
    return refused.reason === "limited" ? { ok: false, reason: "limited", waitMs: refused.waitSec * 1000 } : { ok: false, reason: "capped" };
  }
  // The hand's address is worked out beside Clerk's call, not after it (it never rejects: a failed read is the plain hand).
  const hand = handFor(senderId, reservationId, config.origin, deps.env ?? mailEnv());
  const made = await clerk.create({ emailAddress: email, reservationId, notify: false, redirectUrl: deps.redirectUrl });
  if (made.ok) {
    let stored: boolean | null = null;
    try {
      const rows = await db.update(inviteReservations).set({ clerkInvitationId: made.id })
        .where(and(eq(inviteReservations.id, reservationId), eq(inviteReservations.state, "reserved")))
        .returning({ id: inviteReservations.id });
      stored = rows.length > 0;
    } catch (error) {
      reportSurvived("invites.send-store", error);
      // The invitation exists without its id stored: the sweep reconciles it, as it does an indeterminate send.
      console.warn("[invites] invite-email made, id not stored");
    }
    // The reservation was resolved while Clerk was asked (an admin revoke): its invite is back, so the ticket just
    // made must not stay usable, and is never mailed.
    if (stored === false) {
      if (!(await clerk.revoke(made.id))) console.warn("[invites] invite-email: late invitation not revoked");
      return { ok: true };
    }
    const sent: MailResult = made.url === null
      ? { ok: false, reason: "failed" }
      : await (deps.mail ?? sendMail)(config, {
        ...inviteMail({
          to: email, senderName: await senderName, url: made.url, days: INVITATION_DAYS, origin: config.origin,
          ...(await hand),
        }),
        // Resend's own backstop: one key sends at most once (for its 24 hours). Keyed on the RESERVATION, not the
        // request: a request id freed by a refused send (`returnReservation`) is sent afresh under a new reservation,
        // whose mail must not collide with the refused one's key.
        idempotencyKey: `invite-email/${reservationId}`,
        limitsChecked: true,
      });
    // Delivered, or perhaps delivered: a lost answer keeps its invitation, so a link that reached the inbox works.
    if (sent.ok || sent.reason === "indeterminate") return { ok: true };
    console.warn(`[invites] invite-email not mailed${made.url === null ? " url=none" : ""}`);
    // Nobody was mailed: the ticket is ended and the invite given back, so the sender can try again.
    if (await clerk.revoke(made.id)) await returnReservation(reservationId);
    else console.warn("[invites] invite-email: unmailed invitation not revoked");
    return { ok: false, reason: "failed" };
  }
  if (made.reason === "refused") {
    console.info(`[invites] invite-email refused code=${made.code ?? "none"}`);
    return { ok: true };
  }
  if (made.reason === "rejected") {
    // Clerk refused the request, not the address (`redirect_url`, even after the retry without it): it made nothing and
    // nobody was mailed, so the invite is given back and the sender told it failed, never that it was sent.
    console.warn("[invites] invite-email rejected");
    await returnReservation(reservationId);
    return { ok: false, reason: "failed" };
  }
  console.warn("[invites] invite-email indeterminate");
  // Clerk may have made it, unmailed (`notify: false`). End it now and give the invite back; when that is not known,
  // the reservation keeps holding and the sweep reconciles it by its address (PR 3).
  if (await clerk.revokeFor(email, reservationId)) await returnReservation(reservationId);
  else console.warn("[invites] invite-email: indeterminate invitation not reconciled");
  return { ok: false, reason: "failed" };
}

/**
 * Gives an email reservation's invite back, its address erased, unless it was resolved meanwhile (an admin revoke). A
 * failure leaves it holding until the sweep returns it; it never reaches the action, whose catch means "before the
 * reservation".
 *
 * Every return here is a send that ended DEFINITIVELY without mail (Resend refused it, Clerk refused the request, or Clerk's
 * answer was lost and its invitation is now ended: made with `notify: false`, never mailed by the app), so its request
 * id is cleared in the same write and a repeat of it finds no row and sends afresh (`repeatAnswer`). Where the outcome
 * stays unknown (an ending that failed, a lost Resend answer), no return is written and the id stays on the row.
 */
async function returnReservation(reservationId: string): Promise<void> {
  try {
    await db.update(inviteReservations)
      .set({
        state: "returned", email: null, clerkInvitationId: null, resolvedAt: new Date(), requestId: null,
      })
      .where(and(eq(inviteReservations.id, reservationId), eq(inviteReservations.state, "reserved")));
  } catch (error) {
    reportSurvived("invites.send-return", error);
    console.warn("[invites] invite-email: unmailed reservation not returned");
  }
}

export type QrResult =
  | { ok: true; token: string; expiresAt: Date }
  | { ok: false; reason: "out" | "unconfigured" };

/**
 * An invite QR (R3). A live one is returned as it is, from any page or device, by recomputing its token; only
 * without one does it take an invite (and refuse when none is left). Without the code secret nothing is written:
 * a token cannot be derived, so no QR could be shown for the invite it held.
 */
export async function showInviteQr(
  senderId: string,
  secret: string | null,
  given?: Date,
): Promise<QrResult> {
  if (!secret) return { ok: false, reason: "unconfigured" };
  return db.transaction(async (tx) => {
    const now = await lockSenderIn(tx, senderId, given);
    const [live] = await tx.select({
      id: inviteReservations.id, expiresAt: inviteReservations.qrExpiresAt, hash: inviteReservations.qrTokenHash,
    })
      .from(inviteReservations)
      .where(and(
        eq(inviteReservations.userId, senderId),
        eq(inviteReservations.state, "qr_open"),
        gt(inviteReservations.qrExpiresAt, now),
        // A friend link's newcomer row is somebody else's join, never the sender's own QR to show again.
        isNull(inviteReservations.linkKeyId),
      ))
      .orderBy(desc(inviteReservations.qrExpiresAt))
      .limit(1);
    if (live?.expiresAt) {
      const token = qrToken(secret, live.id);
      if (secretHash(token) === live.hash) return { ok: true as const, token, expiresAt: live.expiresAt };
      // The code secret changed since this QR was made: no token derivable now opens it, so it is returned (its
      // invite back) and a new one is made below.
      await tx.update(inviteReservations).set({ state: "returned", resolvedAt: now })
        .where(eq(inviteReservations.id, live.id));
    }

    const { count } = await readCountIn(tx, senderId, now);
    if (count.out) return { ok: false as const, reason: "out" as const };
    const id = randomUUID();
    const token = qrToken(secret, id);
    const expiresAt = new Date(now.getTime() + QR_TTL_MS);
    await tx.insert(inviteReservations).values({
      id,
      userId: senderId,
      kind: "qr",
      state: "qr_open",
      qrTokenHash: secretHash(token),
      qrExpiresAt: expiresAt,
      createdAt: now,
    });
    return { ok: true as const, token, expiresAt };
  });
}

/** What the sender's sheet shows of its QR (Q2 to Q4). */
export type QrWatch = { state: "live"; secondsLeft: number } | { state: "claimed" } | { state: "expired" };

/**
 * The sender's own QR, by its token: null when no row of THIS sender's has it, so a token read alone tells another
 * account nothing. A claim (the newcomer's Send code) or a spend reads as claimed; a lapse, a return or a revoke as
 * expired.
 */
export async function readSenderQr(senderId: string, token: string, now: Date = new Date()): Promise<QrWatch | null> {
  const [row] = await db.select({ state: inviteReservations.state, expiresAt: inviteReservations.qrExpiresAt })
    .from(inviteReservations)
    .where(and(eq(inviteReservations.userId, senderId), eq(inviteReservations.qrTokenHash, secretHash(token))));
  if (!row) return null;
  return qrWatch(row.state, row.expiresAt, now);
}

export function qrWatch(state: string, expiresAt: Date | null, now: Date): QrWatch {
  if (state === "claimed" || state === "spent") return { state: "claimed" };
  if (state === "qr_open" && expiresAt && expiresAt.getTime() > now.getTime()) {
    return { state: "live", secondsLeft: Math.ceil((expiresAt.getTime() - now.getTime()) / 1000) };
  }
  return { state: "expired" };
}

/**
 * The hand image's address and the commander's name for an invite email, or no hand (the plain one is drawn) when the sender has no
 * commander art, the read fails, or the invite secret is missing. A failure never fails the send: the plain hand is a whole email.
 * The address carries a sealed key, never the reservation id (`heroKey`); the picture itself is drawn when a client fetches it.
 */
async function handFor(senderId: string, reservationId: string, origin: string, env: MailEnv): Promise<{ handUrl: string | null; commanderName: string | null }> {
  const none = { handUrl: null, commanderName: null };
  const secret = inviteSecret(env);
  if (!secret) return none;
  try {
    const face = await readInviteSender(senderId);
    const commander = face?.commander;
    if (!commander?.artCropUri) return none;
    const key = heroKey(secret, reservationId);
    return key === null ? none : { handUrl: `${origin}/email/hand/${key}.png`, commanderName: commander.name };
  } catch (error) {
    reportSurvived("invites.hand-art", error);
    return none;
  }
}
