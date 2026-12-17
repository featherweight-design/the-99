// /about/rules: the Commander rules page (rules history R2). Reached from About's index row, Home's banner line when the
// rules move, and the deck notices' Bracket rules group. Signed in like the rest of About.
import { requireUserId } from "../../../lib/auth";
import { aboutSeen } from "../../../lib/about/read";
import { rulesLaunch } from "../../../lib/about/rules-launch";
import { RecordRulesVisit } from "../../../components/about/rules/record-rules-visit";
import { RulesPage, type RulesDeckMove } from "../../../components/about/rules/rules-page";
import { readRulesMoves } from "../../../lib/rules-history/moves";

export default async function AboutRulesRoute() {
  const userId = await requireUserId();
  // Whether the visit answers the banner's rules line (H1). Written by the browser once the page is open, never here.
  let owed = false;
  try {
    owed = rulesLaunch(await aboutSeen(userId)) !== null;
  } catch (error) {
    // The page draws either way; an unanswered line shows again on Home, which is the safe side.
    console.error("about/rules: the seen state could not be read", error instanceof Error ? error.message : "");
  }
  // The reader's decks the Dec 14, 2026 rules moved (P4). Unreadable, or not re-read yet, the box is left off rather than
  // drawn as "none moved".
  let moves: RulesDeckMove[] | undefined;
  try {
    moves = await readRulesMoves(userId);
  } catch (error) {
    console.error("about/rules: the moved decks could not be read", error instanceof Error ? error.message : "");
  }
  return (
    <>
      <RulesPage moves={moves} />
      <RecordRulesVisit owed={owed} />
    </>
  );
}
