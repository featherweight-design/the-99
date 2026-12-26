"use server";

import { and, desc, eq, gt, inArray, lt, lte, sql } from "drizzle-orm";
import { bracketOf } from "../../lib/bracket/rules";
import { slotDeck } from "../../lib/bracket/slot";
import { cachedDeckProfile } from "../../lib/profile/load";
import { listFingerprint } from "../../lib/profile/fingerprint";
import { pinAnalysisToVersion, requestProfileDeps, type CommitPin } from "../../lib/profile/stored";
import { pinSynopsisToVersion } from "../../lib/synopsis/pin";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { db } from "../../db";
import {
  cards, collectionItems, deckCards, deckGameAxes, deckGames, decks,
  deckUnresolvedRows, deckVersions, fillPassCards, fillPasses, trackerGames, type GuidedCut,
} from "../../db/schema";
import { requireUserId } from "../../lib/auth";
import { requestFlags } from "../../lib/flags/request";
import { readerStoreForAction } from "../../lib/stores/action-store";
import {
  insertOpponentsIn, opponentCommandersValid, parseOpponents, resolveOpponentsIn, SeatRefused, withTableSeats, type OpponentInput,
} from "../../lib/decks/game-opponents";
import { resolveTableSeatsIn } from "../../lib/social/rule-zero-log";
import { placedCardsOf } from "../../lib/decks/costs-of";
import { isUuid } from "../../lib/uuid";
import { availabilityCopy } from "../../lib/copy/availability";
import { loadAvailability } from "../../lib/decks/availability-query";
import { pullSources } from "../../lib/decks/availability";
import {
  type CommitSnapshot, commitVersion, loadVersionDiff, newestVersion, restoreDraftFromVersion, versionCards,
  versionLiveAt, type VersionDiffPayload,
} from "../../lib/decks/versions";
import {
  bucketAdds, draftDiff, type BucketedAdd, type DraftChange,
} from "../../lib/decks/draft-diff";
import { loadDraftState } from "../../lib/decks/draft-state";
import { deckSurfaces } from "../../lib/decks/revalidate";
import { revalidateClaims } from "../../lib/decks/revalidate-claims";
import { requireDeck } from "../../lib/decks/read";
import { isBasicLand } from "../../lib/decks/grouping";
import { validateDeckName } from "../../lib/decks/deck-name";
import { deckBodySize } from "../../lib/decks/deck-size";
import { touchDeck } from "../../lib/decks/touch";
import { removeOneCopyOutcome } from "../../lib/decks/remove-card";
import { setBasicQuantityFor, type BasicQuantityOutcome } from "../../lib/decks/set-basic-quantity";
import { isCommanderCandidate } from "../../lib/recs/score";
import { checkRewardsLater } from "../../lib/rewards/later";
import { pairLegal, secondLegal } from "../../lib/decks/pair-legal";
import {
  validateCardForDeck,
} from "../../lib/decks/add-validation";
import { type DeckMutationResult } from "../../lib/decks/mutation-result";
import {
  capToBody, isResidual, type FillShortfall,
} from "../../lib/decks/fill";
import { buildFillPlan } from "../../lib/decks/fill-plan";
import { gatherFillInputs, planFromPool, readBulkPlans, sleeveableIds, topOffAllowList } from "../../lib/decks/bulk-fill-plans";
import { answerColumnsFor, retryAnswersOf, validateCreateAnswers, type AnswerColumns, type CreateAnswers } from "../../lib/intake/answers";
import { sanitizeSelection } from "../../lib/decks/selection-param";
import { isCreateBuildKind, type CreateBuildKind } from "../../lib/decks/build-kind";
import { beginGuided, type GuidedPicks } from "../../lib/guided/run";
import { strategyCardsToPlace } from "../../lib/commander-strategies/build";
import { landingAfterCreate } from "../../lib/guided/sheet";
import { preconUpgradeEnabled } from "../../lib/precons/upgrade/flag";
import { guidedV2Enabled } from "../../lib/guided/v2/flag";
import { cutsToRestore } from "../../lib/guided/cuts";
import { recordFillPass, summariseFillPasses, type FillPassKind, type FillPassRow } from "../../lib/decks/fill-passes";
import { synergyCopy } from "../../lib/copy/synergy-discovery";
import { GAME_AXIS_KEYS, isGameAxisKey, type GameAxisKey } from "../../lib/decks/game-axes";
import { gameLogCopy } from "../../lib/copy/game-log";
import { ruleZeroCopy } from "../../lib/copy/rule-zero";
import { deckTuningCopy } from "../../lib/copy/deck-tuning";
import { resolveBoxText } from "../../lib/cards/tagged-text";
import { NOTES_TAGS_MAX } from "../../lib/tuning/limits";
import { pruneOrphanProxies } from "../../lib/decks/prune-proxies";
import { lockDecksInOrder, pullClaimants, pullInTx } from "../../lib/decks/pull";
import { pullManyFromDeck, undoPullMany, type PulledCard } from "../../lib/decks/pull-many";
import { notLiveLocked, pruneOrphanLocks, reviveDormantTags } from "../../lib/decks/locks";
import { pruneOrphanAssignments } from "../../lib/decks/prune-assignments";
import { lockPendingClaims } from "../../lib/decks/pending-picks";
import {
  proxiedMembership, proxiedOracleIds,
} from "../../lib/decks/proxies";
import { proxyCopy } from "../../lib/copy/proxies";
import { lockedCardsCopy } from "../../lib/copy/locked-cards";
import { deckRefusalCopy } from "../../lib/copy/deck-versioning";
import { addCardToDeckFor, deckValidationContext, revalidateAdd } from "../../lib/decks/add-card";
import { readDeckOriginAndStart } from "../../lib/precons/start-version";
import { flushLogsAfterResponse, logEvent } from "../../lib/sentry/log-event";
import { reportSurvived } from "../../lib/sentry/survived";

export type TopOffResult =
  | { ok: true; passId: string | null; added: number; total: number; boughtDelta: number }
  | { ok: false; message: string };



/** `selectedOracleIds` are the synergy picks the player carried across the
    navigation in `?select=`. They are untrusted twice over — a server action
    answers any crafted request, and the ids rode in on a URL — so each is
    re-checked here against the same legality pass `addCardToDeck` runs.

    Unlike `restoreAutoCards`, an id that fails is **skipped, not thrown**: that
    action's input is a receipt the server itself just issued, whereas this one
    is a URL, and refusing the whole create would cost the player the commander
    choice as well as the picks. */
