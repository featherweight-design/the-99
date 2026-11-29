"use server";

// Social R1's writes (plan `2026-10-15-social-r1.md`, PR B; audit E12, E18). Every action takes the reader
// from the session. Each maps its library
// result to an outcome the screen draws, so a `false` that means "refused" never reads as done; only a
// revoke, a member removal, a pod delete and turning spares off may report `changed: false` as done (E12).
//
// Revalidation: a write made from `/friends` revalidates it inline, because that page redraws from the
// reply. The friend link's writes (accept, decline, the already-friends spend) are made from
// `/friend/[token]`, and an inline revalidation re-renders the CALLER's route into the reply: the card
// would redraw as a spent link over the outcome it is showing. So those defer `/friends` with `after()`.
// Nothing here names a social table: the writes live in `lib/social/`.

import { after } from "next/server";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { clerkClient } from "@clerk/nextjs/server";
import { isClerkAPIResponseError } from "@clerk/nextjs/errors";
import { requireUserId } from "../../lib/auth";
import { enforceHit } from "../../lib/rate/observe";
import { captureServerError } from "../../lib/sentry/capture";
import { ensureSenderProfile } from "./sender-profile";
import {
  createInvite, declineInvite, ownDisplayName, readInvite, redeemInvite, revokeInvite, setDisplayName, spendAlreadyFriendsInvite, unfriend,
} from "../../lib/social/friends";
import { setCommander } from "../../lib/social/commander";
import { addMembers, createPod, deletePod, leavePod, removeMember, renamePod, type LeaveOutcome } from "../../lib/social/pods";
import { askFriendToShareSpares, shareSparesWith, shareSparesWithFriend } from "../../lib/social/spares";
import { SPARE_SHARE_LIVE } from "../../lib/feed/flag";
import { cleanDisplayName, cleanPodName } from "../../lib/social/rules";
import { invitePath, isInviteToken, originFrom } from "../../lib/social/client-rules";
import {
  listFacePrintings, listOwnDeckFaces, searchFaceCards,
  type FaceCardHit, type FacePrintings, type FaceTile,
} from "../../lib/decks/commander-picker";
import { isUuid } from "../../lib/social/rules";
import { skipFacePrompt } from "../../lib/discovery/face-prompt";

const FRIENDS = "/friends";
const refreshFriends = () => revalidatePath(FRIENDS);
const refreshFriendsLater = () => after(() => revalidatePath(FRIENDS));

// --- Your face -------------------------------------------------------------------------------------

export type SetNameOutcome = { ok: true; displayName: string } | { ok: false; reason: "invalid" | "noProfile" | "limited" };

/**
 * One name, two doors (account settings, design call 3): `/friends` and Settings' Account both write here. The profile is
 * the name of record; Clerk's `firstName` follows it best effort, after the response (so after the profile write commits), so the hosted account
 * page and `accountIdentity` agree. A Clerk failure is reported, never shown.
 *
 * `invalid`: the name fails `cleanName` (empty, over 30 code points, a control character). `limited`: over the
 * `display-name` rule, ENFORCED, and checked after the name is cleaned so a refused shape costs nothing.
 */
export async function setDisplayNameAction(name: unknown): Promise<SetNameOutcome> {
  const userId = await requireUserId();
  const displayName = cleanDisplayName(name);
  if (displayName === null) return { ok: false, reason: "invalid" };
  if ((await enforceHit(userId, "display-name")) !== null) return { ok: false, reason: "limited" };
  if (!(await setDisplayName(userId, displayName))) return { ok: false, reason: "noProfile" };
  after(() => mirrorNameToClerk(userId));
  refreshFriends();
  return { ok: true, displayName };
}

async function mirrorNameToClerk(userId: string): Promise<void> {
  try {
    // The name as it stands NOW, not the one this request wrote: a later rename's mirror may run first or overlap, and
    // the profile is the name of record. `lastName` is cleared, or Clerk's fullName would read the new name with an old
    // surname (`accountIdentity` draws fullName and its initials).
    // Two passes at most: when a later rename committed while this write was on its way, write the newer name again.
    const clerk = await clerkClient();
    let firstName = await ownDisplayName(userId);
    for (let pass = 0; pass < 2 && firstName !== null; pass++) {
      await clerk.users.updateUser(userId, { firstName, lastName: "" });
      const now = await ownDisplayName(userId);
      if (now === firstName) return;
      firstName = now;
    }
  } catch (err) {
    // A 4xx is Clerk refusing this name (an attribute it validates): the profile keeps it, and a report per save would
    // repeat it for ever. Anything else is reported.
    if (!(isClerkAPIResponseError(err) && err.status >= 400 && err.status < 500)) captureServerError("name-clerk-mirror", err);
  }
}

