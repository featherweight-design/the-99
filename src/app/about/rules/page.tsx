// /about/rules: the Commander rules page (rules history R2). Reached from About's index row, Home's banner line when the
// rules move, and the deck notices' Bracket rules group. Signed in like the rest of About.
import { requireUserId } from "../../../lib/auth";
import { aboutSeen, markAboutVisited } from "../../../lib/about/read";
import { rulesLaunch } from "../../../lib/about/rules-launch";
import { RulesPage } from "../../../components/about/rules/rules-page";

export default async function AboutRulesRoute() {
  const userId = await requireUserId();
  // A visit answers the banner's rules line (H1). Written only while the line stands, so a repeat visit moves nothing.
  try {
    const seen = await aboutSeen(userId);
    const launch = rulesLaunch(seen);
    if (launch) await markAboutVisited(userId, seen.version, launch.ack);
  } catch (error) {
    // The page draws either way; an unanswered line shows again on Home, which is the safe side.
    console.error("about/rules: the visit could not be recorded", error instanceof Error ? error.message : "");
  }
  return <RulesPage />;
}