export async function createDeck(
  commanderOracleId: string,
  name: string,
  selectedOracleIds: string[] = [],
  partnerOracleId: string | null = null,
  /** What Help me choose was asked (F1), when the deck is started from it. */
  answers: CreateAnswers | null = null,
  /** How the deck is built: the free fill (today's), or just the commander and the picks, with the 99 left empty. */
  build: CreateBuildKind = "free",
  /** The player's guided-build picks: required for, and only read by, `build === "guided"`. Untrusted: `beginGuided` checks each. */
  guided: GuidedPicks | null = null,
): Promise<void> {
  const started = Date.now();
  // A wire argument whatever its type says: anything but the two kinds is a crafted request.
  if (!isCreateBuildKind(build)) throw new Error("unknown build kind");
  const userId = await requireUserId();
  const env = await requestFlags(userId);
  const store = await readerStoreForAction(userId);
  // A guided build rides Upgrade this precon's switch (no switch of its own) and needs its picks: refused before anything is written.
  if (build === "guided" && (!preconUpgradeEnabled(env) || guided === null)) throw new Error("guided build is not available");
  // A bracket buy (`bracketBuys`, *Hit bracket N*) was Help me choose's hand-off choice until 2026-12-22; a tab opened earlier may still send one.
  // Just the commander runs no fill, so the answers have nothing to steer: they are not validated, stored or read.
  const asked = answers === null || build === "empty" ? null : validateCreateAnswers(answers);
  // Shape first: a crafted request can put any string here, and a malformed uuid
  // reaching `inArray` is rejected by Postgres rather than by this action — the
  // player would see a 500 where the refusal below reads as one.
  if (!isUuid(commanderOracleId)) throw new Error("commander not found");
  if (partnerOracleId !== null && !isUuid(partnerOracleId)) {
    throw new Error("partner not found");
  }
  // A deck's two commanders are two different cards — the schema says so with a
  // check constraint, and reaching it would surface as an opaque write failure.
  if (partnerOracleId === commanderOracleId) {
    throw new Error("a deck's two commanders must be different cards");
  }
  // One query over both ids: reading the partner separately would say nothing
  // this does not.
  const commanderIds =
    partnerOracleId !== null ? [commanderOracleId, partnerOracleId] : [commanderOracleId];
  const commanderRows = await db.select().from(cards).where(inArray(cards.oracleId, commanderIds));
  const commander = commanderRows.find((c) => c.oracleId === commanderOracleId);
  if (!commander) throw new Error("commander not found");
  // Server actions are reachable via crafted requests — re-validate that the
  // card can actually lead a deck, not just that it exists.
  if (!commander.commanderLegal || !isCommanderCandidate(commander)) {
    throw new Error("card is not a legal commander");
  }

  // Presence, not truthiness: this is a server action, so an empty string is a
  // partner id the request supplied and has to be validated rather than skipped.
  const partner =
    partnerOracleId !== null
      ? commanderRows.find((c) => c.oracleId === partnerOracleId)
      : undefined;
  if (partnerOracleId !== null) {
    // Named for the partner rather than reusing the primary's wording: the two
    // ids fail for different reasons and a shared message hides which one did.
    if (!partner) throw new Error("partner not found");
    if (!partner.commanderLegal || !secondLegal(commander, partner)) {
      throw new Error("partner is not a legal commander");
    }
    // Always a pair the player picked, and the picker only ever offered a legal
    // one — so a mismatch here is a crafted request and is refused outright.
    if (!pairLegal(commander, partner)) throw new Error("commanders cannot be paired");
  }

  const deckName = validateDeckName(name);
  let deckId: string;
  // For the `deck.built` log: the deck row's `filled` as written, and the summed quantity of the card rows the fill handed
  // to the insert (the selection and the plan, capped to the body).
  let filledRow = false;
  let cardsPlanned = 0;
  // Filled in once the build-around card is resolved; the empty-deck fallback writes them too.
  let answerColumns: AnswerColumns = asked === null ? {} : answerColumnsFor(asked, null);
  try {
    // A malformed id would otherwise reach Postgres as a failed uuid cast, and
    // the whole create would fall back to an empty deck. Sanitizing here rather
    // than trusting the URL layer: this action is directly callable, so the
    // shape filter, the dedupe, and the 99 bound all have to hold on its own
    // argument. Dedupe also keeps one repeated id from conflicting with itself
    // inside the insert's own VALUES list.
    // The build-around card is always placed (§3.0), so it joins the selection and passes the
    // same legality check as any other pick.
    const strategyCards = build === "guided" && guided?.strategies ? await strategyCardsToPlace(userId, commanderIds, guided.strategies, guided.poolMode === "owned", env) : [];
    const requested = sanitizeSelection([
      ...(asked?.cardOracleId ? [asked.cardOracleId] : []), ...selectedOracleIds, ...strategyCards,
    ]);
    const candidates = requested.length > 0
      ? await db
          .select({
            oracleId: cards.oracleId,
            name: cards.name,
            commanderLegal: cards.commanderLegal,
            colorIdentity: cards.colorIdentity,
            typeLine: cards.typeLine,
            // What the plan counts a selected card by (`selected`). A selected card is inserted
            // into the deck BESIDE the fill's rows, so its roles, its land drop and its pips are
            // the finished deck's, and this read is the only place they are available.
            manaCost: cards.manaCost,
            oracleText: cards.oracleText,
            keywords: cards.keywords,
            layout: cards.layout,
          })
          .from(cards)
          .where(inArray(cards.oracleId, requested))
          // A basic land is never a build-around card (the free match leaves basics out), and
          // `validateCardForDeck` admits one. This action is directly callable, so the rule holds
          // here too: a basic named as the answer is dropped, neither placed nor stored.
          .then((rows) => rows.filter((c) => !(c.oracleId === asked?.cardOracleId && isBasicLand(c.typeLine))))
          // Back in the order asked for, since the query keeps none: the build-around card leads
          // `requested`, so it is placed first and is never the row `capToBody` cuts.
          .then((rows) => rows.sort((a, b) => requested.indexOf(a.oracleId) - requested.indexOf(b.oracleId)))
      : [];
    // `built: 0` asks about legality alone, exactly as restoreAutoCards does —
    // the cap is enforced by the loop inside the transaction below.
    const selected = candidates
      .filter((card) => !validateCardForDeck(card, {
        commanderOracleId,
        commanderColorIdentity: commander.colorIdentity,
        partnerOracleId,
        partnerColorIdentity: partner?.colorIdentity ?? null,
        built: 0,
      }))
      .map((card) => card.oracleId);
    const selectedSet = new Set(selected);
    // A build-around card the deck cannot hold is not an answer the deck can keep.
    const card = asked?.cardOracleId && selectedSet.has(asked.cardOracleId)
      ? candidates.find((c) => c.oracleId === asked.cardOracleId)!
      : null;
    answerColumns = asked === null ? {} : answerColumnsFor(asked, card);

    const bodySize = deckBodySize(partnerOracleId !== null);
    // Just the commander (`empty`): the picks are placed, the fill never runs, and the deck is filled as far as it was asked.
    const plan = build === "empty" ? null : await buildFillPlan(
      userId,
      [
        {
          oracleId: commanderOracleId, name: commander.name,
          colorIdentity: commander.colorIdentity, manaCost: commander.manaCost,
        },
        ...(partner
          ? [{
            oracleId: partner.oracleId, name: partner.name,
            colorIdentity: partner.colorIdentity, manaCost: partner.manaCost,
          }]
          : []),
      ],
      selectedSet,
      {
        // Passed on every path rather than only the asked one: the selection is inserted beside
        // the fill's rows below, so it is the finished deck's whether or not Help me choose was
        // involved. `selectedSet` rather than `candidates`: a requested card that failed
        // validation is never placed, so it is not the deck's.
        selected: candidates
          .filter((c) => selectedSet.has(c.oracleId))
          .map((c) => ({
            oracleId: c.oracleId,
            typeLine: c.typeLine, oracleText: c.oracleText, keywords: c.keywords,
            layout: c.layout, manaCost: c.manaCost,
          })),
        // Before the asked spread, so a Help me choose own-only answer still wins. Every fill places only spare copies as owned (a copy
        // another deck holds is a buy, `docs/agents/held-copies.md`); a guided build's Only cards I own fails closed to the sleeveable pool.
        ...(build === "guided" && guided?.poolMode === "owned" ? { pool: "sleeveable" as const, failClosed: true } : {}),
        ...(asked === null ? {} : {
          answers: {
            budgetCents: answerColumns.answerBudgetCents ?? null, bracket: asked.bracket,
            cardOracleId: card?.oracleId ?? null, bracketBuys: asked.bracketBuys,
            // The sets asked (picked, or named in the words): owned cards printed in them lead
            // the fill. Soft; stored as `answer_sets`, so a retry (`retryAnswersOf`) leads with them too.
            ...(asked.sets.length > 0 ? { sets: asked.sets } : {}),
            // The themes asked: the fill builds from the commander's theme pages for them (engine
            // plan A4b). Stored as `answer_themes`, so a retry builds the same way.
            ...(asked.themes.length > 0 ? { themes: asked.themes, themeJoin: asked.themeJoin } : {}),
          },
          // Only cards I own (three answers §3): the 99 from what the collection can supply.
          // Nothing is bought for it, so the budget has only the placed card to charge.
          ...(asked.pool === "own" ? { pool: "sleeveable" as const, failClosed: true } : {}),
        }),
        env,
        store,
      },
    );
    // What the filled deck stores of *Hit bracket N*: true only when the plan placed the set to
    // buy (its own reach still short with one), and the budget it raised to pay for it (G1), so a
    // retry or a reader of the deck sees what was built.
    const filledColumns: AnswerColumns = asked === null ? answerColumns : {
      ...answerColumns,
      answerBracketBuys: asked.bracketBuys && plan?.bracketBought === true,
      ...(asked.bracketBuys && plan?.raisedBudgetCents !== undefined ? { answerBudgetCents: plan.raisedBudgetCents } : {}),
      answerBudgetRaised: asked.bracketBuys && plan?.budgetRaised === true,
    };
    deckId = await db.transaction(async (tx) => {
      const [deck] = await tx.insert(decks)
        .values({
          userId, name: deckName, commanderOracleId, partnerOracleId, filled: true, ...filledColumns,
        })
        .returning({ id: decks.id });
      // The selection first, then as much of the fill as fits under the body
      // size — 99, or 98 for a pair. The cap sums quantity rather than counting
      // rows, because planFill stacks basics (a single row can be thirty
      // Forests).
      const rows = [
        ...selected.map((oracleId) => ({ deckId: deck.id, oracleId, quantity: 1, auto: true })),
        ...(plan?.rows ?? []).map((r) => ({ deckId: deck.id, oracleId: r.oracleId, quantity: r.quantity, auto: true })),
      ];
      const capped = capToBody(rows, bodySize);
      cardsPlanned = capped.reduce((n, r) => n + r.quantity, 0);
      if (capped.length > 0) {
        await tx.insert(deckCards).values(capped).onConflictDoNothing();

        // TWO PASSES, NOT ONE, now that the fill reaches the whole body.
        //
        // The seed used to be the whole of what a create wrote, because the fill stopped at
        // the floors and the mana base. Filling to 99 in one go would make that a single
        // 99-row pass with nothing to undo but all of it — collapsing a separation the app
        // already ships and already draws, and taking `Undo these 31` with it.
        //
        //   seed          the role floors and the mana base — the foundation
        //   top_off #1    the synergy residual — the suggestions
        //
        // `isResidual` (a role of `other` that is not a staple) marks the residual, so the split needs no new
        // persistence: the pass ledger already carries it. `Undo these 31` then means
        // "clear the suggestions, keep the foundation", through `provenance-line.tsx` and
        // `topOffCopy.ledger.undo(n)` exactly as they stand.
        const residualIds = new Set(
          (plan?.rows ?? []).filter(isResidual).map((r) => r.oracleId),
        );
        const foundation = capped.filter((r) => !residualIds.has(r.oracleId));
        const residual = capped.filter((r) => residualIds.has(r.oracleId));

        // openSlots is the whole body because the deck did not exist a statement ago.
        await recordFillPass(tx, {
          deckId: deck.id, kind: "seed", origin: "create", openSlots: bodySize,
          rows: foundation.map((r) => ({ oracleId: r.oracleId, quantity: r.quantity })),
        });
        // Its own openSlots: what was left once the foundation was down, which is what the
        // ledger line means by the slots this pass was offered.
        await recordFillPass(tx, {
          deckId: deck.id, kind: "top_off", origin: "create",
          openSlots: bodySize - foundation.reduce((n, r) => n + r.quantity, 0),
          rows: residual.map((r) => ({ oracleId: r.oracleId, quantity: r.quantity })),
        });
      }
      return deck.id;
    });
    filledRow = true;
  } catch (err) {
    reportSurvived("deck.fill-plan", err);
    // State 15: the deck is here, the cards aren't. The player keeps the deck
    // and the banner offers the fill again — losing the deck too would cost
    // them the one thing they actually asked for.
    console.error("buildFillPlan failed — falling back to empty deck", err);
    filledRow = false;
    cardsPlanned = 0;
    // The answers ride on the empty deck too (F1), so the retry fills to them.
    const [deck] = await db.insert(decks)
      .values({ userId, name: deckName, commanderOracleId, partnerOracleId, filled: build === "empty", ...answerColumns })
      .returning({ id: decks.id });
    deckId = deck.id;
  }
  // The redirect renders the new deck's own page, but /decks and the home
  // dashboard both list decks, and a back navigation to either is served from
  // the router cache — without this the deck you just made is missing there.
  // The full claim set, not just those three: a new deck claims the cards its
  // fill pass seeded, and it is a deck the discovery lane measures distance
  // from, so both cached list payloads describe a world without it.
  revalidateClaims(deckId, userId);
  // The guided run starts on the deck as the free fill placed it: the credits and the pending row are written before the response,
  // and the model runs in `after()`. A refusal (allowance, paused, a v1 run's empty pool) leaves the free build, which is what
  // Failed promises. A v2 run loads its pool inside the run, so an empty one is a failed run (`no_pool`), not a refusal here.
  let guidedStart: string = "none";
  if (build === "guided" && guided !== null) {
    try {
      const begun = await beginGuided(userId, deckId, guided, env);
      guidedStart = begun.ok ? "started" : begun.reason;
      if (begun.ok) after(begun.run);
    } catch (err) {
      reportSurvived("guided.start", err);
      guidedStart = "error";
      console.error("guided build did not start", err);
    }
  }
  // How it was built (straight from a commander, or Help me choose with any cards or only owned ones), the deck row's
  // `filled`, and the summed quantity of card rows the fill planned (0 when the fill fell back): never the deck's name or a card.
  logEvent("deck.built", {
    mode: build === "empty" ? "empty" : build === "guided" ? "guided" : asked === null ? "direct" : asked.pool === "own" ? "choose_own" : "choose_any",
    filled: filledRow,
    guided_start: guidedStart,
    cards_planned: cardsPlanned,
    ms: Date.now() - started,
  });
  flushLogsAfterResponse();
  // Outside the try: redirect() signals by throwing, and a catch here would
  // read that throw as a failed fill.
  // A guided run that did not start lands with the refusal the deck's page draws (`landingAfterCreate`): never silent.
  // A drafted (v2) run lands on its wait's shape (`?guided=building`), so the deck never shows before the build page.
  // The page's own condition for the gate (`page.tsx`): both switches, or the param would shape a wait the page never draws.
  redirect(landingAfterCreate(deckId, guidedStart, preconUpgradeEnabled(env) && guidedV2Enabled(env)));
}



export async function addCardToDeck(
  deckId: string,
  oracleId: string,
  opts: { relock?: boolean } = {},
): Promise<DeckMutationResult> {
  const userId = await requireUserId();
  // The literal `true` only: this is a public endpoint, and `{ relock: "false" }` must not revive.
  const relock = typeof opts === "object" && opts !== null && opts.relock === true;
  const outcome = await addCardToDeckFor(userId, deckId, oracleId, { relock });
  revalidateAdd(deckId, userId, outcome);
  return outcome.result;
}


/**
 * Mark or unmark one card in one deck as printed.
 *
 * Ruling 2: this takes effect at once. No commit, no pending state, nothing on
 * `/decks/[id]/changes` — a proxy is not a change to the list, it is a statement
 * about a slot the list already has.
 *
 * THE LOCK IS LOAD-BEARING and it is the deck row, taken before the membership
 * check, in the order every other deck write here uses. The pair being
 * serialised is this write against a concurrent removal: that removal deletes
 * the card and calls `pruneOrphanProxies`, so an unlocked mark could validate
 * membership, wait, and insert after the prune had run — leaving exactly the
 * orphan the prune exists to prevent, on a card the deck no longer holds.
 *
 * MEMBERSHIP IS VALIDATED, and deck ownership alone is not enough: without it
 * any oracle id at all can be posted and a row written for a card this deck has
 * never held. Both commander columns count as membership, or a proxied commander
 * could not be marked at all.
 */
export async function setCardProxied(
  deckId: string,
  oracleId: string,
  proxied: boolean,
): Promise<DeckMutationResult> {
  const userId = await requireUserId();
  // `proxied` is wire input whatever its TypeScript type says, and it decides
  // which branch runs: the string "false" is truthy, so an unvalidated call
  // MARKS a card the reader was trying to unmark. Same reason the ids are
  // checked rather than trusted.
  if (typeof proxied !== "boolean") return { ok: false, message: proxyCopy.error.refused };
  if (!isUuid(deckId) || !isUuid(oracleId)) return { ok: false, message: proxyCopy.error.refused };
  await requireDeck(deckId, userId);

  const ok = await db.transaction(async (tx) => {
    await tx.execute(sql`select 1 from ${decks} where ${decks.id} = ${deckId} for update`);
    const { rows: [member] } = await tx.execute<{ held: boolean }>(
      sql`select ${proxiedMembership(deckId, oracleId)} as held`,
    );
    if (!member?.held) return false;

    if (proxied) {
      // Idempotent: pressing twice is one mark, and the second press of a
      // control whose state the reader can already see is not an error.
      await tx.execute(sql`
        insert into deck_proxies (deck_id, oracle_id) values (${deckId}, ${oracleId})
        on conflict (deck_id, oracle_id) do nothing
      `);
    } else {
      await tx.execute(sql`
        delete from deck_proxies where deck_id = ${deckId} and oracle_id = ${oracleId}
      `);
    }
    // A PROXY ENDS A CLAIM, so it ends any reservation made about that claim. The claim model
    // anti-joins `deck_proxies`, so a proxied card is not claimed at all — and a reservation left
    // behind would match again the moment the card is unproxied, arriving silently already
    // holding somebody's contested copy. Same reconcile the commit runs, under this deck's row
    // lock, taken above.
    await pruneOrphanAssignments(tx, deckId);
    // NO `touchDeck`. The stamp means "this deck's list was edited", and a proxy
    // edits no list — Home's resume order would otherwise move a deck for a
    // decision that changed nothing about what is in it.
    return true;
  });

  if (!ok) return { ok: false, message: proxyCopy.error.notInDeck };
  // A proxy toggle moves figures on OTHER decks' pages — the copy it releases or
  // reclaims is theirs — and changes the proxy list. Both read claims live or
  // from lists that carry the reader's tag, so clearing it reaches them.
  revalidateClaims(deckId, userId);
  return { ok: true };
}

/**
 * Lock or unlock one card in one deck (Locked, sub-project 5.1): "never cut this". The tools that
 * cut cards read it as a filter; nothing here changes what the deck holds.
 *
 * `setCardProxied`'s wire, for the same reasons. `on` and both ids are wire input, checked rather
 * than trusted. The deck row is locked `for update` first, so this write and a concurrent
 * removal's `pruneOrphanLocks` serialise and a lock cannot land on a card that has just left.
 * MEMBERSHIP IS `deck_cards` ALONE: a commander is never cut, so it is never offered a lock.
 *
 * Locking UPSERTS with `removed_at = null`, so a stray dormant row can never swallow a lock.
 * Unlocking deletes the row, live or dormant.
 */
