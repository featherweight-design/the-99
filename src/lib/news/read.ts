import { and, eq, lt } from "drizzle-orm";
import { db } from "../../db";
import { checkInState } from "../../db/schema";
import { dayAfter } from "./home-rule";
import type { NewsPost } from "./posts";

/** Whether this account was here before the post's feature. Read per request, and only while a post is waiting for the reader. */
export async function hereBefore(userId: string, post: Pick<NewsPost, "day">): Promise<boolean> {
  const rows = await db
    .select({ userId: checkInState.userId })
    .from(checkInState)
    .where(and(eq(checkInState.userId, userId), lt(checkInState.firstSeenAt, dayAfter(post))))
    .limit(1);
  return rows.length > 0;
}
