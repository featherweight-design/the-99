import { createHash } from "node:crypto";

import { focusForHash } from "../strategy/focus-pick";

import type { Store } from "../stores/rows";

/**
 * Whether anything THE PLAYER did has changed since the last successful run. SERVER-ONLY:
 * `node:crypto`, as `src/lib/profile/fingerprint.ts`.
 *
 * Only the player's own changes are in the hash (Hugh, 2026-09-23): the list, the games and
 * their notes, the intent, and the collection. NO VERSION is in it. `PROMPT_VERSION` and
 * `PROFILE_VERSION` are stored on each run as their own columns, and a bump reopens the gate
 * under its own reason rather than telling a player their deck changed when it did not.
 *
 * The list half is `listFingerprint`'s answer, not a second hash of the decklist, so "the deck
 * changed" has one definition. The catalog generation is out, as it is from the profile's: a
 * weekly refresh that moves the staples does not reopen the gate on its own.
 */
export type FingerprintInput = {
  /** `listFingerprint(head)` — the player's list. */
  list: string;
  games: readonly {
    id: string;
    result: string;
    podSize: number;
    worked: readonly string[];
    hurt: readonly string[];
    note: string | null;
  }[];
  intent: string | null;
  /** The newest confirmed collection upload's `confirmed_at` (ISO), or null. `import.ts` is
   *  the only writer of `collection_items`, and the app's replace — `confirmUpload` — stamps
   *  it. The developer seed script (`pnpm db:seed:collection`) replaces without an upload row,
   *  so a seeded collection does not move this; a fixture account is the only reader of that. */
  collection: string | null;
  /**
   * The reader's collection generation token (`readCollectionGeneration`): it moves on EVERY collection
   * write, which `collection` (an upload's `confirmed_at`) does not. Joins the hash for an owned-only
   * deck alone, because only its answer depends on which cards the player owns; every other deck hashes
   * as before.
   */
  collectionGeneration?: string | null;
  /**
   * The deck's live locks (Locked, D6): locking a card on an unchanged list reopens the gate, since
   * it changes what a run may suggest. Joins the hash ONLY when non-empty, so a deck with no locks
   * hashes exactly as before and no gate in production reopens for a feature switched off there.
   */
  locks?: readonly string[];
  /**
   * The deck's strategy focus: picking or clearing one reopens the gate, since it changes
   * what a run aims at. Joins the hash ONLY when set, as `locks` does, so a deck with no focus hashes exactly as
   * before and no gate reopens on deploy.
   */
  focus?: string | null;
  /**
   * The reader's store (store preference): a card's price under the cap is read there, so a capped deck's answer
   * depends on it and switching store must reopen the gate. Joins the hash ONLY for a capped deck on a store other than
   * Mana Pool, the default, so every deck that is uncapped or on Mana Pool hashes exactly as before and no stored run
   * reads as changed on deploy.
   */
  store?: Store;
  /**
   * "Kept for this deck" (H35, PR 2): a limit change must reopen the gate, same as an edit to the
   * list does — a run against the old cap/sets/owned-only answers a question the player no
   * longer asked. Unconditional, like `intent` and `collection`: every deck gets this field the
   * day it ships, so every gate reopens once on deploy — the same one-time "changed" a
   * `PROMPT_VERSION` bump already causes deliberately, not a bug to guard against.
   */
  limits: { capCents: number | null; sets: readonly string[]; ownedOnly: boolean; otherDecks?: boolean };
};

const byteOrder = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

export function tuningFingerprint(input: FingerprintInput): string {
  // Byte order, as listFingerprint sorts, so the two hash the same on every runtime.
  const games = [...input.games]
    .sort((a, b) => byteOrder(a.id, b.id))
    .map((g) => [
      g.id, g.result, g.podSize,
      [...g.worked].sort(byteOrder).join(","), [...g.hurt].sort(byteOrder).join(","),
      g.note ?? "",
    ]);
  return createHash("sha256")
    .update(JSON.stringify({
      list: input.list,
      games,
      intent: input.intent ?? "",
      collection: input.collection ?? "",
      ...(input.locks && input.locks.length > 0 ? { locks: [...input.locks].sort(byteOrder) } : {}),
      // `focusCandidates`: a focus run's prompt carries the cards it could add toward the focus (plan 4c), so a deck
      // with a focus reads as changed once when that list ships; a deck with none hashes exactly as before.
      ...(input.focus ? { focus: focusForHash(input.focus), focusCandidates: 1 } : {}),
      limits: {
        capCents: input.limits.capCents,
        sets: [...input.limits.sets].sort(byteOrder),
        ownedOnly: input.limits.ownedOnly,
      },
      // The reader's store, only where it can change the answer (see `store` above).
      ...(input.limits.capCents !== null && input.store && input.store !== "manapool" ? { store: input.store } : {}),
      // The owned shortlist (a run's prompt shows an owned-only run the cards it owns, 2026-10-11)
      // changes what an owned-only deck's answer is, and `PROMPT_VERSION` would reopen EVERY deck's
      // gate for a prompt only these send. So it joins the hash for them alone: an owned-only deck
      // reads as changed once, and every other deck hashes exactly as before.
      ...(input.limits.ownedOnly ? { ownedShortlist: 1, collectionGeneration: input.collectionGeneration ?? null } : {}),
      // Copies held in the player's other decks widen an owned-only run's pool (Small items 4, item 2). Hashed only when
      // it can change the answer, so every deck without it hashes exactly as before.
      ...(input.limits.ownedOnly && input.limits.otherDecks ? { otherDecks: 1 } : {}),
    }))
    .digest("hex");
}
