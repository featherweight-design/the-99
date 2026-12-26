import { and, desc, eq, isNull, lt, ne, sql } from "drizzle-orm";

import { db } from "../../db";
import { decks, guidedBuilds } from "../../db/schema";
import { isUniqueViolation } from "../db-error";
import { AllowanceSpentError, reserveModelCall, settleModelCall, type Billed } from "../model/allowance";
import { UPGRADE_REAP_MS } from "../precons/upgrade/constants";
import type { StoredPair, UpgradeDrop } from "../precons/upgrade/validate";
import { recordLate, RunSupersededError } from "../tuning/run-store";
import { applyGuidedDraftIn, applyGuidedPairsIn } from "./apply";
import { GUIDED_UNITS, type PoolMode } from "./constants";
import type { DraftApplied, DraftCard, StartRow } from "./draft";
import type { HeldBuys } from "./held-buys";
import type { BuiltPart, RunPlan } from "./ready";
import type { GuidedFacts, ReadyRole, ReadyStrategy, ReadyTheme } from "./ready-v2";
import { GUIDED_STAGES, type GuidedStage, type StageFacts } from "./stages";
import { reportSurvived } from "../sentry/survived";
import type { RunStrategy } from "../commander-strategies/types";

/**
 * Guided build's writes and reads. SERVER-ONLY: it imports the database. The shape is Upgrade this precon's store
 * (`precons/upgrade/store.ts`), keyed on a DECK: the credits are reserved with the pending row in one transaction
 * committed before any network call, every outcome write is guarded on `status = 'pending'`, and the credits settle in the
 * outcome's own transaction. A run reserves `GUIDED_UNITS` whole; a refund returns all of them.
 */

export type GuidedHandle = { runId: string; callId: string };

export type GuidedParams = {
  strategy: { key: string; label: string };
  bracketTarget: number;
  poolMode: PoolMode;
  poolCapCents: number | null;
  budgetCents: number | null;
  /** Oracle ids the player kept (G5). */
  kept: readonly string[];
  /** The player's words, card tags kept in the `[[id|name]]` form with catalog names; null when none. */
  direction: string | null;
  /** Guided build v2: a run that drafts the deck, and the deck as it read it at its start (`guided/draft.ts`). Absent: a swaps run. */
  draft?: { startDeck: StartRow[] };
  /** Credits the run reserves: `GUIDED_UNITS` unless the caller says otherwise (guided v2 drafts for `GUIDED_V2_UNITS`). */
  units?: number;
  /** The commander strategies the run follows, stored as given: a retry sends them again. */
  strategies?: readonly RunStrategy[];
};

export type StartedGuided =
  | ({ kind: "started" } & GuidedHandle)
  | { kind: "allowance" } | { kind: "ownerShare" } | { kind: "paused" } | { kind: "in_flight" } | { kind: "current" } | { kind: "notFound" };

class AlreadyCurrentError extends Error {}
class InFlightError extends Error {}
class DeckNotFoundError extends Error {}

/**
 * The refusals a start would reach before it reserves anything, read without the lock: a run already pending on the deck, or a
 * current done one. The caller asks this BEFORE the note call, so a refused or repeated press makes no paid call. Advisory only:
 * `startGuided` re-reads under the lock and stays the authority (a race past this read costs one unbilled note call at worst).
 */
export async function guidedStartBlocked(userId: string, deckId: string): Promise<"in_flight" | "current" | null> {
  const { rows: [seen] } = await db.execute<{ pending: boolean; current: boolean }>(sql`
    select
      exists (select 1 from guided_builds g where g.deck_id = ${deckId} and g.user_id = ${userId} and g.status = 'pending') as pending,
      exists (select 1 from guided_builds g where g.deck_id = ${deckId} and g.user_id = ${userId} and g.status = 'done' and not g.refunded) as current`);
  return seen?.pending ? "in_flight" : seen?.current ? "current" : null;
}