export type SetCommanderOutcome = { ok: true } | { ok: false; reason: "noCard" | "badPrinting" | "noProfile" };

/**
 * Any card, in a printing of the player's choice (none: the card's default art). A null card clears the face back to
 * initials (`Use initials instead`).
 */
export async function setCommanderAction(oracleId: unknown, printingId: unknown = null): Promise<SetCommanderOutcome> {
  const userId = await requireUserId();
  const result = await setCommander(userId, oracleId, printingId);
  if (!result.ok) return result;
  refreshFriends();
  return { ok: true };
}

// --- The signature card (plan `2026-10-27-signature-card.md`; its own switch is retired) ---------------------------
// A pick is saved by `setCommanderAction` above, with the printing the screen offered.

export type FaceDeckTilesOutcome = { ok: true; tiles: FaceTile[] };

/** The deck row, each lead in its deck's own printing (call 2). A read, so nothing revalidates. */
export async function listDeckFacesAction(): Promise<FaceDeckTilesOutcome> {
  const userId = await requireUserId();
  return { ok: true, tiles: await listOwnDeckFaces(userId) };
}

export type FaceSearchOutcome = { ok: true; hits: FaceCardHit[] };

/** Any game card by name, with its type line and printing count (call 2, G3). Too short a query finds nothing. */
export async function searchFaceCardsAction(query: unknown): Promise<FaceSearchOutcome> {
  await requireUserId();
  return { ok: true, hits: await searchFaceCards(query) };
}

export type FacePrintingsOutcome = { ok: true; card: FacePrintings } | { ok: false; reason: "noCard" };

/** A card's printings screen (call 2, G3). `noCard`: not a uuid, not in the catalog, or not a game card. */
export async function listFacePrintingsAction(oracleId: unknown): Promise<FacePrintingsOutcome> {
  await requireUserId();
  if (!isUuid(oracleId)) return { ok: false, reason: "noCard" };
  const card = await listFacePrintings(oracleId);
  return card ? { ok: true, card } : { ok: false, reason: "noCard" };
}

export type SkipFacePromptOutcome = { ok: true };

/**
 * Skip on the first-run row, or ✕ on Home's strip (calls 4, 5): stops asking, for good. Done when already done. Made
 * from Home, so Home redraws in the reply: the flag moves the reader's stamp and retires Home's cached payload.
 */
export async function skipFacePromptAction(): Promise<SkipFacePromptOutcome> {
  const userId = await requireUserId();
  await skipFacePrompt(userId);
  revalidatePath("/");
  return { ok: true };
}

export type SetSignatureOutcome = SetCommanderOutcome;

/**
 * A pick made from Home's row or strip (calls 4, 5, 6): the picker opened in place. A reader asked there may have no
 * profile yet (an imported deck before /friends), so one is made first, as Add a friend does; then the pick saves as
 * on /friends, which stamps the ask done. Home redraws in the reply; /friends is deferred, as a write made away from it.
 */
export async function setSignatureCardAction(oracleId: unknown, printingId: unknown = null): Promise<SetSignatureOutcome> {
  const userId = await requireUserId();
  if (oracleId === null) return { ok: false, reason: "noCard" };
  await ensureSenderProfile(userId);
  const result = await setCommander(userId, oracleId, printingId);
  if (!result.ok) return result;
  revalidatePath("/");
  refreshFriendsLater();
  return { ok: true };
}

// --- Friend links ----------------------------------------------------------------------------------

export type CreateInviteOutcome =
  | { ok: true; token: string; url: string; expiresAt: Date }
  | { ok: false; reason: "tooMany" | "noOrigin" };

/**
 * One more link, addressed at the request's own origin (E7). The origin is read BEFORE the write, so a
 * request whose host cannot be read makes no link it could not hand back.
 */
