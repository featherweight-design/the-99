import { sql } from "drizzle-orm";
import { db } from "../../db";
import { refusedModelCalls } from "../../db/schema";
import type { CreditSource } from "./credit-rule";

/** One row per player and feature in this window, so a mashed button cannot flood the table. */
export const REFUSED_LOG_WINDOW_MS = 5 * 60 * 1000;
/** A write that has not answered by now is given up on: the pool is held by the very transaction that refused. */
export const REFUSED_LOG_TIMEOUT_MS = 2000;

export type RefusedCall = {
  userId: string;
  feature: string;
  /** The lot the player held at the time, or `free` when none held a credit. */
  source: CreditSource | "free";
  cause: "free" | "credits" | "paid-limit";
  /** The daily limit that applied: the paid limit when a lot is held, else the free one. */
  limit: number;
  now: Date;
};

/**
 * Records a refusal at the daily limit, on the global pool (its own connection), so the caller's rollback cannot take
 * it. Fails open: it never throws, and gives up after `REFUSED_LOG_TIMEOUT_MS`, so what the player sees is the same
 * with or without it. The caller's per-player lock is still held while this runs and serialises a mashed button, so
 * the not-exists check below decides the window.
 */
export async function recordRefusedCall(call: RefusedCall): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const since = new Date(call.now.getTime() - REFUSED_LOG_WINDOW_MS);
    // `db.execute` returns a lazy thenable that runs its query once per `.then`; a real promise runs it once.
    const write = Promise.resolve(db.execute(sql`
      insert into ${refusedModelCalls} (user_id, feature, source, cause, limit_applied, created_at)
      select ${call.userId}, ${call.feature}, ${call.source}, ${call.cause}, ${call.limit}, ${call.now}
      where not exists (
        select 1 from ${refusedModelCalls} r
        where r.user_id = ${call.userId} and r.feature = ${call.feature} and r.created_at > ${since}
      )`));
    write.catch(() => {});
    await Promise.race([write, new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error("timeout")), REFUSED_LOG_TIMEOUT_MS); })]);
  } catch (error) {
    console.error("refused-log: write failed", error instanceof Error ? error.message : "unknown");
  } finally {
    clearTimeout(timer);
  }
}
