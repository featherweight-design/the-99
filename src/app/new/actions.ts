"use server";

import { markAboutVisited } from "../../lib/about/read";
import { requireUserId } from "../../lib/auth";
import { requestFlags } from "../../lib/flags/request";
import { seenKeyOf } from "../../lib/news/home-rule";

/**
 * A reader opened a feature's page, or closed its card on Home: Home never announces it to them again. Floor 0, which moves nothing,
 * and the write skips itself when the id is already there. An address that names no post they can open writes nothing.
 */
export async function markPostSeen(slug: unknown): Promise<void> {
  const userId = await requireUserId();
  const key = seenKeyOf(slug, await requestFlags(userId));
  if (key) await markAboutVisited(userId, 0, [key]);
}