export async function setCardLocked(
  deckId: string,
  oracleId: string,
  on: boolean,
): Promise<DeckMutationResult> {
  const userId = await requireUserId();
  if (typeof on !== "boolean") return { ok: false, message: lockedCardsCopy.mode.refused };
  if (!isUuid(deckId) || !isUuid(oracleId)) return { ok: false, message: lockedCardsCopy.mode.refused };
  await requireDeck(deckId, userId);

  const ok = await db.transaction(async (tx) => {
    await tx.execute(sql`select 1 from ${decks} where ${decks.id} = ${deckId} for update`);
    const { rows: [member] } = await tx.execute<{ held: boolean }>(sql`
      select exists (
        select 1 from deck_cards dc where dc.deck_id = ${deckId} and dc.oracle_id = ${oracleId}
      ) as held
    `);
    if (!member?.held) return false;
    if (on) {
      await tx.execute(sql`
        insert into deck_locks (deck_id, oracle_id) values (${deckId}, ${oracleId})
        on conflict (deck_id, oracle_id) do update set removed_at = null
      `);
    } else {
      await tx.execute(sql`delete from deck_locks where deck_id = ${deckId} and oracle_id = ${oracleId}`);
    }
    // NO `touchDeck` and no dirty analysis (D5, F12): a lock edits no list.
    return true;
  });

  if (!ok) return { ok: false, message: lockedCardsCopy.mode.refused };
  // DEFERRED INTO `after()` (D7): the mode invites a run of toggles, and a revalidation during the
  // action re-renders the calling page into every reply. This deck's page; another deck's review page,
  // which must stop offering Pull it from this one (L2), reads the locks live.
  after(() => {
    for (const path of deckSurfaces(deckId)) revalidatePath(path);
  });
  return { ok: true };
}

/**
 * The deck page's remove. A locked card is refused, in words and not thrown (a thrown server action reaches the
 * client as an opaque digest); the refusal leaves the deck as it was and revalidates, so a page that drew the card
 * unlocked redraws it locked.
 */
export async function removeCardFromDeck(deckId: string, oracleId: string): Promise<DeckMutationResult> {
  const userId = await requireUserId();
  await requireDeck(deckId, userId);
  const outcome = await removeOneCopyOutcome(deckId, oracleId);
  revalidateClaims(deckId, userId);
  return outcome === "locked" ? { ok: false, message: lockedCardsCopy.remove.refused } : { ok: true };
}

/**
 * The basics stepper's one write: a basic land's count in the deck's draft, set to `n` (absolute,
 * so the client's settled burst of presses is one call), against the `expected` count the client last saw. Every refusal is returned, not thrown, and
 * is decided before any write, so the row may say the deck is unchanged; a throw may have committed.
 */
export async function setBasicQuantity(
  deckId: string,
  oracleId: string,
  n: number,
  expected?: number,
): Promise<BasicQuantityOutcome> {
  const userId = await requireUserId();
  const outcome = await setBasicQuantityFor(userId, deckId, oracleId, n, expected);
  // A row that moved or went is drawn stale on the page that sent this: re-render it as well.
  if ((outcome.ok && outcome.changed) || (!outcome.ok && (outcome.reason === "moved" || outcome.reason === "not-in-deck" || outcome.reason === "locked"))) {
    revalidateClaims(deckId, userId);
  }
  return outcome;
}

export async function deleteDeck(deckId: string): Promise<void> {
  const userId = await requireUserId();
  await requireDeck(deckId, userId);
  await db.delete(decks).where(eq(decks.id, deckId));
  // Deleting a deck releases every claim it held, so the availability markers
  // on /collection and /commanders are wrong until they are told.
  revalidateClaims(deckId, userId);
  redirect("/decks");
}

/** The retry behind the fill-failed banner. Re-runs Task 5's gathering against a
    deck that already exists. Refuses a deck that already holds cards — a retry
    must not double a deck the player has since added to by hand. */
export async function fillDeck(deckId: string): Promise<void> {
  const userId = await requireUserId();
  const env = await requestFlags(userId);
  const store = await readerStoreForAction(userId);
  const deck = await requireDeck(deckId, userId);
  const [commander] = await db.select().from(cards).where(eq(cards.oracleId, deck.commanderOracleId));
  if (!commander) return;
  const existing = await db.select({ oracleId: deckCards.oracleId })
    .from(deckCards).where(eq(deckCards.deckId, deckId)).limit(1);
  if (existing.length > 0) return;

  // The partner legalises pool and staples alongside the primary, so the retry
  // reads it too rather than filling a pair as if it were a single.
  const [partner] = deck.partnerOracleId
    ? await db.select().from(cards).where(eq(cards.oracleId, deck.partnerOracleId))
    : [];
  const hasPartner = deck.partnerOracleId !== null;
  // THE ANSWERS A HELP ME CHOOSE CREATE STORED (F1), so a fill that failed at creation is retried
  // to what was asked: the same budget and bracket gates, and the build-around card placed first,
  // exactly as the create would have placed it.
  // A deck started from Help me choose keeps its answers object even when every gated answer is
  // null (`answer_asked`), so the retry is Help me choose's fill and not the plain build.
  const answers = retryAnswersOf(deck);
  const buildAround = answers?.cardOracleId ?? null;
  const plan = await buildFillPlan(
    userId,
    partner ? [commander, partner] : [commander],
    new Set(buildAround ? [buildAround] : []),
    {
      // The build-around card is placed beside the plan below, so the plan counts it exactly as
      // the create this retries did.
      selected: await placedCardsOf(buildAround ? [buildAround] : []),
      ...(answers === null ? {} : { answers }),
      // The deck's own claims never count against it when the pool narrows to spare copies (every fill).
      excludeDeckId: deck.id,
      // The retry fills the way the create was asked to: from the player's own cards.
      ...(deck.answerOwnedOnly ? { pool: "sleeveable" as const, failClosed: true } : {}),
      env,
      store,
    },
  );
  // The card first, then the plan, which is already sized to the slots the card leaves; the cap
  // stays as the rule the body obeys. Before the plan was sized, an uncapped card made 100.
  const rows = capToBody([
    ...(buildAround ? [{ oracleId: buildAround, quantity: 1, role: "other" as const }] : []),
    ...plan.rows,
  ], deckBodySize(hasPartner));
  await db.transaction(async (tx) => {
    // Lock the deck row before re-reading, the same way addCardToDeck does.
    // Without it the read sees a snapshot: a hand-add that commits between the
    // read and the insert would slip past the check, and the fill would land on
    // top of a deck the player had already started.
    await tx.execute(sql`select 1 from ${decks} where ${decks.id} = ${deckId} for update`);
    // Re-read inside the transaction. buildFillPlan reaches out to EDHREC, so
    // the check above is seconds stale by now and the player may have added a
    // card by hand in the meantime — filling on top of it would double a deck
    // they had already started.
    const existingNow = await tx.select({ oracleId: deckCards.oracleId })
      .from(deckCards).where(eq(deckCards.deckId, deckId)).limit(1);
    if (existingNow.length > 0) return;
    if (rows.length > 0) {
      await tx.insert(deckCards).values(
        rows.map((r) => ({ deckId, oracleId: r.oracleId, quantity: r.quantity, auto: true })),
      );
      // THE SAME TWO PASSES THE CREATE RECORDS. This path runs the same `planFill` the create
      // does (to the body less a build-around card, as the create's is), so recording it as one seed would make the retry's residual non-undoable
      // separately — the same 99-row pass with nothing to undo but all of it that the create
      // was split to avoid, reachable by pressing the banner's retry instead.
      //
      // openSlots is the whole body because this path refuses a deck that already holds cards.
      const retryResidualIds = new Set(
        plan.rows.filter(isResidual).map((r) => r.oracleId),
      );
      // The build-around card is foundation, as the create files a selection: the player asked
      // for it, so it is never among the suggestions a top-off undo clears.
      const retryFoundation = rows.filter((r) => !retryResidualIds.has(r.oracleId));
      const retryResidual = rows.filter((r) => retryResidualIds.has(r.oracleId));
      await recordFillPass(tx, {
        deckId, kind: "seed", origin: "create", openSlots: deckBodySize(hasPartner),
        rows: retryFoundation.map((r) => ({ oracleId: r.oracleId, quantity: r.quantity })),
      });
      await recordFillPass(tx, {
        deckId, kind: "top_off", origin: "create",
        openSlots: deckBodySize(hasPartner)
          - retryFoundation.reduce((n, r) => n + r.quantity, 0),
        rows: retryResidual.map((r) => ({ oracleId: r.oracleId, quantity: r.quantity })),
      });
      // Only where the plan landed rows. A fill that found nothing to add still
      // sets `filled` below — that column answers "was this ever filled" — but
      // it left the list exactly as it was, and the stamp describes the list.
      await touchDeck(tx, deckId);
      // NO SEED HERE, unlike the create. This deck already exists, so the player may have
      // written a line and then cleared it, and a cleared line reads exactly like one never
      // written (`intent` null, `intent_seeded` false). Seeding over that would bring back the
      // app's words after the player's first edit, which the chip promises never happens.
    }
    await tx.update(decks).set({
      filled: true,
      // *Hit bracket N* re-placed on a deck whose create failed: the budget it raised (G1), and
      // false when this retry's reach no longer had a set to buy, as a create would have stored.
      ...(deck.answerBracketBuys ? { answerBracketBuys: plan.bracketBought === true } : {}),
      ...(deck.answerBracketBuys && plan.raisedBudgetCents !== undefined ? { answerBudgetCents: plan.raisedBudgetCents } : {}),
      ...(deck.answerBracketBuys ? { answerBudgetRaised: plan.budgetRaised === true } : {}),
    }).where(eq(decks.id, deckId));
  });
  revalidateClaims(deckId, userId);
}

/** Clears the fill's marker on one row. The card stays in the deck — the marker
    is a claim about who put it there, and keeping it is the player saying "mine". */
export async function keepAutoCard(deckId: string, oracleId: string): Promise<void> {
  const userId = await requireUserId();
  await requireDeck(deckId, userId);
  await db.update(deckCards).set({ auto: false })
    .where(and(eq(deckCards.deckId, deckId), eq(deckCards.oracleId, oracleId)));
  revalidatePath(`/decks/${deckId}`);
}

/** The same claim as `keepAutoCard`, made once for every row the fill placed.
    Returns how many cards it cleared, for the one spoken receipt.

    One statement, like the sweep: forty rows must not be forty round trips, and
    a partial pass would leave the toolbar counting one thing and the tags
    another. No lock, for the sweep's reason — under Read Committed an UPDATE
    that meets a row a concurrent DELETE holds waits for that transaction and
    then finds no row, so a sweep landing mid-keep simply takes those cards and
    this write reports what survived it.

    Only the deck path is revalidated, not `revalidateClaims`. The marker says who
    put a card here; an availability claim says who holds a copy. Those are
    different facts, this writes only the first, and no card moves — so the
    availability surfaces have nothing to re-read. `keepAutoCard` revalidates the
    same one path for the same reason. */
export async function keepAllAutoCards(deckId: string): Promise<number> {
  const userId = await requireUserId();
  await requireDeck(deckId, userId);
  const kept = await db.update(deckCards).set({ auto: false })
    .where(and(eq(deckCards.deckId, deckId), eq(deckCards.auto, true)))
    .returning({ quantity: deckCards.quantity });
  revalidatePath(`/decks/${deckId}`);
  // Cards, not rows — a stacked basic is one row and several cards, and the
  // count in the button's own label is summed the same way.
  return kept.reduce((n, r) => n + r.quantity, 0);
}

export async function renameDeck(deckId: string, name: string): Promise<void> {
  const userId = await requireUserId();
  await requireDeck(deckId, userId);
  const trimmed = validateDeckName(name);
  // The one site that stamps `last_edited_at` without `touchDeck`: it is already
  // an UPDATE of this row, so folding the column in is atomic by construction
  // and a transaction wrapped around two statements would buy nothing. The rule
  // for what counts as an edit still lives in `touch.ts`.
  await db.update(decks).set({ name: trimmed, lastEditedAt: sql`clock_timestamp()` })
    .where(eq(decks.id, deckId));
  // A rename moves no card, so no claim changes — and it still reaches every
  // surface a claim does, because those surfaces print the deck's NAME. A card's
  // availability marker says `none free — in <deck>` on /collection, /commanders
  // and /discover; the commander detail page names the deck under Why this
  // commander and again on each committed card. Left to `deckSurfaces` alone,
  // the reader's saved lists among them would go on showing the old name.
  revalidateClaims(deckId, userId);
}

/** One removed row, carried so Undo can restore a stacked basic at the exact
    quantity it was swept at rather than guessing 1. */
export type SweptRow = { oracleId: string; quantity: number };

/** Every swap the deck's guided passes applied, oldest pass first. */
async function guidedCutsOf(tx: Tx, deckId: string): Promise<GuidedCut[]> {
  const passes = await tx.select({ cuts: fillPasses.cuts, createdAt: fillPasses.createdAt }).from(fillPasses)
    .where(and(eq(fillPasses.deckId, deckId), eq(fillPasses.kind, "guided")));
  return passes.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime()).flatMap((p) => p.cuts ?? []);
}

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/**
 * Guided polish B3, the sweep's Undo: the sweep put back the player's cards the guided adds replaced (`cutsToRestore`, the
 * chain followed), so re-adding those adds takes the same cards out again, newest swap first, but only while the deck is
 * over its body. A cut card the player had added back by hand before the sweep was never put back by it, and the deck is
 * then not over, so it stays. A row the sweep put back in part (capped at the room) matches at or under the stored copies.
 */
