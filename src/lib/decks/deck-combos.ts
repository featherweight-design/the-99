import type { DeckProfile } from "../profile/types";
import { isMandatoryLoop } from "../spellbook/combo-features";
import { loadComboFacts } from "../synopsis/combo-facts";
import type { NearComboFact } from "../synopsis/facts-extra";
import type { DeckCombos } from "../tuning/combo-line";

/**
 * The deck's combos for both tuning tools, from the Overview's own read. A mandatory loop is a risk, never the plan, so it
 * is not listed and its pieces are not marked. Null when the read failed (`loadComboFacts` reports it).
 */
export async function readDeckCombos(
  profile: Pick<DeckProfile, "cards" | "commanderOracleIds" | "colours">,
): Promise<(DeckCombos & { near: NearComboFact[] }) | null> {
  const facts = await loadComboFacts(profile);
  return facts && { list: facts.combos.filter((c) => !isMandatoryLoop(c.produces)), near: facts.nearCombos, pieces: facts.pieces };
}
