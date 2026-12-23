"use server";

// The sender's two ways to invite someone new (plan `2026-10-16-invites.md`, PR 2). Each action
// takes the reader from the session.

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { requireUserId } from "../../lib/auth";
import { ensureSenderProfile } from "./sender-profile";
import { atFloor } from "../../lib/invites/floor";
import { sendEmailInvite, showInviteQr, type SendResult } from "../../lib/invites/send";
import { isRequestId, joinPath } from "../../lib/invites/rules";
import { inviteSecret } from "../../lib/invites/tokens";
import { requestInvitationRedirectUrl } from "../../lib/invites/request-redirect";
import { enforceHit } from "../../lib/rate/observe";
import { originFrom } from "../../lib/social/client-rules";
import { reportSurvived } from "../../lib/sentry/survived";

/** `paced`: this sender pressed Send more than the hourly press limit allows; nothing was held, and `waitMs` is when the hour turns. */
export type SendEmailInviteOutcome = SendResult | { ok: false; reason: "paced"; waitMs: number };

/**
 * By email (R5). `invalid` is the address's shape (E1), checked before anything else, and `out` none left; neither
 * reaches Clerk. A Clerk refusal answers `ok`, at the floor, like a success. `failed` (E6) is any send in which
 * nobody was mailed: mail unconfigured or a failure before the reservation committed (nothing held), Resend refusing
 * the mail or Clerk's answer lost (the invitation ended and the invite returned, or, when that is not known, held
 * until the sweep returns it). It waits for the floor too.
 *
 * `requestId` is the press's own id (a UUID the client mints per send and keeps for its Try again): a repeat of it
 * reserves, asks Clerk and mails nothing, and answers what the first came to (`sendEmailInvite`). One that is given
 * but is not a UUID is refused as `failed` before anything is counted or held. One that is absent is a tab still on the
 * build before this one: it sends as it always did, without the repeat check, rather than failing until it reloads.
 */
export async function sendEmailInviteAction(email: unknown, requestId?: unknown): Promise<SendEmailInviteOutcome> {
  const userId = await requireUserId();
  if (typeof email !== "string") return { ok: false, reason: "invalid" };
  const id = requestId === undefined ? null : isRequestId(requestId) ? requestId : undefined;
  if (id === undefined) return { ok: false, reason: "failed" };
  // Refused before anything is reserved, so nothing is held; the sender is told it is their own pace and when it lifts.
  const pacedSec = await enforceHit(userId, "invite-email");
  if (pacedSec !== null) return { ok: false, reason: "paced", waitMs: pacedSec * 1000 };
  // The newcomer's friend row lists the sender through their profile: made first (sender-profile.ts).
  await ensureSenderProfile(userId);
  // The invitation's link lands on the deployment's own /sign-up, never on an origin the request names (`redirect.ts`).
  const redirectUrl = await requestInvitationRedirectUrl();
  const outcome = await atFloor(async (): Promise<SendEmailInviteOutcome> => {
    try {
      return await sendEmailInvite(userId, email, { redirectUrl, requestId: id });
    } catch (error) {
      reportSurvived("invites.email-send", error);
      console.warn("[invites] invite-email failed before the reservation");
      return { ok: false, reason: "failed" };
    }
  });
  if (outcome.ok) revalidatePath("/friends");
  return outcome;
}

export type ShowInviteQrOutcome =
  | { ok: true; token: string; url: string; expiresAt: Date }
  | { ok: false; reason: "out" | "unconfigured" | "noOrigin" };

/**
 * At the table (R3): the live QR again, or a new one holding an invite. The origin is read BEFORE the write, so a
 * request whose host cannot be read holds nothing it could not hand back.
 */
export async function showInviteQrAction(): Promise<ShowInviteQrOutcome> {
  const userId = await requireUserId();
  const origin = originFrom(await headers());
  if (origin === null) return { ok: false, reason: "noOrigin" };
  await ensureSenderProfile(userId);
  const secret = inviteSecret({ INVITE_CODE_SECRET: process.env.INVITE_CODE_SECRET });
  if (!secret) console.warn("[invites] invite-qr unconfigured");
  const shown = await showInviteQr(userId, secret);
  if (!shown.ok) return shown;
  revalidatePath("/friends");
  return { ok: true, token: shown.token, url: `${origin}${joinPath(shown.token)}`, expiresAt: shown.expiresAt };
}
