// /about/rules: the Commander rules page (rules history R2). Reached from About's index row, Home's banner line when the
// rules move, and the deck notices' Bracket rules group. Signed in like the rest of About.
import { requireUserId } from "../../../lib/auth";
import { RulesPage, type RulesDeckMove } from "../../../components/about/rules/rules-page";
import { readRulesMoves } from "../../../lib/rules-history/moves";
import { reportSurvived } from "../../../lib/sentry/survived";

export default async function AboutRulesRoute() {
  const userId = await requireUserId();
  // The reader's decks the Dec 14, 2026 rules moved (P4). Unreadable, or not re-read yet, the box is left off rather than
  // drawn as "none moved".
  let moves: RulesDeckMove[] | undefined;
  try {
    moves = await readRulesMoves(userId);
  } catch (error) {
    reportSurvived("rules.moved-decks", error);
    console.error("about/rules: the moved decks could not be read", error instanceof Error ? error.message : "");
  }
  // A visit here does not answer Home's rules line: only the ✕ or Show me on Home does (`rules-launch.ts`).
  return <RulesPage moves={moves} />;
}
