import { and, asc, eq, inArray, isNotNull } from "drizzle-orm";
import { db } from "../../../db";
import { deckSuggestionItems, deckSuggestionRuns } from "../../../db/schema";
import { slotDeck } from "../../bracket/slot";
import { swapped } from "../../decks/tuning-read";
import { loadBracketGateFacts } from "../../intake/fill-facts";
import { permitsOf } from "../../intake/fill-gate";
import { loadDeckProfileFromHead, loadProfileHead, type ProfileHead } from "../../profile/load";
import type { Bracket } from "../../profile/types";
import { aimDrops, type BracketAim, type BracketChoice } from "./bracket-aim";
import { setMove, type MoveLine, type SetMove } from "./set-move";

/**
 * The brackets the deck would permit with a whole picked set applied (plan PR 7, follow-up b). The results bar claims an
 * outcome from each line's own flag only while the set holds one line a side (`bracketOutcome`): past that, or when a Keep
 * pick leaves the bracket on its own (`needsSetRead`), lines add up in ways no single flag shows. This read builds the REAL profile of the list with every picked line swapped, by the same
 * loader and verdict as the per-line flag (`withBracketAfter`, `slotDeck`), so the bar and the Analysis tab agree.
 *
 * On a Keep run whose set leaves the bracket kept, `move` says where it goes, which pick does it and which open lines would
 * hold it (`setMove`): one more read of the bracket facts, made only then.
 *
 * Null when the run is not the reader's v2 run, or a named line is not one of its lines on that side. Writes nothing.
 */
export async function readSetPermits(args: {
  runId: string; addIds: readonly string[]; cutIds: readonly string[]; userId: string; env: NodeJS.ProcessEnv;
}): Promise<{ permits: Bracket[]; move: SetMove | null } | null> {
  const { runId, addIds, cutIds, userId, env } = args;
  const [run] = await db.select({
    deckId: deckSuggestionRuns.deckId, choice: deckSuggestionRuns.bracketChoice, target: deckSuggestionRuns.bracketTarget, low: deckSuggestionRuns.bracketLow,
  }).from(deckSuggestionRuns)
    .where(and(eq(deckSuggestionRuns.id, runId), eq(deckSuggestionRuns.userId, userId), isNotNull(deckSuggestionRuns.requestedCount)));
  if (!run?.deckId) return null;
  const named = [...addIds, ...cutIds];
  const rows = named.length === 0 ? [] : await db.select({
    id: deckSuggestionItems.id, addOracleId: deckSuggestionItems.addOracleId, cutOracleId: deckSuggestionItems.cutOracleId,
  }).from(deckSuggestionItems).where(and(eq(deckSuggestionItems.runId, runId), inArray(deckSuggestionItems.id, named)));
  const lines = setLines(rows, addIds, cutIds);
  if (!lines) return null;
  // One repeatable-read snapshot: the commander columns and the card list read apart could mix two states.
  const head = await loadProfileHead(run.deckId, userId);
  if (!head) return null;
  const cards = lines.reduce((list, l) => swapped(list, l), head.cards);
  const after = await loadDeckProfileFromHead({ ...head, cards }, env);
  const permits = slotDeck(after, (head.declaredBracket as Bracket | null) ?? null).permits;
  const aim: BracketAim | null = run.choice === null || run.target === null ? null
    : { choice: run.choice as BracketChoice, target: run.target, ...(run.low !== null ? { low: run.low } : {}) };
  // Only a Keep set that left its bracket has anything to explain.
  if (aim?.choice !== "keep" || !aimDrops(aim, "add", permits)) return { permits, move: null };
  return { permits, move: await readMove(runId, head, aim, permits, lines) };
}

/** `setMove` over the run's pending lines the deck can still make: an addition not in the list, a cut still in it. */
async function readMove(runId: string, head: ProfileHead, aim: BracketAim, after: readonly Bracket[], picked: readonly ItemRow[]): Promise<SetMove | null> {
  const rows = await db.select({
    id: deckSuggestionItems.id, addOracleId: deckSuggestionItems.addOracleId, cutOracleId: deckSuggestionItems.cutOracleId,
  }).from(deckSuggestionItems)
    .where(and(eq(deckSuggestionItems.runId, runId), eq(deckSuggestionItems.verdict, "pending")))
    .orderBy(asc(deckSuggestionItems.position));
  const inDeck = new Set(head.cards.map((c) => c.oracleId));
  const open = rows.flatMap(moveLine).filter((l) => (l.side === "add") !== inDeck.has(l.oracleId));
  const commanders = [head.commanderOracleId, head.partnerOracleId].filter((id): id is string => id !== null);
  const pickedLines = picked.flatMap(moveLine);
  const facts = await loadBracketGateFacts([...new Set([...commanders, ...inDeck, ...[...open, ...pickedLines].map((l) => l.oracleId)])]);
  return setMove({
    aim, after, picked: pickedLines, open,
    permitsWith: (made) => {
      const list = made.reduce((cards, l) => swapped(cards, {
        addOracleId: l.side === "add" ? l.oracleId : null, cutOracleId: l.side === "cut" ? l.oracleId : null,
      }), head.cards);
      return permitsOf(commanders, [...commanders, ...list.map((c) => c.oracleId)], facts);
    },
  });
}

/** A v2 row names one side only. */
function moveLine(r: ItemRow): MoveLine[] {
  if (r.addOracleId !== null) return [{ id: r.id, side: "add", oracleId: r.addOracleId }];
  return r.cutOracleId !== null ? [{ id: r.id, side: "cut", oracleId: r.cutOracleId }] : [];
}

type ItemRow = { id: string; addOracleId: string | null; cutOracleId: string | null };

/** The named lines in the order named, each on the side it was named for; null when any is missing or on the other side. Pure. */
export function setLines(rows: readonly ItemRow[], addIds: readonly string[], cutIds: readonly string[]): ItemRow[] | null {
  const byId = new Map(rows.map((r) => [r.id.toLowerCase(), r]));
  const out: ItemRow[] = [];
  for (const [ids, side] of [[addIds, "add"], [cutIds, "cut"]] as const) {
    for (const id of ids) {
      const r = byId.get(id.toLowerCase());
      const onSide = side === "add" ? r?.addOracleId != null && r.cutOracleId === null : r?.cutOracleId != null && r.addOracleId === null;
      if (!r || !onSide) return null;
      out.push(r);
    }
  }
  return new Set(out.map((r) => r.id)).size === out.length ? out : null;
}