export async function createInviteAction(): Promise<CreateInviteOutcome> {
  const userId = await requireUserId();
  const origin = originFrom(await headers());
  if (origin === null) return { ok: false, reason: "noOrigin" };
  await ensureSenderProfile(userId);
  const made = await createInvite(userId);
  if (!made.ok) return made;
  refreshFriends();
  return { ok: true, token: made.token, url: `${origin}${invitePath(made.token)}`, expiresAt: made.expiresAt };
}

/** A link already ended (or never yours) is gone either way: `changed: false` reads as done (E12). */
export type DoneOutcome = { ok: true; changed: boolean };

export async function revokeInviteAction(token: unknown): Promise<DoneOutcome> {
  const userId = await requireUserId();
  const changed = isInviteToken(token) && (await revokeInvite(userId, token));
  refreshFriends();
  return { ok: true, changed };
}

export type RedeemOutcome =
  | { ok: true; friend: { publicId: string }; alreadyFriends: boolean }
  | { ok: false; reason: "notFound" | "ended" | "self" };

/** Accept. The receipt on `/friends` is resolved by `friend.publicId` (E10). */
export async function redeemInviteAction(token: unknown): Promise<RedeemOutcome> {
  const userId = await requireUserId();
  if (!isInviteToken(token)) return { ok: false, reason: "notFound" };
  const result = await redeemInvite(userId, token);
  if (result.ok) refreshFriendsLater();
  return result;
}

export type DeclineOutcome = { ok: true } | { ok: false; reason: "ended" | "self" | "failed" };

/**
 * Decline. The library's `false` covers both an ended link and your own (E12), so a refusal is answered
 * from a fresh read: the card redraws as what the link now is, never as declined.
 */
export async function declineInviteAction(token: unknown): Promise<DeclineOutcome> {
  const userId = await requireUserId();
  if (!isInviteToken(token)) return { ok: false, reason: "ended" };
  if (await declineInvite(userId, token)) {
    refreshFriendsLater();
    return { ok: true };
  }
  const now = await readInvite(userId, token);
  if (now === null || now.state !== "open") return { ok: false, reason: "ended" };
  return { ok: false, reason: now.self ? "self" : "failed" };
}

export type SpendOutcome = { ok: true; spent: boolean };

/**
 * An already-friends link is spent by opening it (G4). Called ONCE from the landing after it mounts,
 * never from a render, which can run twice. It spends only a link that is open, not the reader's own, and
 * from someone the reader is already friends with, read fresh here: a stranger's open link is never
 * accepted by a page view. `spent: false` means there was nothing to spend, which the card does not draw.
 */
export async function spendFriendLinkAction(token: unknown): Promise<SpendOutcome> {
  const userId = await requireUserId();
  if (!isInviteToken(token)) return { ok: true, spent: false };
  // Marks the link used and writes no friendship, so an unfriend that lands first is never undone by a view.
  const spent = await spendAlreadyFriendsInvite(userId, token);
  if (spent) refreshFriendsLater();
  return { ok: true, spent };
}

export type UnfriendOutcome = { ok: true } | { ok: false; reason: "notFriend" };

/** `notFriend`: no friendship with that `publicId` stands, so there was nothing to remove. */
export async function unfriendAction(friendPublicId: unknown): Promise<UnfriendOutcome> {
  const userId = await requireUserId();
  const removed = await unfriend(userId, friendPublicId);
  refreshFriends();
  return removed ? { ok: true } : { ok: false, reason: "notFriend" };
}

// --- Pods ------------------------------------------------------------------------------------------

export type CreatePodOutcome = { ok: true; podId: string } | { ok: false; reason: "invalid" };

export async function createPodAction(name: unknown): Promise<CreatePodOutcome> {
  const userId = await requireUserId();
  const pod = await createPod(userId, name);
  if (pod === null) return { ok: false, reason: "invalid" };
  refreshFriends();
  return { ok: true, podId: pod.id };
}

export type RenamePodOutcome = { ok: true; name: string } | { ok: false; reason: "invalid" | "notOwner" };

/** `invalid` is the name; `notOwner` is a pod the reader does not own (or that is gone). */
export async function renamePodAction(podId: unknown, name: unknown): Promise<RenamePodOutcome> {
  const userId = await requireUserId();
  const clean = cleanPodName(name);
  if (clean === null) return { ok: false, reason: "invalid" };
  if (!(await renamePod(userId, podId, clean))) return { ok: false, reason: "notOwner" };
  refreshFriends();
  return { ok: true, name: clean };
}

