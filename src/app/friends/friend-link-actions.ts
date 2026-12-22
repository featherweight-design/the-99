"use server";

// Add a friend (friend links R1, PR 3): the reader's own reusable link, its QR and code; Reset; and a friend's code typed
// in. Each action takes the reader from the session. FRIEND_LINKS_ENABLED was retired 2026-12-21 (always on).

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { requireUserId } from "../../lib/auth";
import { mailEnv } from "../../lib/invites/mail";
import { resolveFlags } from "../../lib/flags/snapshot";
import { openSignUpEnabled } from "../../lib/sign-up/flag";
import { inviteSecret } from "../../lib/invites/tokens";
import { enforceHit } from "../../lib/rate/observe";
import { invitePath, originFrom } from "../../lib/social/client-rules";
import { ownLinkKey, resetLinkKey } from "../../lib/social/friend-link-keys";
import { sendFriendRequest, type RequestOwner } from "../../lib/social/friend-requests";
import { ensureSenderProfile } from "./sender-profile";

/** `open`: anyone can make an account, so the link spends no invite. */
export type FriendLinkView = { url: string; code: string; open?: true };
export type FriendLinkOutcome = { ok: true; link: FriendLinkView } | { ok: false; reason: "failed" | "limited" };


const shown = async (origin: string, key: { token: string; code: string }): Promise<FriendLinkView> => ({
  url: `${origin}${invitePath(key.token)}`,
  code: key.code,
  ...(openSignUpEnabled(await resolveFlags(null)) ? { open: true as const } : {}),
});

/** The reader's own link and code, minted on the first read (the profile first: a key needs one). */
export async function loadFriendLinkAction(): Promise<FriendLinkOutcome> {
  const userId = await requireUserId();
  const origin = originFrom(await headers());
  if (origin === null) return { ok: false, reason: "failed" };
  await ensureSenderProfile(userId);
  const key = await ownLinkKey(userId, inviteSecret(mailEnv()));
  return key.ok ? { ok: true, link: await shown(origin, key.key) } : { ok: false, reason: "failed" };
}

/** Reset (G5, H3): a new link and code; the old ones open nothing. ENFORCED `friend-reset-day`, 5 a day. */
export async function resetFriendLinkAction(): Promise<FriendLinkOutcome> {
  const userId = await requireUserId();
  // The origin first (as `createInviteAction` reads it): a reset whose new link could not be handed back would retire
  // the old one and answer "failed", and each Try again would spend another of the day's resets.
  const origin = originFrom(await headers());
  if (origin === null) return { ok: false, reason: "failed" };
  if ((await enforceHit(userId, "friend-reset-day")) !== null) return { ok: false, reason: "limited" };
  const key = await resetLinkKey(userId, inviteSecret(mailEnv()));
  return key.ok ? { ok: true, link: await shown(origin, key.key) } : { ok: false, reason: "failed" };
}

export type CodeSendOutcome =
  | { ok: true; outcome: "sent" | "alreadyFriends" | "nowFriends"; owner: RequestOwner }
  | { ok: false; reason: "wrong" | "own" | "limited" | "failed" };

/** A friend's code typed in Add a friend: a request to its owner, or friends at once when they had asked first (A9). */
export async function sendCodeRequestAction(code: unknown): Promise<CodeSendOutcome> {
  const userId = await requireUserId();
  await ensureSenderProfile(userId);
  const sent = await sendFriendRequest(userId, { via: "code", code }, inviteSecret(mailEnv()));
  if (sent.ok) {
    // A new friend shows on /friends and on Home's Friends section, either of which the sheet was opened from;
    // naming one redraws whichever it is, and `/` would clear every reader's saved Home.
    if (sent.outcome === "nowFriends") {
      revalidatePath("/friends");
    }
    return sent;
  }
  if (sent.reason === "notFound") return { ok: false, reason: "wrong" };
  if (sent.reason === "self") return { ok: false, reason: "own" };
  if (sent.reason === "limited") return { ok: false, reason: "limited" };
  return { ok: false, reason: "failed" };
}
