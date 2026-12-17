// The Commander rules change on Home's banner (rules history H1; handoff `design_handoff_the99_commander_rules_dec26`):
// one launch line per bracket-rules version, drawn with the diamond mark, "Commander rules changed:", one sentence and
// Show me to `/about/rules`. The ✕ or a visit to the page answers it.
//
// It rides About's line rather than a channel of its own, and its seen state rides About's too: the answered key is one
// more id in `user_prefs.about_seen_ids`, which `markAboutVisited` merges and never forgets. Keyed on
// `BRACKET_RULES_VERSION`, so the next rules change announces itself again, and version 1 (the rules as the log began)
// announces nothing.
//
// Every reader who is not on their first run is told, decks or not (decided 2026-12-14). A first-run account never saw
// the old rules, so for it nothing changed, and answering the line would write an id that ends its first run.
//
// Pure, like `notice.ts`.

import { BRACKET_RULES_VERSION } from "../bracket/rules-version";
import { rulesPageCopy } from "../rules-history/entries";
import type { AboutLaunch, AboutLine } from "./banner-line";
import { isFirstRun, type SeenState } from "./visible";

/** The id a reader's answer writes, one per rules version. */
export const rulesLaunchKey = (version: number = BRACKET_RULES_VERSION): string => `rules-launch@${version}`;

export const RULES_PAGE_HREF = "/about/rules";

/** The launch line, or null: before the first rules change, on a first run, or once answered. */
export function rulesLaunch(seen: SeenState, version: number = BRACKET_RULES_VERSION): AboutLaunch | null {
  if (version <= 1 || isFirstRun(seen)) return null;
  const key = rulesLaunchKey(version);
  if (seen.ids.includes(key)) return null;
  return {
    key,
    ack: [key],
    lead: rulesPageCopy.banner.lead,
    text: rulesPageCopy.banner.text,
    href: RULES_PAGE_HREF,
    // Show me lands on the rules page, which answers it on render; the press need not.
    leavesAbout: false,
    // A rule opens no screen of its own: the diamond mark.
    icon: null,
  };
}

/** About's line with the rules launch first. A first-run line is left as it is; no About line becomes the launch alone. */
export function withRulesLaunch(line: AboutLine | null, seen: SeenState, version: number = BRACKET_RULES_VERSION): AboutLine | null {
  if (line?.kind === "firstRun") return line;
  const launch = rulesLaunch(seen, version);
  if (!launch) return line;
  const launches = [launch, ...(line?.launches ?? [])];
  return { kind: "launches", launches, ids: launches.map((l) => l.key) };
}

/** The ids the banner's ✕ may write for the rules launch: its key, when the reader claimed it and it still stands. */
export function rulesLaunchClaim(claimed: unknown, seen: SeenState, version: number = BRACKET_RULES_VERSION): string[] {
  const launch = rulesLaunch(seen, version);
  return launch && Array.isArray(claimed) && claimed.includes(launch.key) ? [launch.key] : [];
}
