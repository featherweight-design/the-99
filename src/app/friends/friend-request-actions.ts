"use server";

// Accept, Decline and Decline's Put back on a friend request in Waiting on you (friend links R1, F1 to F4, H2). The reader
// comes from the session; the requester is named by public id and resolved on a request naming the reader as its owner.

import { revalidatePath } from "next/cache";
import { requireUserId } from "../../lib/auth";
import { checkRewardsLater } from "../../lib/rewards/later";
import { answerFriendRequest, undoDecline } from "../../lib/social/friend-requests";

/** Accept or Decline. False: nothing was waiting (answered elsewhere or withdrawn). */
export async function answerFriendRequestAction(requesterPublicId: unknown, answer: "accept" | "decline"): Promise<boolean> {
  const userId = await requireUserId();
  if (answer !== "accept" && answer !== "decline") return false;
  const done = await answerFriendRequest(userId, requesterPublicId, answer);
  // A new friend shows on Home too, which reads friends live; naming `/` would clear every reader's saved Home.
  if (done) revalidatePath("/friends");
  if (done && answer === "accept") checkRewardsLater(userId);
  return done;
}

/** Put back on a Decline, within its short window (`DECLINE_UNDO_MS`): the request waits again. */
export async function undoDeclineAction(requesterPublicId: unknown): Promise<boolean> {
  const userId = await requireUserId();
  const done = await undoDecline(userId, requesterPublicId);
  if (done) revalidatePath("/friends");
  return done;
}
