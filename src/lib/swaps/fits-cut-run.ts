import { eq, sql } from "drizzle-orm";
import { after } from "next/server";

import { db } from "../../db";
import { cards } from "../../db/schema";
import { chainArt } from "../cards/chain-art";
import { DECK_TOTAL } from "../decks/deck-size";
import type { Billed } from "../model/allowance";
import type { IncomingCard } from "../tuning/cuts-prompt";
import { CUTS_MODEL } from "../tuning/limits";
import { reportSurvived } from "../sentry/survived";
import type { Store } from "../stores/rows";
import { readFitsCut, stubFitsCut, type FitsCut } from "./fits-cut";
import { claimFitsCut, markCutStep, readIncludedCut, settleFitsCut } from "./fits-cut-store";
import { loadBasicCuts } from "./fits-read-basics";
import { deckSizeSql } from "./fits";
import { CUT_STEPS, type CutStep } from "./cut-steps";
import { fitsCutView, type FitsCutView } from "./fits-read-state";
import { fitsReadLive, fitsStubDelayMs, fitsStubMode, STUB_MODEL } from "./fits-read-stub";

/**
 * The included cut's press and its poll. SERVER-ONLY; the actions (`fits-read-actions.ts`) re-apply the session and the id shapes.
 * The press returns once the cut is claimed and the work runs after the response, so it never holds the player's next press, and
 * the cut is there on return whether or not they stayed.
 */

export type FitsCutAnswer = {
  cut: FitsCutView | null;
  /** The cut card's name and hover art, once found. */
  card: { name: string; imageUri: string | null } | null;
};

/** The deck as it stands now, or null when it is not the reader's, holds the card, or has room for it (under 100 cards). */
export async function deckForCut(userId: string, deckId: string, oracleId: string): Promise<{ id: string; commander_oracle_id: string; partner_oracle_id: string | null } | null> {
  const { rows: [d] } = await db.execute<{ id: string; commander_oracle_id: string; partner_oracle_id: string | null; size: number; holds: boolean }>(sql`
    select d.id, d.commander_oracle_id, d.partner_oracle_id, ${deckSizeSql()} as size,
      (d.commander_oracle_id = ${oracleId}::uuid or d.partner_oracle_id is not distinct from ${oracleId}::uuid
        or exists (select 1 from deck_cards dc where dc.deck_id = d.id and dc.oracle_id = ${oracleId}::uuid)) as holds
    from decks d where d.id = ${deckId}::uuid and d.user_id = ${userId}`);
  return d && !d.holds && Number(d.size) >= DECK_TOTAL ? { id: d.id, commander_oracle_id: d.commander_oracle_id, partner_oracle_id: d.partner_oracle_id } : null;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function findCut(ask: { deck: NonNullable<Awaited<ReturnType<typeof deckForCut>>>; userId: string; oracleId: string; env: NodeJS.ProcessEnv; live: boolean; billed: Billed[]; onStep: (step: CutStep) => void }): Promise<FitsCut> {
  const { deck, userId, oracleId, env, live, billed, onStep } = ask;
  const [c] = await db.select({ name: cards.name, typeLine: cards.typeLine, text: cards.oracleText, mv: cards.cmc }).from(cards).where(eq(cards.oracleId, oracleId));
  if (!c) return { cut: null, error: "noneMayGo", billed };
  const card: IncomingCard = { name: c.name, typeLine: c.typeLine, mv: Number(c.mv), text: c.text ?? "" };
  const spareBasics = (await loadBasicCuts([deck], card.typeLine)).get(deck.id) ?? [];
  if (live) return readFitsCut({ deckId: deck.id, userId, env, card, spareBasics, billed, onStep });
  for (const step of CUT_STEPS.slice(1)) {
    await sleep(fitsStubDelayMs() / 2);
    onStep(step);
  }
  return fitsStubMode() === "cutFailed" ? { cut: null, error: "upstream_busy", billed } : stubFitsCut({ deckId: deck.id, userId, env, card, spareBasics });
}

/** Asks for the read's included cut from one of its decks. `refused`: this read or deck cannot have it, and the view reads again. */
export async function pressFitsCut(userId: string, readId: string, deckId: string, env: NodeJS.ProcessEnv, store: Store | Promise<Store>): Promise<FitsCutAnswer | "refused"> {
  const read = await readIncludedCut(userId, readId);
  const deck = read ? await deckForCut(userId, deckId, read.oracleId) : null;
  if (!read || !deck) return "refused";
  const live = fitsReadLive();
  const now = new Date();
  const claimed = await claimFitsCut(userId, readId, deckId, live ? CUTS_MODEL : STUB_MODEL, now);
  if (claimed.kind === "refused") return "refused";
  if (claimed.kind === "closed") return { cut: { deckId, state: "failed" }, card: null };
  if (claimed.kind === "as_is") return answer(userId, claimed.cut.status === "failed" ? { deckId, state: "failed" } : fitsCutView(claimed.cut, now), store);
  after(async () => {
    const billed: Billed[] = [];
    // A step that could not be written costs the view its place in the wait, and the cut nothing.
    const onStep = (step: CutStep) => void markCutStep(claimed, step).catch((error) => reportSurvived("fits-cut.step", error));
    try {
      const { cut, error } = await findCut({ deck, userId, oracleId: read.oracleId, env, live, billed, onStep });
      if (!cut) console.warn(`[fits-cut] ${readId} found none: ${error ?? "unknown"}`);
      await settleFitsCut(claimed, cut, billed);
    } catch (err) {
      reportSurvived("fits-cut.run", err);
      await settleFitsCut(claimed, null, billed).catch((error) => reportSurvived("fits-cut.settle", error));
    }
  });
  return { cut: { deckId, state: "finding", step: "reading" }, card: null };
}

/** Where the read's included cut stands. Free, never a call. */
export async function pollFitsCut(userId: string, readId: string, store: Store | Promise<Store>): Promise<FitsCutAnswer | null> {
  const read = await readIncludedCut(userId, readId);
  return read ? answer(userId, fitsCutView(read.cut, new Date()), store) : null;
}

async function answer(userId: string, cut: FitsCutView | null, store: Store | Promise<Store>): Promise<FitsCutAnswer> {
  if (cut?.state !== "found") return { cut, card: null };
  const [[row], owned] = await Promise.all([
    db.select({ name: cards.name, imageUri: cards.imageUri }).from(cards).where(eq(cards.oracleId, cut.oracleId)),
    chainArt(userId, null, [cut.oracleId], store),
  ]);
  return { cut, card: row ? { name: row.name, imageUri: owned.get(cut.oracleId) ?? row.imageUri ?? null } : null };
}