async function recutGuided(tx: Tx, deckId: string, bodySize: number, landedIds: ReadonlySet<string>): Promise<void> {
  const cuts = await guidedCutsOf(tx, deckId);
  const candidates = cutsToRestore(cuts, landedIds, new Set(), Number.MAX_SAFE_INTEGER, false).reverse();
  if (candidates.length === 0) return;
  const rows = await tx.select({ oracleId: deckCards.oracleId, quantity: deckCards.quantity, auto: deckCards.auto })
    .from(deckCards).where(eq(deckCards.deckId, deckId));
  const byId = new Map(rows.map((r) => [r.oracleId, r]));
  let over = rows.reduce((n, r) => n + r.quantity, 0) - bodySize;
  const take: string[] = [];
  for (const c of candidates) {
    if (over <= 0) break;
    const row = byId.get(c.oracleId);
    if (!row || row.auto || row.quantity > c.quantity) continue;
    take.push(c.oracleId);
    over -= row.quantity;
  }
  if (take.length === 0) return;
  await tx.delete(deckCards).where(and(
    eq(deckCards.deckId, deckId),
    eq(deckCards.auto, false),
    inArray(deckCards.oracleId, take),
    notLiveLocked(),
  ));
  await pruneOrphanProxies(tx, deckId);
  await pruneOrphanLocks(tx, deckId);
}

/** The whole sweep in one statement — 58 rows must not be 58 round trips, and a
    partial sweep would leave a receipt that lies about what it removed. Returns
    the rows so Undo can put back exactly what went, and nothing the player kept.

    No lock, deliberately: under Read Committed a DELETE that meets a row an
    uncommitted UPDATE holds waits for that transaction, then re-evaluates its
    own WHERE against the updated row. A keep that lands mid-sweep therefore
    turns `auto` false before the delete re-reads it, and the sweep passes the
    card by. Serialising these two by hand would buy nothing Postgres is not
    already doing. */
export async function clearAutoCards(deckId: string): Promise<SweptRow[]> {
  const userId = await requireUserId();
  const deck = await requireDeck(deckId, userId);
  // The transaction is the stamp's, not the sweep's: the delete still takes no
  // lock of its own and still relies on Postgres re-evaluating its WHERE after
  // a concurrent keep, exactly as above. It buys one thing — the sweep and the
  // stamp that describes it commit together.
  const removed = await db.transaction(async (tx) => {
    // The deck row first, for the ordering reason above. It does NOT change what
    // the delete does: the statement still takes no lock of its own on the rows
    // it sweeps, and still relies on Postgres re-evaluating its WHERE after a
    // concurrent keep, so a card kept mid-sweep is still passed by.
    await tx.execute(sql`select 1 from ${decks} where ${decks.id} = ${deckId} for update`);
    // A LOCKED auto card stays (Locked, L3): the sweep never cuts it. Inside the delete, under the
    // deck row lock above.
    const rows = await tx.delete(deckCards)
      .where(and(
        eq(deckCards.deckId, deckId),
        eq(deckCards.auto, true),
        notLiveLocked(),
      ))
      .returning({ oracleId: deckCards.oracleId, quantity: deckCards.quantity });
    if (rows.length > 0) {
      // Guided polish B3: a guided run's adds are app cards, so the sweep takes them; the player's own cards they replaced
      // come back (a chain of runs followed to the player's card), within the deck's body.
      const cuts = await guidedCutsOf(tx, deckId);
      if (cuts.length > 0) {
        const left = await tx.select({ oracleId: deckCards.oracleId, quantity: deckCards.quantity }).from(deckCards).where(eq(deckCards.deckId, deckId));
        const room = deckBodySize(deck.partnerOracleId !== null) - left.reduce((n, r) => n + r.quantity, 0);
        const restore = cutsToRestore(cuts, new Set(rows.map((r) => r.oracleId)), new Set(left.map((r) => r.oracleId)), room, false);
        if (restore.length > 0) {
          // The cards come back with their tags, as the sweep's own Undo does: woken before the insert, whose trigger forgets dormant ones.
          await reviveDormantTags(tx, deckId, restore.map((r) => r.oracleId));
          await tx.insert(deckCards).values(restore.map((r) => ({ deckId, ...r }))).onConflictDoNothing();
        }
      }
      await pruneOrphanProxies(tx, deckId);
      await pruneOrphanLocks(tx, deckId);
      await touchDeck(tx, deckId);
    }
    return rows;
  });
  revalidateClaims(deckId, userId);
  return removed;
}

/** Re-inserts the swept rows with auto: true. Uses onConflictDoNothing so a
    double-undo is harmless. The quantity comes from the delete's returning
    clause rather than a fresh read, so a stacked basic comes back at the count
    it was swept at even if the shelf changed in between.

    The rows arrive from the client, and a server action answers any crafted
    request that reaches it — so they are re-checked here rather than trusted.
    A malformed oracle id would otherwise reach Postgres as a failed uuid cast,
    a forged quantity would write a deck past the 99 the add path enforces, and
    a substituted oracle id would put a card in the deck that the add path would
    have refused as illegal, off-identity, or the commander itself.

    Returns how many cards actually landed, which is not the receipt's total: a
    card the player re-added by hand is skipped by the conflict clause, and the
    announcement must not claim to have restored it. */
export async function restoreAutoCards(deckId: string, rows: SweptRow[]): Promise<number> {
  const userId = await requireUserId();
  const deck = await requireDeck(deckId, userId);
  if (rows.length === 0) {
    revalidatePath(`/decks/${deckId}`);
    return 0;
  }
  // A duplicated oracle id would make the insert's own values conflict, which
  // onConflictDoNothing does not cover — Postgres rejects the statement whole.
  const byId = new Map<string, number>();
  for (const r of rows) {
    if (!isUuid(r.oracleId)) throw new Error("invalid oracle id");
    if (!Number.isInteger(r.quantity) || r.quantity < 1 || r.quantity > 99) {
      throw new Error("invalid quantity");
    }
    byId.set(r.oracleId, r.quantity);
  }

  // Every id gets the same legality pass addCardToDeck runs. The cap lives with
  // the write below, so `built: 0` here asks about legality alone.
  const ids = [...byId.keys()];
  const [identity, candidates] = await Promise.all([
    deckValidationContext(deck),
    db.select({ oracleId: cards.oracleId, commanderLegal: cards.commanderLegal, colorIdentity: cards.colorIdentity })
      .from(cards).where(inArray(cards.oracleId, ids)),
  ]);
  const byOracleId = new Map(candidates.map((c) => [c.oracleId, c]));
  for (const oracleId of ids) {
    const card = byOracleId.get(oracleId);
    if (!card) throw new Error("card not found");
    const rejection = validateCardForDeck(card, { ...identity, built: 0 });
    if (rejection) throw new Error(rejection);
  }

  // Locking the deck row keeps the read and the write atomic, the same way
  // addCardToDeck does — the returned count is what the Undo toast reports, and
  // a hand-add racing it would otherwise make that number a guess.
  const restored = await db.transaction(async (tx) => {
    await tx.execute(sql`select 1 from ${decks} where ${decks.id} = ${deckId} for update`);
    // Only the ids being restored. The read exists to say which of them the
    // insert's conflict clause will skip, and with the cap gone the rest of the
    // deck is an unbounded scan answering nothing.
    const present = await tx.select({ oracleId: deckCards.oracleId })
      .from(deckCards)
      .where(and(eq(deckCards.deckId, deckId), inArray(deckCards.oracleId, ids)));
    // A card the player re-added by hand before clicking Undo is skipped by the
    // conflict clause, so it is not part of what this restore put back.
    const here = new Set(present.map((r) => r.oracleId));
    const count = [...byId]
      .filter(([oracleId]) => !here.has(oracleId))
      .reduce((n, [, quantity]) => n + quantity, 0);
    // The swept cards come back with their tags (per-deck card tags): woken before the insert, whose trigger forgets
    // dormant ones.
    await reviveDormantTags(tx, deckId, [...byId.keys()]);
    const restoredRows = await tx.insert(deckCards)
      .values([...byId].map(([oracleId, quantity]) => ({ deckId, oracleId, quantity, auto: true })))
      .onConflictDoNothing()
      .returning({ oracleId: deckCards.oracleId });
    // The INSERT's own result, not `count`. `count` is what the read above
    // predicted, and the two can still disagree: the writers that take the deck
    // row's lock — the add, the removal, the sweep, the top-off, the list
    // update, the restore — are serialised against each other by it, but
    // `keepAutoCard` and `keepAllAutoCards` reach `deck_cards` without it, and
    // the conflict clause is what decides each row either way. The toast keeps
    // reporting `count`, which is the figure it has always reported; the stamp
    // follows what was actually written.
    if (restoredRows.length > 0) {
      await recutGuided(tx, deckId, deckBodySize(deck.partnerOracleId !== null), new Set(restoredRows.map((r) => r.oracleId)));
      await touchDeck(tx, deckId);
    }
    return count;
  });
  // AFTER the commit, never inside it. An invalidation from inside the callback
  // drops the caches while the write is still uncommitted, and a render arriving
  // in that window refills them from the rows as they were — leaving exactly the
  // staleness the invalidation was for, until some later write.
  revalidateClaims(deckId, userId);
  return restored;
}

/** Places exactly the cards the player ticked, as one act.
 *
 *  Nothing here is planned server-side: the list is the plan, and this writes
 *  the selection it produced. That is why an illegal card refuses the whole
 *  commit rather than being skipped — the player chose these cards
 *  specifically, and placing all but one of them would make the receipt lie
 *  about what they asked for.
 *
 *  The refusal is a race guard and not the surface for a ticked row going
 *  illegal: the list recounts that client-side before any request leaves, so a
 *  refusal here means the two views disagree, and it renders as the one
 *  refusal string this surface has. */
async function runTopOff(deckId: string, oracleIds: string[]) {
  const userId = await requireUserId();
  const deck = await requireDeck(deckId, userId);

  // A duplicate would make the insert's own values conflict, which
  // onConflictDoNothing does not cover — Postgres rejects the statement whole.
  const ids = [...new Set(oracleIds)];
  if (ids.length !== oracleIds.length) throw new Error("duplicate oracle id");
  for (const oracleId of ids) {
    if (!isUuid(oracleId)) throw new Error("invalid oracle id");
  }
  if (ids.length === 0) throw new Error("nothing selected");

  const identity = await deckValidationContext(deck);
  const bodySize = deckBodySize(deck.partnerOracleId !== null);

  const landedIds = await db.transaction(async (tx) => {
    await tx.execute(sql`select 1 from ${decks} where ${decks.id} = ${deckId} for update`);
    // Re-read inside the lock. The open-slot count the player ticked against is
    // a number another tab may already have spent.
    const present = await tx.select({ oracleId: deckCards.oracleId, quantity: deckCards.quantity })
      .from(deckCards).where(eq(deckCards.deckId, deckId));
    const built = present.reduce((n, r) => n + r.quantity, 0);
    // A card the player added by hand between opening the list and committing
    // loses its insert to the conflict clause, so it is not part of this pass —
    // and it costs no slot either, which is why the cap is measured against the
    // rows that will actually land rather than against the raw selection.
    const here = new Set(present.map((r) => r.oracleId));
    const landed = ids.filter((oracleId) => !here.has(oracleId));
    // A refusal, not a truncation: a caller past the cap is working from a stale
    // view of the deck and should be told rather than silently given less.
    if (landed.length > bodySize - built) throw new Error("more cards than open slots");

    const byOracleId = new Map(
      (await tx.select({
        oracleId: cards.oracleId,
        commanderLegal: cards.commanderLegal,
        colorIdentity: cards.colorIdentity,
      }).from(cards).where(inArray(cards.oracleId, ids)))
        .map((c) => [c.oracleId, c]),
    );
    for (const oracleId of ids) {
      const card = byOracleId.get(oracleId);
      if (!card) throw new Error("card not found");
      // `built: 0` asks about legality alone — the cap is enforced above,
      // against the deck as the lock found it.
      const rejection = validateCardForDeck(card, { ...identity, built: 0 });
      if (rejection) throw new Error(rejection);
    }

    const insertedRows = await tx.insert(deckCards)
      .values(ids.map((oracleId) => ({ deckId, oracleId, quantity: 1, auto: true })))
      .onConflictDoNothing()
      .returning({ oracleId: deckCards.oracleId });
    // Only the rows that landed. A pass claiming a card it did not place would
    // offer to undo one the player put there themselves.
    const passId = await recordFillPass(tx, {
      deckId, kind: "top_off", origin: "player", openSlots: bodySize - built,
      rows: landed.map((oracleId) => ({ oracleId, quantity: 1 })),
    });
    // The INSERT's own result, not `landed`. `landed` is computed from the read
    // above, and `removeCardFromDeck` reaches `deck_cards` under the deck lock
    // this transaction holds only now that the line above takes it — a removal
    // that committed between this transaction's read and its insert leaves a
    // card genuinely placed while `landed` says it was already there. The fill
    // pass still records `landed`, which is a pre-existing question about what
    // the undo may take back and not this column's to answer.
    if (insertedRows.length > 0) await touchDeck(tx, deckId);
    return { passId, landed, total: built + landed.length, userId };
  });

  return landedIds;
}

