import { rulesNoticeCopy } from "../copy/rules-history";

/**
 * The bracket-rules version: bumped only when logic that can move a stored verdict changes
 * (deck notices brief §6, plan D8). Kept apart from `PROFILE_VERSION`, whose bumps are builder
 * changes; logging every one of those would tell players a rule moved when none did.
 *
 * Bump it when any of these change:
 * - the limits and policies in `rules.ts` (`GAME_CHANGER_LIMIT`, `FAST_MANA_LIMIT`,
 *   `MASS_LAND_DENIAL_LIMIT`, `EXTRA_TURN_LIMIT`, `COMBO_POLICY`, `violationsFor`, `permitsFor`);
 * - the tutor classifier the verdict reads (`classifyTutor`, `classifySearches`);
 * - the combo rule the verdict applies (`isInfiniteOrGameEnding` and the §4.3b piece rules).
 *
 * NOT for `isMassLandDenial` or `isExtraTurn`: those run inside the combo ingest, and their changes
 * reach decks as card-scoped flag entries the Combo refresh logs.
 *
 * A bump writes one `rules` entry at deploy, stated in words (`RULES_CHANGES` below;
 * `src/lib/notices/rules-entry.ts`). Version 1 is the rules as they stood when the log was created,
 * and writes nothing.
 */
export const BRACKET_RULES_VERSION = 2;

/**
 * What each version changed, in words, for the one `rules` entry its deploy writes: the rule's
 * name and what it now reads. Every version above 1 needs its row, in the same commit as the bump:
 * `rules-version.test.ts` fails without one, and a deploy that got past it writes no entry and
 * warns. Version 1 has none: it is where the log began.
 *
 * `rereadAt`: the `PROFILE_VERSION` that shipped with the bump, when the bump came with one. Its quiet rebuild re-reads
 * every deck under the new rules while keeping the reading's notice marks, so a reading at or past it already follows
 * the rules its notice names, and the Notices sheet says so rather than "holds until you re-analyze". Leave it out for
 * a bump with no rebuild: those readings do hold the old verdict until a re-analyze.
 */
/**
 * Whether a reading at `profileVersion` already follows rules version `rulesVersion` (the Notices sheet's re-read line,
 * handoff `design_handoff_the99_notice_copy` N2). `rulesVersion` is a rules entry's `detail.rulesVersion` as stored: a
 * string (`"2"`), a number, or missing. False for a version with no `rereadAt`: those readings hold the old verdict.
 */
export function rulesReread(rulesVersion: unknown, profileVersion: number): boolean {
  const v = typeof rulesVersion === "string" && rulesVersion.trim() !== "" ? Number(rulesVersion) : rulesVersion;
  if (typeof v !== "number" || !Number.isInteger(v)) return false;
  const at = RULES_CHANGES[v]?.rereadAt;
  return at !== undefined && profileVersion >= at;
}

/**
 * Whether a rules entry leaves a written Overview as true as it was (`keepsOverviews`). `rulesVersion` is the entry's
 * `detail.rulesVersion` as stored. False for a version that does not say so: a new tutor or combo rule changes what an
 * Overview is told about the deck's cards.
 */
export function rulesKeepOverviews(rulesVersion: unknown): boolean {
  return RULES_CHANGES[Number(rulesVersion)]?.keepsOverviews === true;
}

/**
 * `keepsOverviews`: the bump moved only the limits and names of the brackets, which an Overview never mentions
 * (`synopsis/prompt.ts`), so none is marked out of date. Leave it out when the tutor or combo rule changed.
 */
export const RULES_CHANGES: Readonly<Record<number, { rule: string; reads: string; rereadAt?: number; keepsOverviews?: true }>> = {
  // Wizards' Dec 14, 2026 brackets post (rules history; `src/lib/copy/rules-history.ts`).
  2: {
    rule: rulesNoticeCopy.dec14.rule,
    reads: rulesNoticeCopy.dec14.reads,
    rereadAt: 6,
    keepsOverviews: true,
  },
};
