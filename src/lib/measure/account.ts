/**
 * The timing account: the one account the `Measure decks` workflow signs in as, on staging and on production. It is nobody's, holds
 * copies of decks and no credits, and `MEASURE_METADATA` marks it so the sign-up webhook gives it no welcome credits and
 * does not count it as a new player.
 *
 * SERVER-ONLY. The account is a constant here and never an argument, so nothing that calls this can be signed in as a player.
 */
import { clerkClient } from "@clerk/nextjs/server";

const EXTERNAL_ID = "the-99-measure";
const EMAIL = "timing@the-99.dev";
export const MEASURE_METADATA = { measure: true } as const;

/** Whether a Clerk payload's public metadata, which only our server can write, marks the timing account. */
export function isMeasureAccount(publicMetadata: unknown): boolean {
  return typeof publicMetadata === "object" && publicMetadata !== null
    && (publicMetadata as { measure?: unknown }).measure === true;
}

/** A one-use sign-in ticket for the timing account, good for five minutes, making the account the first time. */
export async function measureTicket(): Promise<string> {
  const clerk = await clerkClient();
  const { data } = await clerk.users.getUserList({ externalId: [EXTERNAL_ID], limit: 1 });
  const account = data[0] ?? await clerk.users.createUser({
    externalId: EXTERNAL_ID,
    emailAddress: [EMAIL],
    firstName: "Timing",
    skipPasswordRequirement: true,
    publicMetadata: MEASURE_METADATA,
  });
  // The id is Clerk's own answer for a constant: refuse anything that is not that account before a ticket exists.
  if (account.externalId !== EXTERNAL_ID) throw new Error("measure: Clerk answered with another account");
  const { token } = await clerk.signInTokens.createSignInToken({ userId: account.id, expiresInSeconds: 300 });
  return token;
}