export async function commitTopOff(deckId: string, oracleIds: string[]): Promise<TopOffResult> {
  let committed: Awaited<ReturnType<typeof runTopOff>>;
  try {
    committed = await runTopOff(deckId, oracleIds);
  } catch (err) {
    // `runTopOff` refuses with a plain Error (slots filled elsewhere, a card that may not go in): only another kind is a fault.
    if (!(err instanceof Error) || err.constructor !== Error) reportSurvived("top-off.commit", err);
    console.error("commitTopOff failed", err);
    return { ok: false, message: synergyCopy.lastSlots.topUpFailed };
  }

  // The deck rows and the fill pass are committed from here on, so the caches
  // are wrong until this runs and nothing below may be allowed to skip it.
  // Inside the transaction it would drop them while the write was still
  // uncommitted, and a render arriving in that window would refill them from the
  // rows as they were; inside a `catch` that reports failure, a throw would leave
  // a landed commit behind stale lists.
  revalidateClaims(deckId, committed.userId);

  try {
    // The shopping figure the commit row promised: cards this act placed that
    // the player does not own, not the deck's whole unowned count. Read outside
    // the transaction — collection_items is untouched by the deck write.
    const owned = committed.landed.length === 0
      ? new Set<string>()
      : new Set(
          (await db.select({ oracleId: collectionItems.oracleId })
            .from(collectionItems)
            .where(and(
              eq(collectionItems.userId, committed.userId),
              inArray(collectionItems.oracleId, committed.landed),
            )))
            .map((c) => c.oracleId),
        );
    const boughtDelta = committed.landed.filter((oracleId) => !owned.has(oracleId)).length;
    return {
      ok: true,
      passId: committed.passId,
      added: committed.landed.length,
      total: committed.total,
      boughtDelta,
    };
  } catch (err) {
    reportSurvived("top-off.receipt", err);
    // The write landed and the caches know it; only the receipt's shopping
    // figure is unknown. Reported as a refusal rather than as a success with an
    // invented `boughtDelta`, because `0` is the one value this surface reads as
    // "nothing to buy" and it would be a claim nothing measured. The list the
    // reader returns to shows the cards, which is the correction.
    console.error("commitTopOff receipt failed after the commit landed", err);
    return { ok: false, message: synergyCopy.lastSlots.topUpFailed };
  }
}

/** The inverse of one top-off, at any age.
 *
 *  Removes only the pass's *live* rows — still in the deck, still the app's, and
 *  still attributed to this pass. A card the player kept has graduated out of
 *  provenance and cannot be reached by this, which is the design's ruling.
 *
 *  Attribution is `summariseFillPasses`, not the membership record, because one
 *  oracle id can sit in two passes: pass 1 places Shark Typhoon, the player
 *  removes it, pass 3 places it again. The newest pass owns the live row, so
 *  undoing pass 1 must leave it alone — deleting on membership alone would take
 *  a card pass 3 put there and leave pass 3's line claiming a card that is gone.
 *  The ledger already reads it this way; this is the same rule as a write.
 *
 *  Neither the pass row nor its membership is deleted. The membership record is
 *  immutable, and the line goes on its own: with no live rows left the pass
 *  summarises to nothing and drops out of the ledger. Keeping the row also keeps
 *  the ordinals stable — an undone `top-off 1` never lets its number be handed
 *  out again — and keeps "has this deck ever had a pass?" answerable, which is
 *  the condition the legacy line turns on.
 *
 *  Returns the number of cards actually removed and the deck's size once the
 *  undo has settled — both of which the announcement states. A second undo of
 *  the same pass finds nothing live and removes none, and a card claimed
 *  between the read and the write is reported as staying. The size is counted
 *  inside the transaction rather than subtracted from a figure the browser held
 *  before the click, because the rest of the builder stays live during an undo
 *  and an edit landing meanwhile would make that subtraction state a deck size
 *  that was never true. */
export async function undoFillPass(
  deckId: string,
  passId: string,
): Promise<{ removed: number; built: number }> {
  const userId = await requireUserId();
  const deck = await requireDeck(deckId, userId);
  if (!isUuid(passId)) throw new Error("invalid pass id");

  const result = await db.transaction(async (tx) => {
    // Under the same lock every deck write takes: attribution is read here and
    // acted on in the same breath, so a commit landing between the two cannot
    // make this undo delete a row the newer pass had just claimed.
    await tx.execute(sql`select 1 from ${decks} where ${decks.id} = ${deckId} for update`);

    const passes = await tx.select({
      id: fillPasses.id,
      deckId: fillPasses.deckId,
      kind: fillPasses.kind,
      ordinal: fillPasses.ordinal,
      openSlots: fillPasses.openSlots,
      createdAt: fillPasses.createdAt,
      origin: fillPasses.origin,
      cuts: fillPasses.cuts,
    }).from(fillPasses).where(eq(fillPasses.deckId, deckId));

    // A pass id from another deck is simply unknown here, never a licence to
    // delete that deck's cards. That is the authorization check, and the deck
    // comparison is written out rather than left to the `where` alone.
    const pass = passes.find((p) => p.id === passId);
    if (!pass || pass.deckId !== deckId) throw new Error("pass not found");
    // The seed line grows no undo of its own — it names the sweep as its
    // reversal, and `clearAutoCards` is the control that performs it. The guard
    // exists so a hand-made call cannot do what the UI declines to offer.
    if (pass.kind === "seed") throw new Error("a seed pass is reversed by the sweep");

    // Every pass and every deck row, because attribution is a question about
    // the whole set: what this pass still owns depends on what the newer ones
    // have claimed.
    const [members, rows] = await Promise.all([
      tx.select({
        passId: fillPassCards.passId,
        oracleId: fillPassCards.oracleId,
        quantity: fillPassCards.quantity,
      }).from(fillPassCards).where(inArray(fillPassCards.passId, passes.map((p) => p.id))),
      tx.select({
        oracleId: deckCards.oracleId,
        quantity: deckCards.quantity,
        auto: deckCards.auto,
      }).from(deckCards).where(eq(deckCards.deckId, deckId)),
    ]);

    const summary = summariseFillPasses({
      passes: passes.map((p) => ({ ...p, kind: p.kind as FillPassKind, origin: p.origin as FillPassRow["origin"] })),
      members,
      deckCards: rows,
    }).find((s) => s.id === passId);
    // No live cards: already undone, swept, or kept out from under it (the ledger
    // keeps such a pass as a quiet line, so `summary` can exist with none). Nothing
    // to remove, and the deck is the size the read found it.
    if (!summary || summary.liveCards.length === 0) {
      return { removed: 0, built: rows.reduce((n, r) => n + r.quantity, 0) };
    }

    const live = new Set(summary.liveCards.map((c) => c.oracleId));
    const placed = new Map(
      members.filter((m) => m.passId === passId).map((m) => [m.oracleId, m.quantity]),
    );
    // A stacked basic can hold copies the player added on top of the pass's.
    // Taking the whole row would remove those too, so a row holding more than
    // the pass placed is decremented by what the pass placed and a row holding
    // exactly that is deleted.
    // Keyed by the quantity the pass placed, because the delete below has to
    // carry that number in its own predicate and one statement can only carry
    // one. A pass places 1 of almost everything and a stack of basics, so this
    // is two groups in practice.
    const rowsToDelete = new Map<number, string[]>();
    const forDeletion = (held: number, oracleId: string) => {
      const group = rowsToDelete.get(held);
      if (group) group.push(oracleId);
      else rowsToDelete.set(held, [oracleId]);
    };
    // Counted from what the writes took, not from what the read predicted.
    // `keepAutoCard` clears the flag without this lock, so a keep landing
    // between the read above and these writes turns one of them into a no-op —
    // and the announcement has to say one card when one came out.
    let removedCards = 0;
    // Which cards came out whole or in part: a guided pass puts back the cut each one replaced (B3).
    const removedIds = new Set<string>();
    for (const row of rows) {
      if (!live.has(row.oracleId)) continue;
      const held = placed.get(row.oracleId) ?? 0;
      if (row.quantity > held) {
        // `auto` is re-checked in the predicate, exactly as the delete does it,
        // so a card the player has just claimed keeps all of its copies. It is
        // also cleared by the same write: what remains are the copies the
        // player stacked on top, and leaving the marker set would let
        // `summariseFillPasses` go on counting them as this pass's — a second
        // undo would then take copies the pass never placed.
        //
        // The quantity is re-checked too, and that is not belt-and-braces. The
        // deck row lock this transaction holds does not exclude
        // `removeCardFromDeck`, which decrements without taking it, so the
        // quantity read above can be out of date by the time this write lands.
        // Without the predicate a row that has since fallen to `held` or below
        // would be written negative. With it the update simply matches nothing
        // and the row moves to the delete below, which is the right answer for
        // a row that no longer holds more than the pass placed.
        const decremented = await tx.update(deckCards)
          .set({ quantity: sql`${deckCards.quantity} - ${held}`, auto: false })
          .where(and(
            eq(deckCards.deckId, deckId),
            eq(deckCards.oracleId, row.oracleId),
            eq(deckCards.auto, true),
            gt(deckCards.quantity, held),
            // A locked stack keeps every copy: a decrement removes copies with no delete (L3).
            notLiveLocked(),
          ))
          .returning({ oracleId: deckCards.oracleId });
        if (decremented.length > 0) { removedCards += held; removedIds.add(row.oracleId); }
        else forDeletion(held, row.oracleId);
      } else {
        forDeletion(held, row.oracleId);
      }
    }
    for (const [held, oracleIds] of rowsToDelete) {
      // The mirror of the predicate above, and it exists for the mirrored race:
      // a row the read said held exactly what the pass placed can have gained
      // copies since, and deleting it whole would take cards the player added
      // rather than cards the app placed. A row that has grown past `held`
      // matches nothing here and keeps every copy — the undo then removes less
      // than it offered, which `removedCards` reports honestly, and no card the
      // player put there is lost.
      const deleted = await tx.delete(deckCards).where(and(
        eq(deckCards.deckId, deckId),
        eq(deckCards.auto, true),
        lte(deckCards.quantity, held),
        inArray(deckCards.oracleId, oracleIds),
        notLiveLocked(),
      )).returning({ oracleId: deckCards.oracleId, quantity: deckCards.quantity });
      removedCards += deleted.reduce((n, r) => n + r.quantity, 0);
      for (const r of deleted) removedIds.add(r.oracleId);
      if (deleted.length > 0) {
        await pruneOrphanProxies(tx, deckId);
        await pruneOrphanLocks(tx, deckId);
      }
    }

    // Guided polish B3: undoing a guided pass puts back the card each removed add replaced, from the cuts the pass
    // recorded as applied, at the quantity and auto flag they held before the run. A cut already back in the deck stays as
    // it is, and the deck never passes its body size (a stacked cut went whole, and the player may have filled since).
    if (pass.kind === "guided" && removedIds.size > 0) {
      const inDeck = new Set(rows.filter((r) => !removedIds.has(r.oracleId)).map((r) => r.oracleId));
      const copies = rows.reduce((n, r) => n + r.quantity, 0) - removedCards;
      const restore = cutsToRestore(pass.cuts ?? [], removedIds, inDeck, deckBodySize(deck.partnerOracleId !== null) - copies, true);
      if (restore.length > 0) {
        await reviveDormantTags(tx, deckId, restore.map((r) => r.oracleId));
        await tx.insert(deckCards).values(restore.map((r) => ({ deckId, ...r }))).onConflictDoNothing();
      }
    }

    const [built] = await tx
      .select({ copies: sql<number>`coalesce(sum(${deckCards.quantity}), 0)::int` })
      .from(deckCards)
      .where(eq(deckCards.deckId, deckId));

    // An undo that found every row already claimed or already gone removed no
    // card, and `removedCards` is the figure the toast reports for exactly that
    // reason — the stamp uses the same one rather than a second test.
    if (removedCards > 0) await touchDeck(tx, deckId);

    return { removed: removedCards, built: built?.copies ?? 0 };
  });

  // The shopping list is derived from deck membership, so this is also what
  // gives the player their money back — nothing separate restores it. After the
  // commit: from inside the callback it drops the caches while the write is still
  // uncommitted, and a render arriving in that window refills them from the rows
  // as they were.
  revalidateClaims(deckId, userId);
  return result;
}

export type LogGameInput = {
  result: "win" | "loss" | "draw";
  podSize: number;
  /** When the game was played. Defaults to now. Never in the future. */
  playedAt?: Date;
  worked: string[];
  hurt: string[];
  /** One line in the player's own words, capped at 140. Optional — never
   *  required, not even on a loss. Blank stores null, so "has a note" is one
   *  predicate everywhere rather than two. */
  note?: string;
  /** Who sat across the table, seat 1 upward (social Feature C). Optional. Shape-checked by `parseOpponents`. */
  opponents?: OpponentInput[];
  /** The Rule 0 table the game was logged from, and the seating its prefill was drawn from (`TablePrefill.table`).
   *  Required when any opponent is a `tableSeat`, and ignored when none is. */
  table?: { id: string; seating: string; game?: number | null };
  /** The start (ms) of the tracker game this log records, from Home's `Game to log` card. The server links it only to the
   *  viewer's own saved game on this deck that no log has drawn; anything else logs the game with no link. */
  tracked?: number;
};

/** A table claim's shape: a uuid and a sha256 in hex. Who sat there is read again under the grant. */
const isTableRef = (v: unknown): v is { id: string; seating: string; game?: number | null } => {
  if (typeof v !== "object" || v === null || !isUuid((v as { id?: unknown }).id)) return false;
  const { seating, game } = v as { seating?: unknown; game?: unknown };
  // The game is the tracked game's id (epoch milliseconds): a whole number or absent; the server re-reads it under the grant.
  return typeof seating === "string" && /^[0-9a-f]{64}$/.test(seating) && (game === undefined || game === null || (Number.isSafeInteger(game) && (game as number) >= 0));
};

const GAME_RESULTS: readonly string[] = ["win", "loss", "draw"];
const NOTE_MAX_LENGTH = deckTuningCopy.note.maxLength;

/** How far ahead of the server a player's clock may run before a log is refused. */
const CLOCK_SKEW_MS = 5 * 60 * 1000;

