import { inArray } from "drizzle-orm";

import { db } from "../../db";
import { cards } from "../../db/schema";
import { reportSurvived } from "../sentry/survived";
import { deckNameIndex, normalizeName } from "../synopsis/facts";
import { focusCarriers, loadRunStrategy } from "../strategy/run";
import { buildCutsPack, type CutsPack } from "../tuning/cuts-evidence";
import { readCutsPlan } from "./cuts-plan-read";
import { readPrizedSpells } from "./prized-spells-read";
import type { ProposedCutsInputs } from "./cuts-read";
import { commanderName, profileOfHead } from "./tuning-read";

/**
 * The evidence one Proposed cuts run sends, from the inputs `readProposedCuts` read. Reads only, and shared with the
 * comparison eval (`scripts/eval/tuning-compare.mts`), so what it measures is what a press sends.
 */
export async function readCutsPack(inputs: ProposedCutsInputs, env: NodeJS.ProcessEnv): Promise<{ pack: CutsPack; name: string }> {
  const { head, facts, intent, isNote, locked, keyCards, wins, focus } = inputs;
  const [name, textRows, plan, focusRun, prized] = await Promise.all([
    commanderName(head),
    // Oracle text for the cards that could come out: whole: both faces, as Suggested changes lists it. Catalog data, so
    // no `playerText`.
    facts.cards.length === 0 ? [] : db
      .select({ id: cards.oracleId, text: cards.oracleText })
      .from(cards)
      .where(inArray(cards.oracleId, facts.cards.map((c) => c.oracleId))),
    // The deck's plan: its combos, the commander's text and the colours it leans on.
    profileOfHead(head, env).then(readCutsPlan).catch((error) => {
      reportSurvived("cuts.plan-read", error);
      return undefined;
    }),
    // The cards that carry the deck's focus, by the ring's own test. A failed read fails the press, before a
    // credit is held: a run without it would name the cards the player was told are kept.
    focus === null ? null : loadRunStrategy(head, focus),
    readPrizedSpells(facts.cards.map((c) => c.oracleId)),
  ]);
  const texts = new Map(textRows.flatMap((r) => (r.text ? [[r.id, r.text] as const] : [])));
  // The intent the player already stored on the deck (the one Suggested changes reads); it goes
  // through `playerText` inside the pack. No notes in this version.
  return { pack: buildCutsPack({ facts, commanderName: name, keyCards, intent, intentIsNote: isNote, wins, inDeck: new Set([...facts.cards.map((c) => c.oracleId), ...locked]), texts, prized, ...(plan ? { plan } : {}), ...(focusRun ? { focus: focusCarriers(focusRun) } : {}) }), name };
}

/**
 * A name the model returned, resolved against the cards it was OFFERED, as the overview's own
 * validator resolves one (`deckNameIndex`, `normalizeName`): case, spacing and curly quotes folded,
 * and a face answering for its card unless two offered cards share it. A name that resolves to
 * nothing is dropped by the validator as a card that does not exist.
 */
export function packNameResolver(pack: CutsPack): (name: string) => { oracleId: string } | null {
  const index = deckNameIndex(pack.cards);
  return (name) => {
    const hit = index.get(normalizeName(name));
    return hit ? { oracleId: hit.oracleId } : null;
  };
}
