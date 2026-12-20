"use server";

import { after } from "next/server";

import { requireUserId } from "../../lib/auth";
import { requestFlags } from "../../lib/flags/request";
import { loadGuidedOffer, type GuidedOffer } from "../../lib/guided/offer";
import { beginGuided, type GuidedBegin, type GuidedPicks } from "../../lib/guided/run";
import { heldBuysOf, heldBuysOfDeck } from "../../lib/guided/held-buys";
import { readGuidedReady } from "../../lib/guided/ready";
import { readGuidedState, reapGuided, type GuidedState } from "../../lib/guided/store";
import { revalidateClaims } from "../../lib/decks/revalidate-claims";
import { loadShoppingRollup } from "../../lib/decks/shopping-rollup";
import { readerStoreForPage } from "../../lib/stores/preference";
import { preconUpgradeEnabled } from "../../lib/precons/upgrade/flag";
import { isUuid } from "../../lib/uuid";

/**
 * The guided build on an existing deck (a retry after a refused start, or a deck made before the switch came on): start a run
 * and read a deck's run state. PUBLIC ENDPOINTS, so every gate is re-applied here: the session, the reader's switch
 * (`PRECON_UPGRADE_ENABLED`, which guided rides) and the shape of the id. The deck is the reader's own in each read and write.
 * Starting reserves the credits and writes the pending row before returning; the model runs in `after()`, so the page that
 * hosts the press carries the run's `maxDuration`.
 */
export type StartGuidedResult = { ok: true } | { ok: false; reason: Exclude<GuidedBegin, { ok: true }>["reason"] | "closed" };

export async function startGuidedAction(deckId: string, picks: GuidedPicks): Promise<StartGuidedResult> {
  const userId = await requireUserId();
  const env = await requestFlags(userId);
  if (!preconUpgradeEnabled(env) || !isUuid(deckId)) return { ok: false, reason: "closed" };
  const begun = await beginGuided(userId, deckId, picks, env);
  if (!begun.ok) return begun;
  after(begun.run);
  revalidateClaims(deckId, userId);
  return { ok: true };
}

/** The deck's newest run, after a reap so a dead run does not read as running. Null when there is none or the switch is off. */
export async function readGuidedStateAction(deckId: string): Promise<GuidedState | null> {
  const userId = await requireUserId();
  const env = await requestFlags(userId);
  if (!preconUpgradeEnabled(env) || !isUuid(deckId)) return null;
  await reapGuided(userId, deckId);
  const run = await readGuidedState(userId, deckId);
  // Held copies L3: only a finished run is drawn as the Ready screen, so only it pays for the claim read.
  // Guided polish B5/B6: the Ready screen's built bar and game plan, likewise only for a finished run (the state is polled while one runs).
  if (run && (run.state === "done" || run.state === "short")) {
    // Guided build v2: a draft run's buys are the whole deck's, read live as Shopping reads them (D1), and its held copies likewise.
    if (run.kind === "draft") {
      const [heldBuys, ready, toBuy] = await Promise.all([
        heldBuysOfDeck(userId, deckId), readGuidedReady(userId, deckId, run.id), readDeckToBuy(userId, deckId, env),
      ]);
      return { ...run, heldBuys, built: ready.built, plan: ready.plan, toBuy };
    }
    const [heldBuys, ready] = await Promise.all([heldBuysOf(userId, deckId, run.pairs), readGuidedReady(userId, deckId, run.id)]);
    return { ...run, heldBuys, built: ready.built, plan: ready.plan };
  }
  return run;
}

/** The deck's whole bill at the reader's store, the roll-up Shopping and the deck tile draw. Null when the read failed. */
async function readDeckToBuy(userId: string, deckId: string, env: NodeJS.ProcessEnv): Promise<GuidedState["toBuy"]> {
  try {
    const rollup = await loadShoppingRollup(userId, [deckId], await readerStoreForPage(userId, env));
    // A deck with nothing to buy is absent from the roll-up, not zero.
    return rollup.byDeck.get(deckId) ?? { copies: 0, cents: 0, pricedCopies: 0 };
  } catch {
    return null;
  }
}

/**
 * What the Guided sheet needs before the deck exists: the commander's strategies (from the cards the reader can use) and their credit
 * standing. Null when the switch is off or an id is not a uuid. Read only, no charge. PUBLIC ENDPOINT: session, switch and shape are
 * re-applied; every read is the caller's own.
 */
export async function guidedOfferAction(commanderOracleId: string, partnerOracleId: string | null): Promise<GuidedOffer | null> {
  const userId = await requireUserId();
  const env = await requestFlags(userId);
  if (!preconUpgradeEnabled(env) || !isUuid(commanderOracleId) || (partnerOracleId !== null && !isUuid(partnerOracleId))) return null;
  return loadGuidedOffer(userId, partnerOracleId === null ? [commanderOracleId] : [commanderOracleId, partnerOracleId], env);
}
