/**
 * A reader's store (store preference, design #3200): the store every price they see is read from. Mana Pool is the
 * default, so a reader who never chose reads Mana Pool's tables exactly as before. A friend never sees another reader's
 * store. Its switch, `STORE_PREFERENCE_ENABLED`, was retired 2026-12-21 (always on).
 *
 * Server-side by its imports.
 */
import { eq, sql } from "drizzle-orm";

import { db } from "../../db";
import { recordSoftFailure } from "../cache/soft-failure";
import { userPrefs } from "../../db/schema";
import { STORES, type Store } from "./rows";
import { reportSurvived } from "../sentry/survived";

export { STORES };

/** A value as a store the app quotes, or null: the closed set `user_prefs_preferred_store_check` holds. */
export function parseStore(value: unknown): Store | null {
  return typeof value === "string" && (STORES as readonly string[]).includes(value) ? (value as Store) : null;
}

/** The store a reader's prices come from, given the column as read. */
export function storeOf(preferred: unknown): Store {
  return parseStore(preferred) ?? "manapool";
}

type Q = Pick<typeof db, "select" | "insert">;

/** The reader's store. A failed read throws, as every read here does. */
export async function readerStore(userId: string, q: Q = db): Promise<Store> {
  const [row] = await q.select({ preferred: userPrefs.preferredStore }).from(userPrefs).where(eq(userPrefs.userId, userId));
  return storeOf(row?.preferred);
}

/**
 * A page's read of the reader's store: Mana Pool when the read fails, so the page still draws, every figure and label
 * on it from one store. The failure is logged, since the reader then sees Mana Pool though they chose another.
 */
export function readerStoreForPage(userId: string): Promise<Store> {
  return readerStoreOrNull(userId).then((store): Store => store ?? "manapool");
}

/**
 * The reader's store, or null when the read fails (logged). For a page that prices in Mana Pool on a failure but must
 * not draw a control holding Mana Pool over a store the reader chose: Home, whose first-run store row is then left out.
 */
export function readerStoreOrNull(userId: string): Promise<Store | null> {
  return readerStore(userId).catch((error: unknown) => {
    reportSurvived("stores.reader-store", error);
    console.error("[store] reader store read failed; drawing Mana Pool", error);
    // Inside a cached load this keeps the fallback page out of the list cache. A page that reads the store before its
    // cache (Home, /decks) is outside that scope, so this does nothing there; its payload is then keyed on "manapool"
    // and drawn wholly in Mana Pool, which is correct for that key.
    recordSoftFailure();
    return null;
  });
}

/**
 * Saves the reader's choice in one statement: inserted with their prefs row, or set on it, only when it changes.
 * True when it changed. Mana Pool is stored as itself, not as null, so "chose Mana Pool" stays distinct from "never
 * chose" (the first-run row asks only the second).
 */
export async function setPreferredStore(userId: string, store: Store, q: Q = db): Promise<boolean> {
  const rows = await preferredStoreUpsert(userId, store, q);
  return rows.length > 0;
}

/** The upsert, apart so a test can render it: the update runs only when the stored choice differs. */
export function preferredStoreUpsert(userId: string, store: Store, q: Pick<typeof db, "insert"> = db) {
  return q
    .insert(userPrefs)
    .values({ userId, preferredStore: store })
    .onConflictDoUpdate({
      target: userPrefs.userId,
      set: { preferredStore: store },
      setWhere: sql`${userPrefs.preferredStore} is distinct from ${store}`,
    })
    .returning({ userId: userPrefs.userId });
}
