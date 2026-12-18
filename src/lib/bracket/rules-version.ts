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

export const RULES_CHANGES: Readonly<Record<number, { rule: string; reads: string; rereadAt?: number }>> = {
  // Wizards' Dec 14, 2026 brackets post (rules history; `src/lib/rules-history/entries.ts`).
  2: {
    rule: "Brackets, Dec 14, 2026",
    reads:
      "The brackets are now Exhibition, Battlecruiser, Clash, High-Power and Unlimited. High-Power allows up to 6 Game Changers, 3 fast mana cards and no mass land denial. Clash allows no fast mana and no two-card combos. Brackets 1 to 3 allow one extra-turn card.",
    rereadAt: 6,
  },
};
