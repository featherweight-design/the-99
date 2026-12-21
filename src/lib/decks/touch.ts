// `decks.last_edited_at` — the one place it is written.
//
// Home's resume block orders by the most recent of three events and the row's
// stamp names which one won, so what counts as an edit is a product rule, not a
// detail of whichever action happens to be writing. It is stated once here and
// applied by call, never by wrapper: a `withTouch` helper over every mutation
// would hide the list below, and the list IS the rule.
//
// WHAT TOUCHES — anything that changes what the deck is:
//   add · remove · fill · sweep · restore a sweep · top off · undo a fill pass ·
//   pull a card · rename · update from a list · resolve an unresolved row ·
//   discard a draft back to its version
//
// Each of those stamps only where it actually wrote. A top-off whose every card
// was already in the deck, a restore the player had already re-added by hand, an
// undo that found its rows claimed — all of them commit a transaction and change
// nothing, and the figure each one reports to its own caller is the test used
// here rather than a second one invented for the stamp.
//
// `renameDeck` is the one site that does not call this function: it is already
// an UPDATE of the deck row, so it sets the column inline and is atomic by
// construction. The rule still lives here.
//
// WHAT DOES NOT:
//   - Keeping a fill's card (`keepAutoCard`, `keepAllAutoCards`). It clears the
//     `auto` marker, which is a claim about who put the card there; the card was
//     in the deck before and is in the deck after, and the list is what the stamp
//     describes.
//   - A commit. `deck_versions.committed_at` is its own term in the sort, so a
//     commit that also stamped this column would print `edited` forever and the
//     `committed` verb would never be reached.
//   - A logged game. Same reason: `deck_games.played_at` is its own term. That
//     column is player-supplied rather than database-stamped — it records when
//     the game was PLAYED and may be days old — which is a further reason not to
//     fold it in here.
//   - Filing a deck on a shelf. A folder move is where the deck is kept, not
//     work on the deck.
//   - Opening one. Never recorded anywhere, deliberately — a sort keyed on
//     glances fills the block with what was looked at rather than what was done.
//   - Creating one. The column defaults to `now()` on insert, so a new deck
//     arrives already stamped and an explicit call here would be a second
//     writer for the same instant.

import { and, eq, gt, sql } from "drizzle-orm";
import type { db } from "../../db";
import { deckProfiles, decks, guidedBuilds } from "../../db/schema";
import { UPGRADE_REAP_MS } from "../precons/upgrade/constants";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/**
 * Stamp a deck as edited, now.
 *
 * Takes the caller's transaction handle rather than reaching for `db`, so the
 * stamp and the change it describes commit together or not at all — a deck that
 * reads as edited at an instant when nothing was written is the one failure this
 * column can produce.
 *
 * `clock_timestamp()`, NOT `now()`. `now()` is the transaction's start, which is
 * read before this statement waits for the deck row's lock — so an edit that
 * queued behind another edit would stamp a time from before the one it followed,
 * and Home would order the newer of the two second. `clock_timestamp()` is read
 * when the statement runs, after the wait.
 *
 * It is the DATABASE's clock either way, not the app server's, which is what
 * makes it comparable to `deck_versions.committed_at` — also Postgres-stamped.
 * `deck_games.played_at` is the exception and is not a clock at all: it is the
 * date the game was played, which the log lets the player set. See the note in
 * `touched.ts`.
 *
 * Ownership is the caller's. Every site that calls this has already resolved the
 * deck against the signed-in player through `requireDeck`; re-checking here
 * would be a second authorisation path that could disagree with the first.
 */
export async function touchDeck(tx: Tx, deckId: string, opts?: { whileBuilding?: "allow" }): Promise<void> {
  if (opts?.whileBuilding !== "allow") await refuseWhileBuilding(tx, deckId);
  await tx.update(decks).set({ lastEditedAt: sql`clock_timestamp()` })
    .where(eq(decks.id, deckId));
  // AND THE ANALYSIS GOES STALE, in the same transaction. Every list edit comes through here, so
  // this is the one place `dirty` can be set without a list of sites to keep in step. The
  // `not dirty` guard skips the write on a row already marked, and a deck never analyzed has no
  // row to mark. A rename writes `last_edited_at` inline and never reaches this, which is right:
  // a rename changes no card the analysis read.
  await tx.update(deckProfiles).set({ dirty: true })
    .where(and(eq(deckProfiles.deckId, deckId), eq(deckProfiles.dirty, false)));
}

/**
 * A deck edit made while a drafted guided build (`guided_builds.kind = 'draft'`) is still pending on that deck. The player waits on
 * the build's page until it lands (Hugh, 2026-12-21), so no screen offers an edit then: this is the server's floor under that page,
 * for a second tab or a stale one. No caller maps it to a refusal value, so it reaches the client as a failed server action.
 */
export class DeckBuildingError extends Error {
  constructor() {
    super("This deck is still being built.");
    this.name = "DeckBuildingError";
  }
}

/**
 * Throws `DeckBuildingError` when a drafted guided build is pending on the deck, which rolls back the caller's transaction and with
 * it the edit. List edits stamp through `touchDeck`, which calls this; a list write that does not stamp (a precon upgrade's Apply
 * and Undo) calls it directly.
 *
 * Only a LIVE run refuses: a pending row older than the reap window (`UPGRADE_REAP_MS`) is a run whose process died, which
 * `reapGuided` refunds the next time anything reads the deck's runs. Its age is read on the app's clock, as `startGuided` stamped
 * the row (`created_at` has no time zone) and as `reapGuided` reads it.
 *
 * Not refused: the build's own landing (`finishGuided` marks the row done before it applies the draft, in the same transaction); a
 * swaps run (v1), whose swaps land around the player's edits; and a pull from another deck, which passes `whileBuilding: "allow"`
 * because it is asked from that other deck, and the draft's landing holds back a card the player's side removed (`guided/draft.ts`).
 *
 * A plain read, not under `startGuided`'s lock: an edit whose check ran just before a start committed still lands, and the draft
 * rule (edits during the wait stand) covers it.
 */
export async function refuseWhileBuilding(tx: Tx, deckId: string, now = Date.now()): Promise<void> {
  const [row] = await tx.select({ id: guidedBuilds.id }).from(guidedBuilds)
    .where(and(
      eq(guidedBuilds.deckId, deckId), eq(guidedBuilds.status, "pending"), eq(guidedBuilds.kind, "draft"),
      gt(guidedBuilds.createdAt, new Date(now - UPGRADE_REAP_MS)),
    ))
    .limit(1);
  if (row) throw new DeckBuildingError();
}