/**
 * ONE transaction: reserve the run's credits and insert the pending row. Starts for one deck are SERIALIZED by an advisory lock,
 * and inside it the press is re-checked: a pending run is `in_flight`, a run already done that kept its charge is `current`
 * (a second press that lost the race to a first that has since finished; nothing is reserved). The partial unique index on
 * `(deck_id) where status = 'pending'` stays as the floor under the lock. The caller reaps a dead pending run first (`reapGuided`), or it reads as in flight. The deck must be the reader's own: the id is never
 * trusted, and another reader's deck reads as `notFound`.
 */
export async function startGuided(userId: string, deckId: string, params: GuidedParams, model: string, now = new Date()): Promise<StartedGuided> {
  try {
    const handle = await db.transaction(async (tx): Promise<GuidedHandle> => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`guided_build:${userId}:${deckId}`}))`);
      const { rows: [seen] } = await tx.execute<{ owned: boolean; pending: boolean; current: boolean }>(sql`
        select
          exists (select 1 from decks d where d.id = ${deckId} and d.user_id = ${userId}) as owned,
          exists (select 1 from guided_builds g where g.deck_id = ${deckId} and g.status = 'pending') as pending,
          exists (select 1 from guided_builds g where g.deck_id = ${deckId} and g.status = 'done' and not g.refunded) as current`);
      if (!seen?.owned) throw new DeckNotFoundError();
      if (seen.pending) throw new InFlightError();
      if (seen.current) throw new AlreadyCurrentError();
      const unit = await reserveModelCall(tx, userId, "guided_build", model, now, "player", params.units ?? GUIDED_UNITS);
      if ("refused" in unit) throw new AllowanceSpentError(unit.refused);
      const [row] = await tx.insert(guidedBuilds).values({
        userId, deckId, strategyKey: params.strategy.key, strategyLabel: params.strategy.label, bracketTarget: params.bracketTarget,
        poolMode: params.poolMode, poolCapCents: params.poolCapCents, budgetCents: params.budgetCents, kept: [...params.kept], direction: params.direction,
        ...(params.draft ? { kind: "draft", startDeck: params.draft.startDeck } : {}),
        ...(params.strategies?.length ? { strategies: [...params.strategies] } : {}),
        status: "pending", modelCallId: unit.id, model, createdAt: now,
      }).returning({ id: guidedBuilds.id });
      return { runId: row.id, callId: unit.id };
    });
    return { kind: "started", ...handle };
  } catch (err) {
    if (err instanceof AllowanceSpentError) return { kind: err.refused };
    if (err instanceof DeckNotFoundError) return { kind: "notFound" };
    if (err instanceof AlreadyCurrentError) return { kind: "current" };
    if (err instanceof InFlightError || isUniqueViolation(err)) return { kind: "in_flight" };
    throw err;
  }
}

export type GuidedOutcomeWrite =
  | { status: "done"; pairs: StoredPair[]; drops: UpgradeDrop[]; buyTotalCents: number; bracketBefore: number | null; bracketAfter: number | null; calls: 1 | 2; refunded: boolean; errorClass?: string; plan?: string[] | null;
    /** A draft run's whole body (`kind = 'draft'`): applied in place of `pairs`, which it sends empty. */
    draft?: DraftCard[];
    /** A draft run's checked facts (Ready's What we weighed) and the themes it built toward, lead first. */
    facts?: GuidedFacts | null; themes?: ReadyTheme[] | null }
  | { status: "failed"; errorClass: string };

/**
 * The outcome and the credits in one transaction: spent for a run that reached the minimum, refunded otherwise (a failed call,
 * or a short answer: `upgradeChargeFor` decides, the caller passes the result as `refunded`). False when the row was no longer
 * pending (reaped), in which case only the usage is recorded.
 */
export async function finishGuided(handle: GuidedHandle, write: GuidedOutcomeWrite, billed?: Billed | readonly Billed[], now = new Date()): Promise<boolean> {
  let wantRefund = write.status === "failed" ? true : write.refunded;
  try {
    await db.transaction(async (tx) => {
      const written = await tx.update(guidedBuilds)
        .set(write.status === "done"
          ? {
            status: "done", refunded: wantRefund, pairs: write.pairs, drops: write.drops, buyTotalCents: write.buyTotalCents,
            bracketBefore: write.bracketBefore, bracketAfter: write.bracketAfter, calls: write.calls, errorClass: write.errorClass ?? null, finishedAt: now,
            plan: write.plan ?? null, ...(write.facts ? { facts: write.facts } : {}), ...(write.themes ? { themes: write.themes } : {}),
          }
          : { status: "failed", errorClass: write.errorClass, refunded: wantRefund, finishedAt: now })
        .where(and(eq(guidedBuilds.id, handle.runId), eq(guidedBuilds.status, "pending")))
        .returning({
          id: guidedBuilds.id, userId: guidedBuilds.userId, deckId: guidedBuilds.deckId, strategyLabel: guidedBuilds.strategyLabel,
          kind: guidedBuilds.kind, startDeck: guidedBuilds.startDeck, kept: guidedBuilds.kept,
        });
      if (written.length === 0) throw new RunSupersededError();
      const run = written[0];
      if (write.status === "done" && run.kind === "draft") {
        // A draft lands by the draft rule (`guided/draft.ts`): the player's edits during the wait stand. A draft run never takes
        // pairs. One that could place nothing (no draft came back, or the player kept or locked every app card meanwhile)
        // leaves the deck as it was, and the run is refunded.
        const draft = write.draft ?? [];
        const applied = draft.length > 0 ? await applyGuidedDraftIn(tx, run.userId, run.deckId, { start: run.startDeck ?? [], draft, kept: run.kept }, run.strategyLabel) : null;
        if (!applied || applied.added === 0) wantRefund = true;
        await tx.update(guidedBuilds).set({ draft: draft.length > 0 ? draft : null, draftApplied: applied, refunded: wantRefund }).where(eq(guidedBuilds.id, handle.runId));
      } else if (write.status === "done") {
        // A done run's swaps land on the deck with its outcome (a short run's found cards stay, G6); a failed run changes nothing.
        await applyGuidedPairsIn(tx, run.userId, run.deckId, write.pairs, run.strategyLabel);
      }
      const settled = await settleModelCall(tx, handle.callId, wantRefund ? "refunded" : "spent", billed, now, wantRefund ? (write.status === "failed" ? "failed" : "nothing_valid") : null);
      // A spend the ledger turned into a refund (`late_success`: the reservation outlived its window) is not a kept charge, so the row says so.
      if (!wantRefund && settled === "refunded") await tx.update(guidedBuilds).set({ refunded: true }).where(eq(guidedBuilds.id, handle.runId));
    });
  } catch (err) {
    if (err instanceof RunSupersededError) {
      await db.transaction((tx) => recordLate(tx, handle.callId, billed));
      return false;
    }
    throw err;
  }
  return true;
}

/**
 * Guided v2's wait: the step a draft run is on, and what the steps it finished found, merged into what the row holds. Guarded on
 * `pending`, so a reaped or finished run is never written back to a step. Best effort: the wait is a help, so a failed write is
 * logged and the run goes on.
 */
export async function setGuidedStage(handle: GuidedHandle, stage: GuidedStage, found: StageFacts = {}): Promise<void> {
  try {
    await db.update(guidedBuilds)
      .set({ stage, stageFacts: sql`coalesce(${guidedBuilds.stageFacts}, '{}'::jsonb) || ${JSON.stringify(found)}::jsonb` })
      .where(and(eq(guidedBuilds.id, handle.runId), eq(guidedBuilds.status, "pending")));
  } catch (err) {
    reportSurvived("guided.stage-write", err);
    console.warn("guided stage not written", err);
  }
}

/** Fails and refunds a pending run older than `UPGRADE_REAP_MS` for this reader's deck, so a dead process cannot block every later press. */
export async function reapGuided(userId: string, deckId: string, now = new Date()): Promise<number> {
  const cutoff = new Date(now.getTime() - UPGRADE_REAP_MS);
  return db.transaction(async (tx) => {
    const reaped = await tx.update(guidedBuilds)
      .set({ status: "failed", errorClass: "interrupted", refunded: true, finishedAt: now })
      .where(and(eq(guidedBuilds.userId, userId), eq(guidedBuilds.deckId, deckId), eq(guidedBuilds.status, "pending"), lt(guidedBuilds.createdAt, cutoff)))
      .returning({ callId: guidedBuilds.modelCallId });
    for (const r of reaped) await settleModelCall(tx, r.callId, "refunded", undefined, now, "reaped");
    return reaped.length;
  });
}

/** What a deck shows of its run (G6): running while pending; a done run that kept its charge is `done`, one that was refunded for falling short is `short`. */
export type GuidedState = {
  id: string;
  /** 'swaps' (cut/add pairs over the fill) or 'draft' (guided build v2: the run drafted the deck). */
  kind: "swaps" | "draft";
  /** A draft run's landing (`guided/draft.ts`); null on a swaps run or while it runs. */
  draftApplied: DraftApplied | null;
  /** Guided v2 (addendum-guided-wait G3, proposal): when the player first opened the result; until then it owns the deck's page. */
  readySeenAt?: Date | null;
  state: "running" | "done" | "short" | "failed";
  strategyKey: string;
  strategyLabel: string;
  createdAt: Date;
  pairs: StoredPair[];
  buyTotalCents: number | null;
  bracketBefore: number | null;
  bracketAfter: number | null;
  bracketTarget: number;
  poolMode: PoolMode;
  /** The budget a `budget` run was given, in cents: what a retry sends again. */
  budgetCents: number | null;
  kept: string[];
  /** The words the run was given (tags in the wire form), what a retry sends again; null when none. */
  direction: string | null;
  errorClass: string | null;
  /** Held copies L3: the finished run's buys another deck holds (`heldBuysOf`), read beside the run, never stored. Absent
   *  or null: none, or the read failed. */
  heldBuys?: HeldBuys | null;
  /** Guided polish B6: the deck's parts by source (`readGuidedReady`), read beside a finished run, never stored. Absent or null: not drawn. */
  built?: BuiltPart[] | null;
  /** Guided polish B5: the run's game plan with its cards resolved. Absent or null: the reply had none, or the read failed. */
  plan?: RunPlan | null;
  /** Guided build v2: what the whole deck still has to buy, read live as Shopping reads it (`loadShoppingRollup`), never stored.
   *  Read for a finished draft run only. Absent or null: not read, or the read failed. */
  toBuy?: { copies: number; cents: number; pricedCopies: number } | null;
  /** Guided v2's wait (addendum-guided-wait): the step the draft run is on, written as each starts, and what the finished ones
   *  found. Absent or null on a swaps run, or before the first step: the wait draws the shipped two rows. */
  stage?: GuidedStage | null;
  stageFacts?: StageFacts | null;
  /** Guided v2 Ready (addendum-ready-trust): the themes a draft run built toward (lead first), what code checked on the draft, and
   *  the draft's cards by role. Absent or null on a swaps run, an older run, or a failed read: Ready draws the v1 sections. */
  themes?: ReadyTheme[] | null;
  /** The commander strategies a draft run follows, whole deck first; null when none. */
  strategies?: RunStrategy[] | null;
  /** Those strategies as Ready draws them, read beside a finished run: which of their cards the deck holds. */
  readyStrategies?: ReadyStrategy[] | null;
  facts?: GuidedFacts | null;
  roles?: ReadyRole[] | null;
  /** The commander's short name, for the weighed row's head. */
  commanderName?: string | null;
};

/**
 * The reader's own deck's newest run, or null when it has none (or the deck is not theirs): the state is DERIVED from that
 * one row, never a column on `decks`. The caller reaps first (`reapGuided`), or a dead run reads as running.
 */
export async function readGuidedState(userId: string, deckId: string): Promise<GuidedState | null> {
  const [r] = await db.select({
    id: guidedBuilds.id, status: guidedBuilds.status, refunded: guidedBuilds.refunded, strategyKey: guidedBuilds.strategyKey,
    strategyLabel: guidedBuilds.strategyLabel, createdAt: guidedBuilds.createdAt, pairs: guidedBuilds.pairs, buyTotalCents: guidedBuilds.buyTotalCents,
    bracketBefore: guidedBuilds.bracketBefore, bracketAfter: guidedBuilds.bracketAfter, bracketTarget: guidedBuilds.bracketTarget,
    poolMode: guidedBuilds.poolMode, budgetCents: guidedBuilds.budgetCents, kept: guidedBuilds.kept, direction: guidedBuilds.direction, errorClass: guidedBuilds.errorClass,
    kind: guidedBuilds.kind, draftApplied: guidedBuilds.draftApplied, stage: guidedBuilds.stage, stageFacts: guidedBuilds.stageFacts,
    themes: guidedBuilds.themes, strategies: guidedBuilds.strategies, facts: guidedBuilds.facts, readySeenAt: guidedBuilds.readySeenAt,
  })
    .from(guidedBuilds)
    .innerJoin(decks, eq(decks.id, guidedBuilds.deckId))
    .where(and(eq(guidedBuilds.deckId, deckId), eq(guidedBuilds.userId, userId), eq(decks.userId, userId)))
    .orderBy(desc(guidedBuilds.createdAt))
    .limit(1);
  if (!r) return null;
  const state = r.status === "pending" ? "running" : r.status === "failed" ? "failed" : r.refunded ? "short" : "done";
  return {
    id: r.id, kind: r.kind === "draft" ? "draft" : "swaps", draftApplied: r.draftApplied ?? null, state, strategyKey: r.strategyKey, strategyLabel: r.strategyLabel, createdAt: new Date(r.createdAt),
    pairs: r.pairs.map((p) => ({ ...p, cutReason: p.cutReason ?? null })), buyTotalCents: r.buyTotalCents,
    bracketBefore: r.bracketBefore, bracketAfter: r.bracketAfter, bracketTarget: r.bracketTarget, poolMode: r.poolMode as PoolMode, budgetCents: r.budgetCents,
    kept: r.kept, direction: r.direction, errorClass: r.errorClass,
    ...(r.kind === "draft" ? {
      stage: isStage(r.stage) ? r.stage : null, stageFacts: r.stageFacts ?? null, themes: r.themes ?? null, strategies: r.strategies ?? null, facts: r.facts ?? null,
      readySeenAt: r.readySeenAt ? new Date(r.readySeenAt) : null,
    } : {}),
  };
}

/**
 * Guided v2 (addendum-guided-wait G3): the player opened a finished draft run's result, so the deck's page opens on the deck from now
 * on. The reader's own run only, finished only, and only once (a second press, or a second tab, changes nothing). Apart so a test can
 * render its SQL.
 */
export function markGuidedSeenWrite(userId: string, runId: string) {
  return db.update(guidedBuilds)
    .set({ readySeenAt: sql`now()` })
    .where(and(eq(guidedBuilds.id, runId), eq(guidedBuilds.userId, userId), eq(guidedBuilds.kind, "draft"), ne(guidedBuilds.status, "pending"), isNull(guidedBuilds.readySeenAt)));
}

const isStage = (v: string | null): v is GuidedStage => v === "saving" || GUIDED_STAGES.some((s) => s === v);