/** A pod already gone is gone: `changed: false` reads as done (E12). */
export async function deletePodAction(podId: unknown): Promise<DoneOutcome> {
  const userId = await requireUserId();
  const changed = await deletePod(userId, podId);
  refreshFriends();
  return { ok: true, changed };
}

export type AddMembersOutcome = { ok: true; added: number } | { ok: false; reason: "invalid" | "notOwner" | "notFriend" };

/** All or none (E11): `notFriend` adds nobody. */
export async function addMembersAction(podId: unknown, friendPublicIds: unknown): Promise<AddMembersOutcome> {
  const userId = await requireUserId();
  const result = await addMembers(userId, podId, friendPublicIds);
  if (result.ok) refreshFriends();
  return result;
}

/** A member already out is out: `changed: false` reads as done (E12). */
export async function removeMemberAction(podId: unknown, memberPublicId: unknown): Promise<DoneOutcome> {
  const userId = await requireUserId();
  const changed = await removeMember(userId, podId, memberPublicId);
  refreshFriends();
  return { ok: true, changed };
}

export type LeavePodOutcome = { ok: true; outcome: Exclude<LeaveOutcome, "notMember"> } | { ok: false; reason: "notMember" };

export async function leavePodAction(podId: unknown): Promise<LeavePodOutcome> {
  const userId = await requireUserId();
  const outcome = await leavePod(userId, podId);
  if (outcome === "notMember") return { ok: false, reason: "notMember" };
  refreshFriends();
  return { ok: true, outcome };
}

export type ShareSparesOutcome = { ok: true; on: boolean } | { ok: false; reason: "notMember" };

/**
 * Share spares with a pod, or stop (E12). Turning it ON refuses as `notMember` for a pod the reader is not
 * in; turning it OFF always ends unshared, so the library's `false` there (already off) is done.
 */
export async function shareSparesWithAction(podId: unknown, on: unknown): Promise<ShareSparesOutcome> {
  const userId = await requireUserId();
  const want = on === true;
  const written = await shareSparesWith(userId, podId, want);
  if (want && !written) return { ok: false, reason: "notMember" };
  refreshFriends();
  return { ok: true, on: want };
}

export type ShareSparesWithFriendOutcome = { ok: true; on: boolean } | { ok: false; reason: "notFriend" };

/**
 * Share spares with one friend directly, or stop (Social R3 addendum, T4). Takes the friend's public id. Turning it ON
 * refuses as `notFriend` for anyone not the reader's friend; turning it OFF always ends unshared, so the library's
 * `false` there (already off) is done. The redraw is deferred with `after()`, so the response is not held on `/friends`.
 */
export async function shareSparesWithFriendAction(friendPublicId: unknown, on: unknown): Promise<ShareSparesWithFriendOutcome> {
  const userId = await requireUserId();
  const want = on === true;
  const written = await shareSparesWithFriend(userId, friendPublicId, want);
  if (want && !written) return { ok: false, reason: "notFriend" };
  refreshFriendsLater();
  return { ok: true, on: want };
}

export type AskToShareSparesOutcome = { ok: true } | { ok: false; reason: "held"; askedAt: string } | { ok: false; reason: "already" | "notFriend" | "unavailable" };

/**
 * Ask a friend to share their spares with the reader (Social R3 addendum A2; the press arrives with PR B). Takes the
 * friend's public id. One ask per pair per `SPARE_SHARE_ASK_DAYS`, decided on the server: a re-ask inside that window
 * is `held`, with when the last was made. `already` when the friend shares with the reader already. The redraw is
 * deferred with `after()`, as the share's is. `unavailable`, writing nothing, until `SPARE_SHARE_LIVE`: an ask made
 * before PR C would surface all at once when the kind is shown.
 */
export async function askFriendToShareSparesAction(friendPublicId: unknown): Promise<AskToShareSparesOutcome> {
  const userId = await requireUserId();
  if (!SPARE_SHARE_LIVE) return { ok: false, reason: "unavailable" };
  const outcome = await askFriendToShareSpares(userId, friendPublicId);
  if (!outcome.ok) {
    if (outcome.reason === "held") return { ok: false, reason: "held", askedAt: outcome.askedAt.toISOString() };
    return { ok: false, reason: outcome.reason === "not-friend" ? "notFriend" : "already" };
  }
  refreshFriendsLater();
  return { ok: true };
}