/**
 * Record one game against a deck.
 *
 * Every refusal the form can act on is returned as { ok: false, message }
 * rather than thrown: the form renders it through the shipped MutationError and
 * keeps every value the player typed, which a thrown error would destroy along
 * with the form. Auth and ownership still throw, from requireUserId and
 * requireDeck — a player who cannot reach the deck has no form to preserve.
 *
 * There is no `for update` here, unlike addCardToDeck. That lock exists to keep
 * two concurrent adds from both seeing 98 cards and pushing the deck to 100.
 * A game log has no such ceiling — two concurrent logs are simply two games.
 */
export async function logGame(
  deckId: string,
  input: LogGameInput,
): Promise<DeckMutationResult> {
  const userId = await requireUserId();
  await requireDeck(deckId, userId);

  const refuse = { ok: false as const, message: gameLogCopy.form.refused };

  // A server action is a public endpoint, so the input's declared type is a
  // claim and not a guarantee. Everything below is shape-checked before it is
  // used, or a crafted payload would throw where the contract promises a refusal.
  if (!input || typeof input !== "object") return refuse;
  if (!GAME_RESULTS.includes(input.result)) return refuse;
  if (!Number.isInteger(input.podSize) || input.podSize < 2 || input.podSize > 8) return refuse;

  if (input.tracked !== undefined && !(Number.isSafeInteger(input.tracked) && input.tracked > 0)) return refuse;

  const sent = input.playedAt ?? new Date();
  if (!(sent instanceof Date) || Number.isNaN(sent.getTime())) return refuse;
  // The instant comes off the player's own clock, which routinely runs a little
  // ahead of the server's. A game logged tonight would then be refused as a
  // future one, so the skew window is tolerated and then clamped away: what is
  // stored never runs ahead of the server, and a genuinely future date — the
  // only thing this rule exists to refuse — is still refused.
  const now = Date.now();
  if (sent.getTime() > now + CLOCK_SKEW_MS) return refuse;
  const playedAt = new Date(Math.min(sent.getTime(), now));

  // The vocabulary is eight axes, so any longer list is a crafted payload rather
  // than a game. Length is checked before the keys are, or a public endpoint
  // would walk an arbitrarily long array to reach the same refusal.
  const marksFit = (marks: unknown): marks is GameAxisKey[] =>
    Array.isArray(marks) && marks.length <= GAME_AXIS_KEYS.length && marks.every(isGameAxisKey);
  if (!marksFit(input.worked)) return refuse;
  if (!marksFit(input.hurt)) return refuse;

  // Dedupe within a list before checking across them, so ['mana','mana'] is a
  // single mark rather than a primary-key collision, while ['mana'] on both
  // sides is still the contradiction the composite key exists to forbid.
  const worked = [...new Set(input.worked)] as GameAxisKey[];
  const hurt = [...new Set(input.hurt)] as GameAxisKey[];
  if (worked.some((key) => hurt.includes(key))) return refuse;

  // A server action is a public endpoint, so the field's `maxlength` is a
  // courtesy and this is the rule. Over the cap is refused rather than
  // truncated: silently storing less than somebody typed is the one outcome
  // worse than saying no. The column's check would refuse it anyway, and that
  // refusal would arrive as a generic failure with no explanation.
  if (input.note !== undefined && typeof input.note !== "string") return refuse;
  // The note box takes the `[[` card tag (card-tags plan, PR 3): what is stored is the catalog's name for each tag,
  // as plain words, so nothing that reads a note (the history row, Suggested changes) ever meets a tag. The cap is on
  // what is DRAWN, in code points (the column's own `char_length`, not UTF-16 units: an emoji is two in JavaScript and one
  // there), and is checked again on the resolved names.
  const resolvedNote = await resolveBoxText(input.note ?? "", { cap: NOTE_MAX_LENGTH, maxTags: NOTES_TAGS_MAX });
  if (!resolvedNote.ok) return refuse;
  const note = resolvedNote.text;

  // Opponents are a claim like everything else here: the shape first, then the catalog.
  // A friend seat is resolved inside the transaction, where the friendship is held until the game commits.
  const opponents = parseOpponents(input.opponents, { podSize: input.podSize, result: input.result });
  if (opponents === null) return refuse;
  // A seat from a Rule 0 table (plan §PR 8) names only its number; the table it sits at is the claim beside it.
  const tableSeats = opponents.flatMap((o) => (o.kind === "tableSeat" ? [o.seat] : []));
  const table = tableSeats.length > 0 ? input.table : null;
  if (table !== null && !isTableRef(table)) return refuse;
  if (opponents.length > 0) {
    if (!(await opponentCommandersValid(opponents))) return refuse;
  }

  // The version live when the game was PLAYED, not when it was logged: a game
  // can be backdated, and stamping it with today's list would credit a night's
  // result to a deck that did not exist that night. Null for a brew, and null
  // is accurate: a game played by a list nobody committed has no version to
  // point at, and inventing one would be a claim the history cannot support.
  const version = await versionLiveAt(deckId, playedAt);

  try {
    await db.transaction(async (tx) => {
      // Table seats, then friend seats, first: their locks come before the game row's (see `resolveOpponentsIn`).
      // A table seat is read under the table's grant and becomes a friend ask or anyone by the deck's commanders.
      const resolved = table === null ? null : await resolveTableSeatsIn(tx, userId, table, tableSeats);
      if (table !== null && resolved === null) throw new SeatRefused();
      const seated = withTableSeats(opponents, resolved?.seats ?? []);
      if (seated === null) throw new SeatRefused();
      if (seated === "twice") throw new SeatRefused(true);
      const friends = await resolveOpponentsIn(tx, userId, seated);
      // The tracker game this log draws, locked first so two logs of one game cannot both link it (undo and a second tab
      // meet here too): the viewer's own row on this deck with no log yet, else the game logs with no link.
      let trackerGameId: string | null = null;
      if (input.tracked !== undefined) {
        const [row] = await tx
          .select({ id: trackerGames.id })
          .from(trackerGames)
          .where(and(eq(trackerGames.userId, userId), eq(trackerGames.startedAt, new Date(input.tracked)), eq(trackerGames.deckId, deckId)))
          .for("update");
        if (row) {
          const [taken] = await tx.select({ id: deckGames.id }).from(deckGames).where(and(eq(deckGames.userId, userId), eq(deckGames.trackerGameId, row.id))).limit(1);
          if (!taken) trackerGameId = row.id;
        }
      }
      const [game] = await tx
        .insert(deckGames)
        .values({
          deckId, userId, result: input.result, podSize: input.podSize, playedAt,
          trackerGameId,
          versionId: version?.id ?? null,
          // Blank is null, never an empty string, so the row renders and the
          // reader queries one absence rather than two.
          note: note.length > 0 ? note : null,
          // Set only past the table's grant check above: a table id nobody verified never lands on a game.
          ruleZeroTableId: table !== null && tableSeats.length > 0 ? table.id : null,
          // The tracked game this log drew, from the same grant read; null for a log from live seats.
          ruleZeroGameAt: table !== null && tableSeats.length > 0 ? resolved?.gameAt ?? null : null,
        })
        .returning({ id: deckGames.id });

      const marks = [
        ...worked.map((axis) => ({ gameId: game.id, axis, polarity: "worked" })),
        ...hurt.map((axis) => ({ gameId: game.id, axis, polarity: "hurt" })),
      ];
      // Drizzle rejects an empty values array, and no marks is a valid log.
      if (marks.length > 0) await tx.insert(deckGameAxes).values(marks);

      await insertOpponentsIn(tx, game.id, seated, friends);
    });
  } catch (err) {
    // A seat that no longer resolves (not a friend now, or not their deck) is a refusal, not a failure.
    if (err instanceof SeatRefused) return err.twice ? { ok: false as const, message: ruleZeroCopy.log.seatedTwice } : refuse;
    reportSurvived("game.log", err);
    // The player sees one generic refusal by design, so the underlying failure
    // has nowhere else to surface.
    console.error("logGame failed", err);
    return refuse;
  }
  checkRewardsLater(userId);

  for (const path of deckSurfaces(deckId)) revalidatePath(path);
  return { ok: true };
}

/**
 * Remove one logged game. The axis rows follow through ON DELETE CASCADE.
 *
 * There is no edit action by design, so this is the whole correction path: a
 * game logged wrong is deleted and logged again. That is why the history row's
 * confirm is inline and one step rather than a dialog — it is a routine
 * operation, not an exceptional one.
 */
export async function deleteGame(
  deckId: string,
  gameId: string,
): Promise<DeckMutationResult> {
  const userId = await requireUserId();
  await requireDeck(deckId, userId);

  const refuse = { ok: false as const, message: gameLogCopy.history.deleteRefused };

  // requireDeck above proves the caller owns this deck. It does not prove this
  // game is on it, so the pairing is part of the delete's own predicate rather
  // than a separate read: a check-then-delete would report success for a row
  // another tab removed in between, and the player would watch a game they
  // thought they had just deleted stay on the page.
  let deleted: { id: string }[];
  try {
    deleted = await db
      .delete(deckGames)
      .where(
        and(eq(deckGames.id, gameId), eq(deckGames.deckId, deckId), eq(deckGames.userId, userId)),
      )
      .returning({ id: deckGames.id });
  } catch (err) {
    reportSurvived("game.delete", err);
    console.error("deleteGame failed", err);
    return refuse;
  }
  if (deleted.length === 0) return refuse;

  for (const path of deckSurfaces(deckId)) revalidatePath(path);
  return { ok: true };
}

export type CommitResult =
  | {
      ok: true;
      number: number;
      /** Rows in the version just written, basics included — the size of the list
       *  that was snapshotted, not of the shopping decision. The success line
       *  prints this rather than recounting on the client. */
      cardCount: number;
      /** What the version costs, or NULL when the claim read behind it failed.
       *  Null is "nobody could say", never "nothing": the read is a receipt, so
       *  a failure must not cost the player a version they asked for, and an
       *  empty list there would announce their shopping as finished on the
       *  strength of a query that threw. Same distinction `PullResult.buy`
       *  draws, and the same one the page's `claimsKnown` draws. */
      buy: BucketedAdd[] | null;
      /** What goes back in the box, basics included, each carrying its
       *  `from`/`to` pair. Unlike `buy` this is a physical instruction rather
       *  than a shopping decision, and five cut Swamps are five cards to take
       *  out of the sleeve. */
      pull: DraftChange[];
    }
  | { ok: false; message: string };

/**
 * The declaration a commit should carry into its version, or `undefined` when there is none.
 *
 * `commitVersion` takes this optionally and for a while no caller passed it, so both declaration
 * columns were written null on every real commit. The pull path used to auto-commit the source
 * deck too; since 2026-09-27 it commits nothing, so the deliberate commit is the one caller.
 *
 * GATED ON THE DECK HAVING DECLARED ANYTHING. Deriving permits needs a whole profile — 630ms
 * median, 2.2s on the slowest real deck — and a deck with no live declaration has nothing to
 * carry, which is every deck until a player answers.
 *
 * CALL IT UNDER THE CALLER'S LOCK. An earlier version built it before the transaction and
 * called the resulting race benign, on the reasoning that `permitsDeclaration` would reject a
 * declaration the cards no longer permit. That was wrong: `commitVersion` takes
 * `snapshot.permits` ON TRUST and never compares them to the rows it is writing, so a stale
 * permit list is simply believed — and the version records a declaration its own cards may not
 * permit, which is the gate the column exists to be.
 *
 * It costs a 630ms-to-2.2s profile build inside a transaction, which is real. It is paid only by
 * a deck that has DECLARED something — none of them until a player answers — and only on a
 * deliberate commit.
 */
async function commitSnapshotFor(
  deckId: string,
  userId: string,
  env: NodeJS.ProcessEnv,
): Promise<CommitSnapshot | undefined> {
  // The column under its own name rather than through a projection alias: the shape then does
  // not depend on the alias surviving a driver or a test's select stub.
  const [live] = await db
    .select({ declaredBracket: decks.declaredBracket })
    .from(decks)
    .where(and(eq(decks.id, deckId), eq(decks.userId, userId)));
  const declared = bracketOf(live?.declaredBracket ?? null);
  if (declared === null) return undefined;
  const profile = await cachedDeckProfile(deckId, userId, env);
  return profile ? { declared, permits: slotDeck(profile).permits } : undefined;
}

/**
 * Freeze the draft as the next version and say what it costs.
 *
 * The two lists are computed BEFORE the write, against the version being
 * replaced — afterwards the draft and the newest version are identical by
 * definition and the diff is empty. They are also computed under the deck's
 * row lock, in the same transaction as the write: read outside it, an edit
 * landing in between puts the reader's receipt at odds with the version that
 * was actually snapshotted, and the buy list names cards nobody committed.
 *
 * `revalidateClaims`, not a bare `revalidatePath`: a commit changes what every
 * other deck can claim, so the collection page and every cached list payload
 * are stale the moment it lands.
 */
