// Staging only: clear one account's welcome mailbox claim and give it a fresh welcome lot, so a tester can walk the
// Welcome flow again. Dispatched by `.github/workflows/staging-welcome-reset.yml`; the workflow holds the staging secrets.
//
// - The account is named by its `social_profiles.public_id` (WELCOME_RESET_PUBLIC_ID), never a Clerk id.
// - The claim is the webhook's own: the account's verified primary address read from Clerk, folded and keyed by
//   `welcomeEmailHash` (staging's key: SENTRY_USER_HASH_KEY, else ANON_KEY_SALT). It deletes that one claim row.
// - The lot is `grantWelcome`, the webhook's own path. It is called with the account's creation time set to now, so the lot
//   runs 30 days from this reset (an account older than 30 days would otherwise get `expired`), and with the welcome switches
//   read as on: this is a deliberate staging write, not a sign-up.
// - An account that already holds a welcome lot refuses before anything is deleted (one lot per account ever): nothing changes.
//   If the grant does not go through after the claim was cleared, the claim is put back.
// - Refuses any database whose own `neon.branch_id` is not staging, before any Clerk read or write. Prints counts and
//   reasons only: never an id, an address or a hash.
//
// First, and on its own line: the helper's import loads `.env`.
import { requireEnv } from "./lib/env.mjs";
import { createClerkClient } from "@clerk/nextjs/server";
import { and, eq, sql } from "drizzle-orm";

import { db } from "../src/db";
import { creditGrants, socialProfiles, welcomeEmailClaims } from "../src/db/schema";
import { hashKey } from "../src/lib/analytics/funnel-events";
import { primaryVerifiedEmail, welcomeEmailHash } from "../src/lib/payments/canonical-email";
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

  const cleared = await db.transaction(async (tx) => {
    const [held] = await tx.select({ id: creditGrants.id }).from(creditGrants)
      .where(and(eq(creditGrants.userId, userId), eq(creditGrants.source, "welcome")));
    if (held) return null;
    return (await tx.delete(welcomeEmailClaims).where(eq(welcomeEmailClaims.emailHash, emailHash)).returning({ h: welcomeEmailClaims.emailHash })).length;
  });
  if (cleared === null) refuse("the account already holds its welcome lot (one per account ever): nothing was changed");
  console.log(`claim rows cleared          ${cleared}`);

  const result = await grantWelcome(userId, new Date(), SWITCHES_ON, emailHash);
  if (!result.granted) {
    if (cleared > 0) await db.insert(welcomeEmailClaims).values({ emailHash }).onConflictDoNothing();
    console.log(`welcome lot granted         no (${result.reason}); the claim was put back`);
    process.exit(1);
  }
  console.log("welcome lot granted         yes (30 days from now)");
}

main().then(() => process.exit(0), (e: unknown) => {
  console.error(`failed: ${e instanceof Error ? e.message : String(e)}`);
  process.exit(1);
});
