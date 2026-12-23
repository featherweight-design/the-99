/**
 * Guided polish B5/B6: what the Ready screen draws under the facts. `built` is the deck's own record of passes, read when the
 * run is read (never stored: Undo and edits move it), and `plan` is the run's stored game plan with its `[[Name]]` marks
 * resolved against the deck as it stands. SERVER-ONLY: it reads the database. A failed read answers null and the section is
 * not drawn, so the Ready screen never fails for it.
 */
import { and, eq } from "drizzle-orm";

import { db } from "../../db";
import { cards, deckCards, decks, guidedBuilds } from "../../db/schema";
import { loadAvailability } from "../decks/availability-query";
import { deckBodySize } from "../decks/deck-size";
import { readFillPasses, type FillPassSummary } from "../decks/fill-passes";
import { normalizeName } from "../synopsis/facts";
import { reportSurvived } from "../sentry/survived";

/** One part of the bar: the cards still in the deck that a source placed, and how many of them are buys. */
export type BuiltPart = { kind: "foundation" | "best" | "guided" | "open"; n: number; buy: number };

/** The run's game plan: three stages, and the deck cards their marks name (keyed by `normalizeName`), with art. */
export type RunPlan = { stages: string[]; cards: Record<string, { oracleId: string; name: string; imageUri: string | null }> };

export type GuidedReady = { built: BuiltPart[] | null; plan: RunPlan | null };

const MARK = /\[\[([^\[\]]+)\]\]/g;

const partOf = (p: FillPassSummary): BuiltPart["kind"] | null =>
  p.kind === "seed" ? "foundation" : p.kind === "guided" ? "guided" : p.origin === "create" ? "best" : null;

/**
 * The parts in the bar's order. A part counts what its passes still hold (live and kept). `buyOf` says how many of a row's
 * copies are buys: those past the player's free copies (unowned, or held by another deck: held-copies.md H1). Player top-offs are not drawn: they come after the
 * run. A part with no cards is left out; open slots are the body less the deck's cards.
 */
export function builtParts(passes: readonly FillPassSummary[], buyOf: (oracleId: string, quantity: number) => number, deckCopies: number, bodySize: number): BuiltPart[] {
  const order: BuiltPart["kind"][] = ["foundation", "best", "guided"];
  const parts = new Map<BuiltPart["kind"], BuiltPart>();
  for (const p of passes) {
    const kind = partOf(p);
    if (!kind) continue;
    const part = parts.get(kind) ?? { kind, n: 0, buy: 0 };
    part.n += p.live + p.kept;
    // Kept cards too: keeping or committing a card retires its auto flag, not the need to buy it.
    part.buy += [...p.liveCards, ...(p.keptCards ?? [])].reduce((n, c) => n + buyOf(c.oracleId, c.quantity), 0);
    parts.set(kind, part);
  }
  const out = order.map((k) => parts.get(k)).filter((p): p is BuiltPart => !!p && p.n > 0);
  const open = bodySize - deckCopies;
  return open > 0 ? [...out, { kind: "open", n: open, buy: 0 }] : out;
}

/** The stages' marks, resolved against the deck's cards by name. A mark that names no deck card is left for the view to read as plain words. */
export function planCards(stages: readonly string[], deck: readonly { oracleId: string; name: string; imageUri: string | null }[]): RunPlan["cards"] {
  const byName = new Map(deck.map((c) => [normalizeName(c.name), c]));
  // A two-faced card is named by its front face as often as by its whole name.
  for (const c of deck) if (c.name.includes(" // ")) { const front = normalizeName(c.name.split(" // ")[0]); if (!byName.has(front)) byName.set(front, c); }
  const out: RunPlan["cards"] = {};
  for (const line of stages) {
    for (const m of line.matchAll(MARK)) {
      const key = normalizeName(m[1]);
      const card = byName.get(key);
      if (card) out[key] = { oracleId: card.oracleId, name: card.name, imageUri: card.imageUri };
    }
  }
  return out;
}

/**
 * Copies of a deck card to buy. `free` is read AFTER this deck's own ask (`availability-query.ts`): an owned card is short by
 * -free copies (none when covered, as a singleton only this deck holds reads free 0); an unowned card buys every copy.
 */
export function copiesToBuy(a: { owned: number; free: number } | undefined, quantity: number): number {
  return !a || a.owned <= 0 ? quantity : Math.min(quantity, Math.max(0, -a.free));
}

export async function readGuidedReady(userId: string, deckId: string, runId: string): Promise<GuidedReady> {
  try {
    const [run] = await db.select({ plan: guidedBuilds.plan, partner: decks.partnerOracleId })
      .from(guidedBuilds)
      .innerJoin(decks, eq(decks.id, guidedBuilds.deckId))
      .where(and(eq(guidedBuilds.id, runId), eq(guidedBuilds.deckId, deckId), eq(decks.userId, userId)));
    if (!run) return { built: null, plan: null };
    const [passes, deck] = await Promise.all([
      readFillPasses(deckId, userId),
      db.select({ oracleId: deckCards.oracleId, quantity: deckCards.quantity, name: cards.name, imageUri: cards.imageUri })
        .from(deckCards).innerJoin(cards, eq(cards.oracleId, deckCards.oracleId)).where(eq(deckCards.deckId, deckId)),
    ]);
    const liveIds = [...new Set(passes.flatMap((p) => [...p.liveCards, ...(p.keptCards ?? [])].map((c) => c.oracleId)))];
    const seen = liveIds.length > 0 ? await loadAvailability(userId, { oracleIds: liveIds, excludeDeckId: deckId }) : new Map();
    const buyOf = (id: string, quantity: number) => copiesToBuy(seen.get(id), quantity);
    const copies = deck.reduce((n, c) => n + c.quantity, 0);
    const built = passes.length > 0 ? builtParts(passes, buyOf, copies, deckBodySize(run.partner !== null)) : null;
    const stages = run.plan ?? null;
    const plan = stages && stages.length === 3 ? { stages, cards: planCards(stages, deck) } : null;
    return { built: built && built.length > 0 ? built : null, plan };
  } catch (err) {
    reportSurvived("guided.ready-read", err);
    console.warn("guided ready read failed", err);
    return { built: null, plan: null };
  }
}