export async function commitDeckVersion(
  deckId: string,
  note: string | null,
): Promise<CommitResult> {
  const userId = await requireUserId();
  if (!isUuid(deckId)) return { ok: false, message: deckRefusalCopy.deckNotFound };
  // The reader's resolved switches: the commit's bracket snapshot and the analysis pin both build the
  // profile under them, so each finds the entry the reader's own analysis filed.
  const env = await requestFlags(userId);
  // A Server Action's arguments arrive over the wire, so the declared type is a
  // claim about the caller rather than a guarantee: anything at all can be posted
  // here. An absent note is legitimate, a non-string one is not, and refusing it
  // by name is what keeps `note.trim()` below from throwing a TypeError the action
  // has no result shape for.
  if (note !== null && note !== undefined && typeof note !== "string") {
    return { ok: false, message: deckRefusalCopy.noteNotSaved };
  }
  try {
    await requireDeck(deckId, userId);
  } catch {
    return { ok: false, message: deckRefusalCopy.deckNotFound };
  }


  let pin: CommitPin | null = null;
  const result = await db.transaction<CommitResult>(async (tx) => {
    // The per-card claim locks of this deck's pending picks come BEFORE the deck row lock: the order
    // `assignCopyFor` takes them in, so the commit may convert a pick without inverting it (pending-picks.ts).
    const pendingLocked = await lockPendingClaims(tx, userId, deckId);
    const [deck] = await tx.select().from(decks).where(eq(decks.id, deckId)).for("update");
    // Deleted between the ownership check above and this lock. Left to fall
    // through, it reaches commitVersion, which throws rather than refusing.
    if (!deck) return { ok: false, message: deckRefusalCopy.deckNotFound };

    const previous = await newestVersion(deckId, tx);
    const before = previous ? await versionCards(previous.id, tx) : [];
    // `for update`, because the deck row's lock alone does not serialize this:
    // the paths that edit `deck_cards` do not take it. Locking the draft rows
    // makes a concurrent edit wait, so the receipt describes what was written.
    const draft = await tx.select({
      oracleId: deckCards.oracleId, quantity: deckCards.quantity,
    }).from(deckCards).where(eq(deckCards.deckId, deckId)).for("update");

    // A FIRST version is the one commit with an eligibility test of its own, and
    // the server owns it. The spine offers `Commit as v1` only on a list that is
    // exactly its body size with nothing unresolved; `?commit=1` is a URL, so a
    // stale link or a hand-typed one reaches the sheet on a 63-card brew, and
    // without this it would freeze that as v1. Later commits carry no such test:
    // a deck already has a version to fall back to, and a draft mid-edit is
    // exactly what this feature exists to let the player commit.
    if (!previous) {
      const body = draft.reduce((n, row) => n + row.quantity, 0);
      const expected = deckBodySize(deck.partnerOracleId !== null);
      // An exact match, not `>=`: past its size the deck is `Over`, and a v1 of
      // 104 cards is an illegal list frozen into the deck's history.
      if (body !== expected) {
        return {
          ok: false,
          message: deckRefusalCopy.firstVersionWhole(expected, body),
        };
      }
      const [unresolved] = await tx.select({ n: sql<number>`count(*)::int` })
        .from(deckUnresolvedRows).where(eq(deckUnresolvedRows.deckId, deckId));
      // Unresolved lines are not `deck_cards` rows and so never reach the count
      // above: a deck at its body size plus two unnamed lines is a list the
      // player has not finished, and the version would silently drop them.
      if ((unresolved?.n ?? 0) > 0) {
        return {
          ok: false,
          message: deckRefusalCopy.unresolvedLines,
        };
      }
    }

    const diff = draftDiff(draft, before);
    // Basics are out of the availability model entirely — see that query's
    // header — so an added Forest comes back with no row and would bucket as
    // `unowned`, putting ten Forests on a shopping list. Dropped from the BUY
    // list here rather than special-cased downstream, because every other
    // Shopping surface in the app already treats basics as unlimited.
    //
    // The adds alone. `removes` keeps its basics: the receipt's pull side is a
    // physical instruction — take these out of the box — and a cut Island is
    // exactly that. What made a basic wrong there was a bare `Island` asserting
    // the card had left a deck the player still plays thirty of; the row carries
    // its `from → to` now, so the figure it prints is the true one.
    const changed = diff.adds.map((c) => c.oracleId);
    const basics = new Set(
      changed.length === 0 ? [] : (await tx.select({
        oracleId: cards.oracleId, typeLine: cards.typeLine,
      }).from(cards).where(inArray(cards.oracleId, changed)))
        .filter((c) => isBasicLand(c.typeLine))
        .map((c) => c.oracleId),
    );
    const adds = diff.adds.filter((a) => !basics.has(a.oracleId));
    const removes = diff.removes;

    // A first version buys nothing. `previous` is null, so `before` is empty and
    // `diff.adds` is the whole deck — every card the player already owns and has
    // been holding in this brew. Asked about those, the availability model
    // answers 0 free for all of them: a brew's own live rows are claims, and
    // `excludeDeckId` subtracts them from a total that already counted them, so
    // each card appears spoken for by the very list asking about it. The receipt
    // would read as a 99-card purchase. The design says the same thing from the
    // other side — see `commit.lede`, where a first commit is one of the cases
    // that leaves a figure at zero.
    // Deliberately off `db` rather than `tx`: this asks what OTHER decks claim, and
    // the answer wanted is the one that held before this commit landed. That choice
    // is also what makes the catch below safe — a query that throws on `tx` would
    // abort the transaction and take the write with it, and one that throws on `db`
    // leaves this transaction untouched.
    //
    // Caught rather than allowed to propagate, because this read is the RECEIPT and
    // not the write: the page keeps the commit CTA live when its own claim read
    // fails (`claimsKnown`), so a version the player is invited to cut must not be
    // refused by a transient failure to price it. pullSources, not the raw claims: a
    // BREW "holding" a card holds nothing, and naming it would offer a pull against
    // a list that was never sleeved — and a JUNIOR sleeved holder is already outside
    // this deck's `free`, so pulling from it would empty that deck's slot and leave
    // the shortfall where it was.
    let buy: BucketedAdd[] | null = [];
    if (previous) {
      try {
        const availability = await loadAvailability(userId, {
          oracleIds: adds.map((a) => a.oracleId),
          excludeDeckId: deckId,
        });
        buy = bucketAdds(
          adds,
          new Map(
            [...availability].map(([oracleId, a]) => [
              oracleId,
              { free: a.free, claims: pullSources(a) },
            ]),
          ),
          new Set(),
          // The deck's printed cards, and THROWING on failure like the pull's
          // read does. The receipt quotes money: a swallowed failure would say
          // "no proxies" and bill a card the player has decided not to buy. The
          // outer catch already has the honest answer for an unreadable
          // receipt — `buy = null`, meaning nobody asked — so failing into it is
          // both safer and already drawn.
          await proxiedOracleIds(deckId, userId, "throw"),
        ).filter((a) => a.bucket !== "free" && a.bucket !== "proxied");
      } catch (error) {
        reportSurvived("deck.buy-figure", error);
        buy = null;
      }
    }

    // `cardCount` comes back off the rows the snapshot was written from, rather
    // than being counted here from `draft`: a path that inserts a card the deck
    // did not hold takes no row lock this transaction holds, so the two reads can
    // legitimately differ and only the snapshot's is the version's own figure.
    // THE SNAPSHOT IS BUILT UNDER THE LOCK, and the cost is deliberate.
    //
    // Built before the transaction, it described the deck as it was BEFORE the row and draft
    // locks — and `commitVersion` trusts `snapshot.permits` without comparing them to the rows
    // it is writing. So an edit landing in that window could persist a declaration the committed
    // cards do not permit, which is the gate this column exists to be. Calling that race
    // "benign" was wrong: the permits are taken on trust, so nothing downstream catches it.
    //
    // It costs a 630ms-to-2.2s profile build inside the transaction — but ONLY for a deck that
    // has declared something, which is none of them until a player answers, and only on a
    // deliberate commit. Correctness of the one column the version exists to freeze is worth
    // that on the rare path that reaches it.
    const snapshot = await commitSnapshotFor(deckId, userId, env);
    const { version, cardCount } = await commitVersion(deckId, note?.trim() || null, tx, snapshot, { first: 1, pendingLocked });
    // The list this version froze, for the pin below, read back from the VERSION'S OWN ROWS:
    // `commitVersion` snapshots `deck_cards` itself, and a card inserted after the `draft` read
    // above (a new row has nothing to lock) would be in the version and absent from `draft`.
    pin = {
      versionId: version.id,
      list: listFingerprint({
        commanderOracleId: version.commanderOracleId,
        partnerOracleId: version.partnerOracleId,
        cards: await versionCards(version.id, tx),
      }),
    };
    return { ok: true, number: version.number, cardCount, buy, pull: removes };
  });
  if (!result.ok) return result;
  // RULING 2: the commit pins the deck's analysis to the version it just wrote. Off the commit's
  // path, in `after()`, because the one pin that analyzes (a reading of this list under an older
  // `PROFILE_VERSION`) can cost 2.2s and the reader is waiting on the commit alone. It never
  // analyzes another list (H32). `pinAnalysisToVersion` writes nothing when an edit has moved the deck off this list
  // since, and nothing for a version that is not a whole deck (ruling 1). The synopsis is COPIED
  // beside it, never written: a commit writes no prose (ruling 7), and the version keeps the draft's
  // synopsis only when it was written for exactly this list from a draft that is not stale (brief
  // §2.4). The synopsis goes FIRST: the analysis pin may clear `dirty`, which the synopsis pin reads.
  // Both are best-effort.
  const committed = pin;
  if (committed) {
    after(async () => {
      await pinSynopsisToVersion(deckId, userId, committed);
      await pinAnalysisToVersion(deckId, userId, committed, requestProfileDeps(env));
    });
  }
  revalidateClaims(deckId, userId);
  return result;
}

/**
 * Throw the draft away and put the newest version's list back.
 *
 * Destructive and unrecoverable — the draft is not versioned — so the caller
 * confirms first.
 *
 * `expectedVersionId` is the version the caller told the player they were
 * landing on. It is checked against the newest one under the restore's own
 * lock, so a commit from another tab — or a deck holding no version at all —
 * refuses this write rather than quietly landing somewhere the confirmation
 * never named. The refusal revalidates: whatever the player is looking at is
 * out of date either way.
 */
export async function discardDeckDraft(
  deckId: string,
  expectedVersionId: string,
): Promise<DeckMutationResult> {
  const userId = await requireUserId();
  if (!isUuid(deckId) || !isUuid(expectedVersionId)) {
    return { ok: false, message: deckRefusalCopy.deckNotFound };
  }
  await requireDeck(deckId, userId);
  // The decks this draft's pulls freed a copy for. The discard deletes those releases, so their buy
  // tags return and their pages are refreshed with this one. Handed back by the restore from the
  // delete it ran under its own lock, so a pull landing just before it is never missed.
  let askers: string[] = [];
  const outcome = await restoreDraftFromVersion(deckId, expectedVersionId, (ids) => { askers = ids; });
  revalidateClaims(deckId, userId);
  for (const id of askers) revalidateClaims(id, userId);
  if (outcome === "moved") {
    return { ok: false, message: deckRefusalCopy.discardFailed };
  }
  return { ok: true };
}

/**
 * What one version changed, read when its row on the history page is opened.
 *
 * The predecessor is the SERVER's to name, not the caller's. This is a public
 * server action, so a caller that supplied it could ask for v7 against v2 and
 * get a payload the rail would draw under the words "what v7 changed" — true of
 * no commit anybody made. Resolving it from `number` here means the answer means
 * one thing.
 *
 * `loadVersionDiff` reads by version id alone, so the version is checked against
 * this deck first: without that, a signed-in account could read another player's
 * list by posting their version id alongside a deck of its own. A refusal is
 * `null` rather than two empty lists, because two empty lists are also the honest
 * answer for a version that changed nothing, and the caller caches what it is
 * given — a refusal filed under that version id would outlive the refusal.
 * Returning null rather than throwing keeps a stale row — a version deleted in
 * another tab — from breaking the page.
 */
export async function getVersionDiff(
  deckId: string,
  versionId: string,
): Promise<VersionDiffPayload | null> {
  const userId = await requireUserId();
  if (!isUuid(deckId) || !isUuid(versionId)) return null;
  await requireDeck(deckId, userId);
  // The reader's store, read beside the version lookup: a changed card's price is quoted there.
  const storeRead = readerStoreForAction(userId);

  const [asked] = await db.select({
    number: deckVersions.number,
    commanderOracleId: deckVersions.commanderOracleId,
    partnerOracleId: deckVersions.partnerOracleId,
  })
    .from(deckVersions)
    .where(and(eq(deckVersions.deckId, deckId), eq(deckVersions.id, versionId)))
    .limit(1);
  if (!asked) return null;

  // The highest number below this one, which is the predecessor even across a
  // gap — no path deletes a version today, and a hole in the run would still
  // make the version before it the one this commit was cut from.
  const [previous] = await db.select({ id: deckVersions.id })
    .from(deckVersions)
    .where(and(eq(deckVersions.deckId, deckId), lt(deckVersions.number, asked.number)))
    .orderBy(desc(deckVersions.number))
    .limit(1);
  const store = await storeRead;
  if (previous) return loadVersionDiff(versionId, previous.id, userId, deckId, store, null);
  // The first has none: a linked deck's v1 diffs against v0, the precon's list (precons R3 K10), read
  // from the precon and never from a version. An unlinked one answers two empty lists, and so does a
  // started deck's first version, which IS the precon's list (`readDeckOriginAndStart`).
  const read = await readDeckOriginAndStart(userId, deckId);
  const origin = read && read.summary.startVersionId === null ? read : null;
  return loadVersionDiff(versionId, null, userId, deckId, store, origin && {
    cards: origin.cards,
    nonBasic: origin.nonBasic,
    commanders: [asked.commanderOracleId, ...(asked.partnerOracleId ? [asked.partnerOracleId] : [])],
  });
}

