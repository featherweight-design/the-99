/**
 * The reader's store for a server action (store preference, design #3200): their saved store, Mana Pool when the read
 * fails (`readerStoreForPage`, which logs the failure and never rejects). An action's result is drawn under the page's
 * `StoreProvider`, so the figures it returns come from the same store the page's links and labels name.
 *
 * Server-side by its imports.
 */
import { readerStoreForPage } from "./preference";
import type { Store } from "./rows";

export function readerStoreForAction(userId: string): Promise<Store> {
  return readerStoreForPage(userId);
}
