import { and, eq, inArray } from "drizzle-orm";

import { db } from "../../../db";
import { cards, decks, guidedBuilds } from "../../../db/schema";
import { shortCommanderName } from "../../copy/decks-builder";
import type { DraftCard, StartRow } from "../draft";
import type { ReadyRole } from "../ready-v2";

/**
 * Guided v2 Ready's "What's in the 99" (addendum-ready-trust R3): the run's drafted cards by role, each with its one-line reason,
 * whether the player kept it, and whether it is a buy. SERVER-ONLY. Read from the run's own stored draft, never the deck as it is
 * now: Ready says what the run built. Lands are Ready's own tile (the facts' count), so they are left out here.
 */
export function rolesOf(draft: readonly DraftCard[], names: ReadonlyMap<string, string>, mine: ReadonlySet<string>): ReadyRole[] {
  const by = new Map<string, ReadyRole["cards"]>();
  for (const d of draft) {
    if (d.land) continue;
    const name = names.get(d.oracleId);
    if (!name) continue;
    const role = d.role ?? "utility";
    if (!by.has(role)) by.set(role, []);
    by.get(role)!.push({ name, reason: d.reason, kept: mine.has(d.oracleId), buy: d.buy === true });
  }
  return [...by].map(([role, list]) => ({ role, cards: list }));
}

/** The run's roles and the commander's short name (the weighed row's head); nulls when the run is not the reader's or holds no draft. */
export async function readDraftReady(userId: string, deckId: string, runId: string): Promise<{ roles: ReadyRole[] | null; commanderName: string | null }> {
  const [run] = await db.select({ draft: guidedBuilds.draft, kept: guidedBuilds.kept, startDeck: guidedBuilds.startDeck, commander: decks.commanderOracleId, partner: decks.partnerOracleId })
    .from(guidedBuilds).innerJoin(decks, eq(decks.id, guidedBuilds.deckId))
    .where(and(eq(guidedBuilds.id, runId), eq(guidedBuilds.deckId, deckId), eq(guidedBuilds.userId, userId), eq(decks.userId, userId))).limit(1);
  if (!run) return { roles: null, commanderName: null };
  const heads = [run.commander, ...(run.partner ? [run.partner] : [])];
  const draft = run.draft ?? [];
  const ids = [...new Set([...heads, ...draft.map((d) => d.oracleId)])];
  const rows = ids.length === 0 ? [] : await db.select({ oracleId: cards.oracleId, name: cards.name }).from(cards).where(inArray(cards.oracleId, ids));
  const names = new Map(rows.map((r) => [r.oracleId, r.name]));
  // The player's own rows (not the fill's) and the ones they kept stay whatever the draft said: Ready marks them "stays in".
  const mine = new Set([...run.kept, ...(run.startDeck ?? []).filter((r: StartRow) => !r.auto).map((r) => r.oracleId)]);
  const commanderName = heads.map((h) => names.get(h)).filter((n): n is string => !!n).map(shortCommanderName).join(" and ") || null;
  return { roles: draft.length > 0 ? rolesOf(draft, names, mine) : null, commanderName };
}