/**
 * Take a card out of the deck that currently holds it, on the player's say-so.
 *
 * The pull edits the source deck's DRAFT and cuts no version (Hugh, 2026-09-27): the card goes
 * under that deck's Going out, and the player commits or discards it there like any other edit.
 * What frees the copy on the spot is the release row it writes (`writePullRelease`), which
 * subtracts the pulled copy from the source's committed claim in both claim readers, so the asking
 * deck's buy tag clears without waiting on the source's commit. Discarding the source's draft
 * puts the card back and deletes the release; committing it makes the removal the version.
 */
export type PullResult =
  | {
      ok: true;
      /** The asking deck's buy count and priced total AFTER the pull, read from
       *  the server rather than decremented on the client: a client that
       *  subtracts one from the figure it was rendered with is guessing, and the
       *  pull may have freed a copy the deck asked for more than once.
       *
       *  Null when that read failed, and never 0: zero is a purchase statement,
       *  the true count may be anything, and "0 to buy" over a transient read
       *  failure tells the player their shopping is finished when it is not. A
       *  consumer holding a null says nothing at all about buying. */
      buy: number | null;
      total: string | null;
    }
  | { ok: false; message: string };

export async function pullCardFromDeck(
  sourceDeckId: string,
  oracleId: string,
  askingDeckId: string,
): Promise<PullResult> {
  const userId = await requireUserId();
  if (!isUuid(sourceDeckId) || !isUuid(oracleId) || !isUuid(askingDeckId)) {
    return { ok: false, message: deckRefusalCopy.cardNotFound };
  }
  // Both decks, because both are revalidated and both must be the player's.
  await requireDeck(sourceDeckId, userId);
  await requireDeck(askingDeckId, userId);

  // A deck cannot pull from itself. Owning both ends is no defence here: with one
  // id the source loses a copy to satisfy a want the same list already holds, and
  // commits that loss — a destructive self-removal dressed as a transfer.
  if (sourceDeckId === askingDeckId) {
    return { ok: false, message: deckRefusalCopy.pullFromSelf };
  }

  // Which decks the claim on this card is made of, read BEFORE the transaction and used only to decide what to lock
  // (`pullClaimants`). The authorization inside `pullInTx` re-reads the claim under those locks and is the read that
  // decides. A read that throws leaves the set at the two decks this pull is between, which is still safe.
  const claimants = await pullClaimants(userId, oracleId, askingDeckId);
  // Every party, deduplicated and sorted once. Sorting the whole set — not the
  // two decks with claimants appended — is what makes the ordering global: a
  // concurrent pull between any other pair takes the same locks in the same
  // sequence, so one of the two waits instead of both holding what the other
  // needs.
  const lockIds = [...new Set([sourceDeckId, askingDeckId, ...claimants])].sort();

  // One transaction, and every guard runs inside it under every party's row lock (`pullInTx`).
  // Each guard is a decision about what a draft holds right now: read outside
  // the lock, an edit landing before the commit is swept into a version its
  // owner never asked for. The write is in here for its own reason: a delete that lands
  // without its commit leaves the draft short of a card the version claims.
  const outcome = await db.transaction<DeckMutationResult>(async (tx) => {
    // EVERY party's deck row, locked in sorted id order, before anything is read.
    // The asking deck is locked because this transaction authorizes itself against
    // that deck's claim on the card: two readers each pulling the same card for
    // the same asking deck from two different sources would otherwise both find
    // it spoken for and release two copies for a deck that wanted one. The other
    // claimants are locked because the claim is what authorizes the pull, and a
    // claim is made of decks this transaction does not otherwise touch —
    // `commitDeckVersion` takes its own deck's row lock first, so holding a
    // claimant's row is what stops it committing a release underneath this read.
    // Sorted order keeps that safe from deadlock (`lockDecksInOrder`).
    await lockDecksInOrder(tx, lockIds);
    const pulled = await pullInTx(tx, { userId, sourceDeckId, oracleId, askingDeckId, lockIds });
    return pulled.ok ? { ok: true } : { ok: false, message: pulled.message };
  });
  if (!outcome.ok) return outcome;
  revalidateClaims(sourceDeckId, userId);
  revalidateClaims(askingDeckId, userId);
  // After the write and after the revalidation, so it reads the world the
  // reader is about to be shown. A failed read still reports the pull: the card
  // has moved, and losing the sentence about it is not worth undoing that.
  try {
    const state = await loadDraftState(askingDeckId, userId, await readerStoreForAction(userId));
    // `claimsKnown` false is the loader's degraded answer, and it reports
    // `buyCount: 0` in that state — an honest zero for a figure it could not
    // compute, not a finished shopping list. Quoting it here would tell the
    // player they have nothing left to buy on the strength of a failed read, so
    // an unknown claim model gets the same null a thrown read gets.
    if (!state.claimsKnown) return { ok: true, buy: null, total: null };
    // A brew gets the same null, for the same reason. The guards above let a
    // versionless asking deck take a pull — with no version to diff against its
    // live rows are all adds — but `loadDraftState` answers for a brew with the
    // bare state, whose `buyCount` is 0 because nothing was measured rather than
    // because nothing is left to buy. Only a deck with a version has a purchase
    // figure this can quote.
    if (state.version === null) return { ok: true, buy: null, total: null };
    return { ok: true, buy: state.buyCount, total: state.total };
  } catch (error) {
    reportSurvived("deck.pull-figures", error);
    // A null count, not a zero: the pull happened and the figures did not come
    // back, and quoting 0 would announce a finished purchase the server never
    // read. The caller draws the pull and says nothing about buying.
    return { ok: true, buy: null, total: null };
  }
}

/**
 * Pull these (held copies P2): every card of the asking deck's list that one other deck holds, pulled in one write
 * (`pullManyFromDeck`). Cards the pull refuses are passed by silently; refused only when nothing moved. Returns what the
 * toast's Undo hands back to `undoPullCardsFromDeck`.
 */
export async function pullCardsFromDeck(
  sourceDeckId: string,
  askingDeckId: string,
  oracleIds: string[],
): Promise<
  | { ok: true; count: number; deckName: string; pulled: PulledCard[] }
  | { ok: false; message: string }
> {
  const userId = await requireUserId();
  if (!isUuid(sourceDeckId) || !isUuid(askingDeckId) || !Array.isArray(oracleIds) || !oracleIds.every(isUuid)) {
    return { ok: false, message: deckRefusalCopy.cardNotFound };
  }
  const result = await pullManyFromDeck({ userId, sourceDeckId, askingDeckId, oracleIds });
  if (!result.ok) return result;
  for (const id of result.claimants) revalidateClaims(id, userId);
  return { ok: true, count: result.pulled.length, deckName: result.deckName, pulled: result.pulled };
}

/** Pull these' Undo: every card back in its deck as it was, or none (`undoPullMany`). A refusal names that deck. */
export async function undoPullCardsFromDeck(
  sourceDeckId: string,
  askingDeckId: string,
  pulled: PulledCard[],
): Promise<{ ok: true } | { ok: false; message: string }> {
  const userId = await requireUserId();
  if (!isUuid(sourceDeckId) || !isUuid(askingDeckId) || !Array.isArray(pulled)) {
    return { ok: false, message: deckRefusalCopy.deckNotFound };
  }
  const result = await undoPullMany({ userId, sourceDeckId, askingDeckId, pulled });
  if (!result.ok) {
    return {
      ok: false,
      message: result.deckName === null ? deckRefusalCopy.deckNotFound : availabilityCopy.deckSummary.heldIn.undoRefused(result.deckName),
    };
  }
  for (const id of result.claimants) revalidateClaims(id, userId);
  return { ok: true };
}

/**
 * BOTH FILLS, BEFORE EITHER PRESS.
 *
 * The bulk pair's locked requirement is that a player can compare what each control concedes
 * WITHOUT pressing one to find out — so the notes beside them are figures from real plans
 * against this player's collection, not estimates. That means both plans run when the list
 * opens rather than when a button is pressed.
 *
 * It also means the press costs no round trip: the ids the note was computed from are the ids
 * the press applies. A second call would re-plan against a deck that may have moved, and the
 * note would then describe a selection the press did not make — which is the failure this
 * whole pair exists to end, arriving from the other side.
 *
 * `shortfalls` and `measuredTypes` travel per pool because they differ per pool: the
 * collection fill is the one that can leave a gap it had no card for.
 */
export async function bulkFillOptions(
  deckId: string,
  openSlots: number,
): Promise<
  | {
      ok: true;
      collection: { oracleIds: string[]; shortfalls: FillShortfall[]; measuredTypes: boolean };
      best: { oracleIds: string[]; shortfalls: FillShortfall[]; measuredTypes: boolean };
    }
  | { ok: false; message: string }
> {
  // THE SAME GUARD `chooseBulkFill` TAKES, and for the same reason: a server action is a
  // public endpoint, `<= 0` alone lets `NaN` through (every comparison with it is false), and
  // `planFill` then plans a whole 99 for a control that asked for a handful of slots.
  if (!Number.isInteger(openSlots) || openSlots <= 0) {
    const empty = { oracleIds: [], shortfalls: [], measuredTypes: false };
    return { ok: true, collection: empty, best: { ...empty } };
  }

  try {
    const userId = await requireUserId();
    const env = await requestFlags(userId);
    const store = await readerStoreForAction(userId);
    // The plans are read in `bulk-fill-plans.ts`, which the landing demo's export reads too: sequentially, not `Promise.all`.
    const plans = await readBulkPlans(userId, store, deckId, openSlots, env);
    if (!plans) return { ok: false, message: synergyCopy.lastSlots.topUpFailed };
    return { ok: true, collection: plans.collection, best: plans.best };
  } catch (err) {
    reportSurvived("top-off.options", err);
    console.error("bulkFillOptions failed", err);
    return { ok: false, message: synergyCopy.lastSlots.topUpFailed };
  }
}

/**
 * Which cards the bulk control should tick — chosen by what the deck NEEDS.
 *
 * A SERVER ACTION rather than a client-side selection, and not by preference: the list's pool
 * is `SynergyCard[]`, which carries no `oracleText`, `keywords`, `manaCost` or `ownedQuantity`,
 * and `planFill` needs all four. `mix.ts` states the rule outright — do not re-run
 * `classifyRoles` on the client, because `card.role` is derived from real oracle text on the
 * server and re-classifying with a null text under-counts every text-based role. A control that
 * tried would tick a ramp spell as "other" and call it a creature.
 *
 * THE FAILURE THIS FIXES is a category error rather than a bug. `canSeed` narrows the pool to
 * what the player can sleeve tonight, and the control then took the top N by SYNERGY within it
 * — optimising "what can I sleeve" where the player asked "what does this deck need". Short on
 * creatures, it ticked non-creatures and left the deck worse with no slots left to fix it.
 *
 * `canSeed` is kept exactly as it is. It was the right filter and only ever the wrong objective.
 */
export async function chooseBulkFill(
  deckId: string,
  openSlots: number,
): Promise<{ ok: true; oracleIds: string[] } | { ok: false; message: string }> {
  // A SERVER ACTION IS A PUBLIC ENDPOINT, and `openSlots` arrives from the caller. `<= 0` is
  // not enough on its own: `NaN` passes it (every comparison with NaN is false), and reaches
  // `planFill` as `slots: NaN`, where `filledSoFar() >= limit` is false forever — so the guard
  // meant to cap the answer at a handful of slots instead lets it plan a whole 99. A
  // fractional 1.5 has a smaller version of the same problem, admitting two rows before the
  // check bites.
  if (!Number.isInteger(openSlots) || openSlots <= 0) return { ok: true, oracleIds: [] };

  try {
    const userId = await requireUserId();
    const env = await requestFlags(userId);
    const store = await readerStoreForAction(userId);
    const inputs = await gatherFillInputs(deckId, userId);
    if (!inputs) return { ok: false, message: synergyCopy.lastSlots.topUpFailed };
    const plan = await planFromPool(
      userId, store, deckId, inputs, openSlots, "sleeveable", await topOffAllowList(userId, inputs), env,
    );
    // FEWER THAN THE SLOTS IS A VALID ANSWER, and the residual is what made that untrue.
    //
    // `planFill` always runs a residual pass after the role and land passes, filling whatever
    // `slots` remain with the next cards by preference — right for a CREATE, which owes a
    // whole 99 and would otherwise hand back a part-built deck. Here it is the failure this
    // control exists to end: with the floors unmeetable from the sleeveable pool, every open
    // slot went to "whatever ranked next", which is the synergy ordering wearing a different
    // hat.
    //
    // So the residual is dropped and the slot stays open. An open slot can still be fixed by
    // a player who buys the card the deck wants; a slot spent on a card the deck does not
    // need cannot be, without undoing it first.
    // ONE TICK IS ONE CARD, so a stacked row cannot be expressed here. `plan.rows` is
    // quantity-aware — the land sweep puts several copies of one basic in a single row — while
    // this answers with ids and `runTopOff` inserts each at quantity 1. Returning a row of
    // three Forests as one id would promise three cards and sleeve one, and the count on the
    // button would be wrong in the player's favour, which is the worse direction.
    //
    // Dropped rather than expanded into repeats: the list this feeds ticks each candidate at
    // most once, so three copies have nowhere to go on that surface either.
    return { ok: true, oracleIds: sleeveableIds(plan) };
  } catch (err) {
    reportSurvived("top-off.choose", err);
    console.error("chooseBulkFill failed", err);
    return { ok: false, message: synergyCopy.lastSlots.topUpFailed };
  }
}
