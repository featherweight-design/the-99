/** Source links' reads and writes. SERVER-ONLY. The rules are `rule.ts`; Admin's figures are `lib/admin/source-links.ts`. */
import { eq, isNull, sql } from "drizzle-orm";
import { db } from "../../db";
import { accountSources, accountTombstones, sourceLinks } from "../../db/schema";
import { tombstoneHash } from "../account/purge";
import { lockSenderIn } from "../invites/send";
import { parseLinkName, parseSlug } from "./rule";

export async function sourceLinkExists(slug: string): Promise<boolean> {
  const [row] = await db.select({ id: sourceLinks.id }).from(sourceLinks).where(eq(sourceLinks.slug, slug));
  return row !== undefined;
}

export async function countSourceVisit(slug: string): Promise<void> {
  await db.update(sourceLinks).set({ visits: sql`${sourceLinks.visits} + 1` }).where(eq(sourceLinks.slug, slug));
}

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/** Writes under the lock the purge takes, and never for a deleted account: a delayed `user.created` must not bring its row back. */
async function writeForLiving(userId: string, write: (tx: Tx) => Promise<unknown>): Promise<void> {
  await db.transaction(async (tx) => {
    await lockSenderIn(tx, userId);
    const [gone] = await tx.select({ id: accountTombstones.idHash }).from(accountTombstones).where(eq(accountTombstones.idHash, tombstoneHash(userId)));
    if (!gone) await write(tx);
  });
}

/** A new account, with no link known yet. Run again, or after the claim, it changes nothing. */
export async function recordAccountSource(userId: string, createdAt: Date): Promise<void> {
  await writeForLiving(userId, (tx) => tx.insert(accountSources).values({ userId, createdAt }).onConflictDoNothing());
}

/** Saves the link with a new account, once: an account that already has one keeps it. An unknown link saves nothing. */
export async function claimAccountSource(userId: string, createdAt: Date, slug: string): Promise<void> {
  const [link] = await db.select({ id: sourceLinks.id }).from(sourceLinks).where(eq(sourceLinks.slug, slug));
  if (!link) return;
  await writeForLiving(userId, (tx) => tx.insert(accountSources).values({ userId, createdAt, linkId: link.id })
    .onConflictDoUpdate({ target: accountSources.userId, set: { linkId: link.id }, setWhere: isNull(accountSources.linkId) }));
}

export type MakeLinkResult = { ok: true } | { ok: false; reason: "invalid" | "taken" };

/** Makes a link. The unique slug decides a tie, so two presses at once make one. The caller has decided it is an admin asking. */
export async function makeSourceLink(input: { name: unknown; slug: unknown }): Promise<MakeLinkResult> {
  const name = parseLinkName(input.name);
  const slug = parseSlug(input.slug);
  if (name === null || slug === null) return { ok: false, reason: "invalid" };
  const [made] = await db.insert(sourceLinks).values({ name, slug }).onConflictDoNothing().returning({ id: sourceLinks.id });
  return made ? { ok: true } : { ok: false, reason: "taken" };
}
