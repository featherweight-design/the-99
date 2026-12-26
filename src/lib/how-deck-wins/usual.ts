import type { EdhrecTag } from "../edhrec/parse";
import { loadSupportMeta, type SupportMeta } from "../edhrec/support-read";
import { FORMAT_LABELS } from "../edhrec/tag-kinds";
import { reportSurvived } from "../sentry/survived";
import { isSuppressed } from "../prose/suppressed";
import { deckNameIndex, normalizeName, type SynopsisFacts } from "../synopsis/facts";

/**
 * How other players use a commander, which the plan is shown beside the cards. The model read each card rightly and still missed what a
 * whole precon is built to do (Multiverse Reforged: small tokens traded in for giants), while the app had it stored: the commander's
 * themes and the line written about it. It is a lead to check against the deck, never the plan itself (`winPlanRules`).
 */
export type UsualPlay = { commander: string; themes: string[]; line: string | null };

/** Themes shown a commander, most played first. */
const THEMES = 5;
/** A theme under this share of the top one is a few players' own idea. */
const THEME_SHARE = 0.1;
/** Fewer decks than this say little about how a commander is played. */
const MIN_DECKS = 100;

/** Stored text from outside goes on the line it is quoted on, never on one of its own. */
const oneLine = (text: string) => text.replace(/\s+/g, " ").trim();

/** A format (cEDH, Planechase) is not a way to play a deck, and the Overview never names one. */
const mainThemes = (tags: readonly EdhrecTag[]): string[] => {
  const byCount = [...tags].map((t) => ({ ...t, label: oneLine(t.label) })).filter((t) => t.label !== "" && !FORMAT_LABELS.includes(t.label)).sort((a, b) => b.count - a.count);
  return byCount.filter((t) => t.count >= (byCount[0]?.count ?? 0) * THEME_SHARE).slice(0, THEMES).map((t) => t.label);
};

export function usualOf(commanders: readonly { oracleId: string; name: string }[], support: ReadonlyMap<string, SupportMeta>): UsualPlay[] {
  return commanders.flatMap(({ oracleId, name }) => {
    const row = support.get(oracleId);
    if (!row || (row.deckCount ?? 0) < MIN_DECKS) return [];
    const themes = mainThemes(row.tags);
    const line = isSuppressed(oracleId) ? null : oneLine(row.prose ?? "") || null;
    return themes.length > 0 || line ? [{ commander: name, themes, line }] : [];
  });
}

/** Empty when nothing is known or the read fails: the plan is then written from the cards alone, as it was. */
export async function readUsual(facts: Pick<SynopsisFacts, "cards" | "commanders">): Promise<UsualPlay[]> {
  const deck = deckNameIndex(facts.cards);
  const commanders = facts.commanders.flatMap((n) => deck.get(normalizeName(n)) ?? []);
  try {
    return usualOf(commanders, await loadSupportMeta(commanders.map((c) => c.oracleId)));
  } catch (error) {
    reportSurvived("how-deck-wins.usual", error);
    console.error("how a commander is usually played could not be read", error);
    return [];
  }
}
