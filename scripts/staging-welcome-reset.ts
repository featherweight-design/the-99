// Staging only: clear one account's welcome mailbox claim and give it a fresh welcome lot, so a tester can walk the
// Welcome flow again. Dispatched by `.github/workflows/staging-welcome-reset.yml`; the workflow holds the staging secrets.
//
// - The account is named by its `social_profiles.public_id` (WELCOME_RESET_PUBLIC_ID), never a Clerk id.
// - Staging's claim key (SENTRY_USER_HASH_KEY, else ANON_KEY_SALT) was rotated, so the old claim row's hash cannot be matched.
//   The account's welcome lot is found by the account, and removed with the spend rows that name it; at most one lot may exist (none is fine)
//   or nothing changes. A claim row matching the account's address under the new key, if any, is deleted too.
// - The lot is `grantWelcome`, the webhook's own path, called with the account's creation time set to now (the lot runs 30
//   days from this reset; an older account would get `expired`) and with the welcome switches read as on: a deliberate
//   staging write, not a sign-up. If the grant does not go through, or throws, a claim row this run cleared is put back.
// - Refuses any database whose own `neon.branch_id` is not staging, before any Clerk read or write. Prints counts and
//   reasons only: never an id, an address or a hash.
//
// First, and on its own line: the helper's import loads `.env`.
import { requireEnv } from "./lib/env.mjs";
import { createClerkClient } from "@clerk/nextjs/server";
import { and, eq, sql } from "drizzle-orm";

import { db } from "../src/db";
import { creditGrants, modelCalls, socialProfiles, welcomeEmailClaims } from "../src/db/schema";
import { hashKey } from "../src/lib/analytics/funnel-events";
import { primaryVerifiedEmail, welcomeEmailHash } from "../src/lib/payments/canonical-email";
import { lockSenderIn } from "../src/lib/invites/send";
import { grantWelcome } from "../src/lib/payments/welcome";
import { clerkPage } from "./lib/welcome-claims-backfill.mjs";
import { parsePublicId, stagingOnly } from "./lib/staging-welcome-reset.mjs";

// The two switches this deliberate staging write reads as on (not process.env: the account's switches are not the point).
const SWITCHES_ON = { PAYMENTS_ENABLED: "true", WELCOME_CREDITS_ENABLED: "true" } as unknown as NodeJS.ProcessEnv;

function refuse(reason: string): never {
  console.error(`refused: ${reason}`);
  process.exit(1);
}

async function main() {
  const input = parsePublicId(process.env.WELCOME_RESET_PUBLIC_ID);
  if (!input.ok) refuse(input.reason);
  const keys = { SENTRY_USER_HASH_KEY: process.env.SENTRY_USER_HASH_KEY, ANON_KEY_SALT: process.env.ANON_KEY_SALT };
  if (!hashKey(keys)) refuse("no usable claim key: set SENTRY_USER_HASH_KEY (or ANON_KEY_SALT), 32+ characters, to staging's value");
  const { CLERK_SECRET_KEY } = requireEnv(["DATABASE_URL", "CLERK_SECRET_KEY"]);

  const [{ branch }] = (await db.execute(sql`select current_setting('neon.branch_id', true) as branch`)).rows as { branch: string | null }[];
  const target = stagingOnly(branch);
  if (!target.ok) refuse(target.reason);

  const [profile] = await db.select({ userId: socialProfiles.userId }).from(socialProfiles).where(eq(socialProfiles.publicId, input.id));
  if (!profile) refuse("no account on staging has that public id");
  const userId = profile.userId;

  const clerk = createClerkClient({ secretKey: CLERK_SECRET_KEY });
  const page = clerkPage(await clerk.users.getUserList({ userId: [userId], limit: 1 }));
  if (!page.ok) refuse(page.reason);
  if (page.users.length !== 1) refuse("Clerk does not know that account");
  const email = primaryVerifiedEmail(page.users[0].raw ?? {});
  const emailHash = email ? welcomeEmailHash(email, keys) : null;
  if (!emailHash) refuse("the account has no verified primary address to key a claim on");

  // Under the account's own lock (the one `grantWelcome` takes), so a webhook grant cannot slip in between the removal and
  // the new grant. The staging claim key was rotated, so the old claim row's hash cannot be matched: the account's lot is
  // found by the ACCOUNT, and removed with the spend rows that name it (`model_calls.credit_grant_id` is the only reference
  // to a lot). At most one lot may exist (none is fine); more than one changes nothing, and a lot that will not delete rolls the transaction back. A claim row that matches under the new key
  // (none, after a rotation) goes too.
  const removed = await db.transaction(async (tx) => {
    await lockSenderIn(tx, userId);
    const lots = await tx.select({ id: creditGrants.id }).from(creditGrants)
      .where(and(eq(creditGrants.userId, userId), eq(creditGrants.source, "welcome")));
    if (lots.length > 1) return { lots: lots.length, spend: 0, claims: 0 } as const;
    let spend = 0;
    if (lots.length === 1) {
      spend = (await tx.delete(modelCalls).where(eq(modelCalls.creditGrantId, lots[0].id)).returning({ id: modelCalls.id })).length;
      const lot = await tx.delete(creditGrants).where(eq(creditGrants.id, lots[0].id)).returning({ id: creditGrants.id });
      if (lot.length !== 1) throw new Error("the welcome lot was not removed: rolled back");
    }
    const claims = await tx.delete(welcomeEmailClaims).where(eq(welcomeEmailClaims.emailHash, emailHash)).returning({ h: welcomeEmailClaims.emailHash });
    return { lots: lots.length, spend, claims: claims.length } as const;
  });
  if (removed.lots > 1) refuse(`the account holds ${removed.lots} welcome lots, more than one: nothing was changed`);
  console.log(`welcome lots removed        ${removed.lots}`);
  console.log(`lot spend rows removed      ${removed.spend}`);
  const cleared = removed.claims;
  console.log(`claim rows cleared          ${cleared}`);

  const putBack = () => cleared === 0 ? Promise.resolve() : db.insert(welcomeEmailClaims).values({ emailHash }).onConflictDoNothing();
  let result: Awaited<ReturnType<typeof grantWelcome>>;
  try {
    result = await grantWelcome(userId, new Date(), SWITCHES_ON, emailHash);
  } catch (e) {
    await putBack();
    throw e;
  }
  if (!result.granted) {
    await putBack();
    console.log(`welcome lot granted         no (${result.reason}); the old lot is already removed, so dispatch again once fixed`);
    process.exit(1);
  }
  console.log("welcome lot granted         yes (30 days from now)");
}

main().then(() => process.exit(0), (e: unknown) => {
  console.error(`failed: ${e instanceof Error ? e.message : String(e)}`);
  process.exit(1);
});
