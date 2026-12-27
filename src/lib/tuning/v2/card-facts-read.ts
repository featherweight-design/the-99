import { and, eq, inArray, notInArray, sql } from "drizzle-orm";

import { db } from "../../../db";
import { cards } from "../../../db/schema";
import type { Store } from "../../stores/rows";
import { readResolvedRows } from "../answer";
import { listedText } from "../card-facts";
import type { EvidencePack } from "../evidence";
import type { BracketAim } from "./bracket-aim";

/**
 * What the catalog says about the cards a v2 run's evidence names (prompt v17, run 77eea9f4): which are Game Changers, and
 * the deck's own rules text. Without them the model cut Nadier's Nightblade from a Food deck for doing nothing with
 * tokens, and offered a banned card for "another Game Changer".
 */
export type RunCardFacts = ReadonlyMap<string, { text?: string; typeLine?: string; mv?: number; gameChanger: boolean }>;

type Changer = NonNullable<EvidencePack["gameChangers"]>[number];

/** A request that asks about Game Changers by name. */
export const asksGameChangers = (request: string): boolean => /\bgame[\s-]*changers?\b/i.test(request);

/** The pack with each deck card's and staple's rules text, and the Game Changers marked in the decklist, the staples and the owned
 *  lists. A card with no facts read is left as it was. Pure. */
export function withCardFacts(pack: EvidencePack, facts: RunCardFacts, gameChangers: readonly Changer[] | null): EvidencePack {
  const mark = <T extends { oracleId: string }>(c: T): T => (facts.get(c.oracleId)?.gameChanger ? { ...c, gameChanger: true } : c);
  return {
    ...pack,
    cards: pack.cards.map((c) => {
      const { text, mv } = facts.get(c.oracleId) ?? {};
      return { ...mark(c), ...(text === undefined ? {} : { text }), ...(mv === undefined ? {} : { mv }) };
    }),
    staples: pack.staples.map((s) => {
      const { typeLine, text } = facts.get(s.oracleId) ?? {};
      return { ...mark(s), ...(typeLine === undefined ? {} : { typeLine }), ...(text === undefined ? {} : { text }) };
    }),
    ...(pack.ownedCandidates ? { ownedCandidates: pack.ownedCandidates.map(mark) } : {}),
    ...(pack.ownedByJob ? { ownedByJob: pack.ownedByJob.map(mark) } : {}),
    ...(pack.maybe ? { maybe: pack.maybe.map(mark) } : {}),
    ...(pack.ownedOffIndex ? { ownedOffIndex: pack.ownedOffIndex.map(mark) } : {}),
    ...(gameChangers && gameChangers.length > 0 ? { gameChangers: [...gameChangers] } : {}),
  };
}

/** Whether an aim leaves room for Game Changers at all, and for the fast mana ones, which bracket 3 bars (Dec 14, 2026). */
export function changersAllowed(aim: BracketAim | null): { any: boolean; fastMana: boolean } {
  const top = aim === null || aim.choice === "up" ? 5 : aim.target;
  return { any: top >= 3, fastMana: top >= 4 };
}

/**
 * The legal Game Changers the deck could take, each with its rules text, when the request asks about them; null for any other request, so no
 * other run is nudged toward one, and on an owned-only run, whose additions come from its owned lists (marked there). Held
 * to what the validator would keep: the price cap, the chosen sets and the bracket aimed at.
 */
async function readChangers(pack: EvidencePack, run: FactsRun): Promise<Changer[] | null> {
  const allowed = changersAllowed(run.aim);
  if (!asksGameChangers(run.request) || pack.limits.ownedOnly || !allowed.any) return null;
  const rows = await db.select({ name: cards.name, typeLine: cards.typeLine, oracleText: cards.oracleText, category: cards.gameChangerCategory }).from(cards).where(and(
    eq(cards.gameChanger, true), eq(cards.commanderLegal, true), notInArray(cards.oracleId, pack.cards.map((c) => c.oracleId)),
    sql`${cards.colorIdentity} <@ ${sql.param([...pack.colorIdentity])}::text[]`,
  )).orderBy(cards.name);
  const changers = rows.filter((r) => allowed.fastMana || r.category !== "fastmana")
    .map((r) => ({ name: r.name, typeLine: r.typeLine, ...listedText(r.oracleText) }));
  const { capCents, sets } = pack.limits;
  if (capCents === null && sets.length === 0) return changers;
  const priced = new Map((await readResolvedRows({ ...run, limits: pack.limits, names: changers.map((c) => c.name) })).map((r) => [r.name, r]));
  return changers.filter((c) => {
    const r = priced.get(c.name);
    return r !== undefined && r.printedInSelectedSets && (capCents === null || r.priceCents === null || r.priceCents <= capCents);
  });
}

type FactsRun = { request: string; aim: BracketAim | null; userId: string; deckId: string; store: Store };

/** Reads the facts for a pack and applies them. */
export async function readCardFacts(pack: EvidencePack, run: FactsRun): Promise<EvidencePack> {
  const ids = [...new Set([pack.cards, pack.staples, pack.ownedCandidates ?? [], pack.ownedByJob ?? [], pack.maybe ?? [], pack.ownedOffIndex ?? []].flatMap((l) => l.map((c) => c.oracleId)))];
  const [rows, changers] = await Promise.all([
    db.select({ oracleId: cards.oracleId, typeLine: cards.typeLine, oracleText: cards.oracleText, mv: cards.cmc, gameChanger: cards.gameChanger }).from(cards).where(inArray(cards.oracleId, ids)),
    readChangers(pack, run),
  ]);
  const facts = new Map(rows.map((r) => [r.oracleId, { ...listedText(r.oracleText), typeLine: r.typeLine, mv: r.mv, gameChanger: r.gameChanger ?? false }]));
  return withCardFacts(pack, facts, changers);
}
