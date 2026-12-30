// /rules (rules R4): keyword definitions, the stack (`?tab=stack`, while its switch is on), and every bracket and ban change (`?tab=changes`, once /about/rules, which
// redirects here in `next.config.ts`). Reached from Home's card, the user menu, the bar the ? lands under, card details,
// About's index row, Home's banner line when the rules move, and the deck notices' Bracket rules group. Signed in only.
import { requireUserId } from "../../lib/auth";
import { RulesChanges, type RulesDeckMove } from "../../components/about/rules/rules-page";
import { CardDetailProvider } from "../../components/cards/card-detail-provider";
import { RulesPage } from "../../components/rules/rules-page";
import { requestFlags } from "../../lib/flags/request";
import { stackGuideEnabled } from "../../lib/rules/stack-flag";
import { readRulesCards, type RulesCards } from "../../lib/rules-history/cards";
import { readRulesMoves } from "../../lib/rules-history/moves";
import { readerStoreForPage } from "../../lib/stores/preference";
import { reportSurvived } from "../../lib/sentry/survived";

export default async function RulesRoute({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const userId = await requireUserId();
  const [{ tab }, stack] = await Promise.all([searchParams, requestFlags(userId).then(stackGuideEnabled)]);
  const start = tab === "changes" ? "changes" : tab === "stack" && stack ? "stack" : "keywords";
  // The reader's decks the Dec 14, 2026 rules moved (P4). Unreadable, or not re-read yet, the box is left off rather than
  // drawn as "none moved".
  const movesRead = readRulesMoves(userId).catch((error: unknown): RulesDeckMove[] | undefined => {
    reportSurvived("rules.moved-decks", error);
    console.error("rules: the moved decks could not be read", error instanceof Error ? error.message : "");
    return undefined;
  });
  // The cards the changes name, so each opens its card details. Unreadable, their names stay as text.
  const cardsRead = readRulesCards(userId, readerStoreForPage(userId)).catch((error: unknown): RulesCards | undefined => {
    reportSurvived("rules.cards", error);
    console.error("rules: the cards could not be read", error instanceof Error ? error.message : "");
    return undefined;
  });
  const [moves, cards] = await Promise.all([movesRead, cardsRead]);
  // A visit here does not answer Home's rules line: only the ✕ or Show me on Home does (`rules-launch.ts`). Keyed, so a link
  // to the other tab from this page opens it.
  return (
    <CardDetailProvider>
      <RulesPage key={start} start={start} stack={stack} changes={<RulesChanges moves={moves} cards={cards} />} />
    </CardDetailProvider>
  );
}
