/**
 * The profile builder's own version, folded into every fingerprint.
 *
 * Bumped when the BUILDER'S MEANING changes — a new fact group, a corrected classification, a
 * different rule for what counts as a land. Not for a refactor that produces identical output.
 *
 * It is in the fingerprint rather than the cache key because it is an input to the profile
 * the same way the decklist is: a profile built by an older builder describes the same deck
 * differently, and a reader cannot tell the two apart from the outside. `prompt-version.ts`
 * in the tuning plan is the precedent.
 */
export const PROFILE_VERSION = 7;

/*
 * 7 (2026-12-18) — a held two-card combo whose Spellbook Needs line this deck cannot meet (no
 *   creature that taps for mana, nothing that gives the piece lifelink, nothing that gains life)
 *   no longer counts: it moves from `brackets.twoCardCombos` to `brackets.notLiveCombos`, and
 *   every counted combo carries its `live` reading (`src/lib/bracket/combo-needs.ts`, handoff
 *   `design_handoff_the99_combo_needs`). A cached v6 profile counted those combos and would hold
 *   the deck at High-Power. No `BRACKET_RULES_VERSION` bump: its deploy writes a Home banner and a
 *   notice in words not yet designed for this change, so the quiet rebuild carries it alone.
 *
 * 6 (2026-12-17) — the brackets gained `fastMana`, the Game Changers Scryfall files under
 *   `game_changer_category: "fastmana"` (WotC's Permanent Fast Mana), which the Dec 14, 2026
 *   brackets cap on their own (none at Clash, three at High-Power). A cached v5 profile has no
 *   such group and would read every deck as holding none.
 *
 * 5 (2026-11-10) — the targets the role counts are graded against moved onto the same rule
 *   (role targets PR 1 and PR 3, #2788/#2789): the index's `label_*` count every role job of the
 *   four kinds and an unlabeled card by its single front-face role. The counts did not change; the
 *   targets did, re-derived by a fresh `Commander index` build and copied to production BEFORE this
 *   bump, so no reading is stamped 5 over the old targets. A stored v4 reading kept its old targets
 *   and would never lapse.
 *
 * 4 (2026-11-08) — the deck's role counts became the deck strip's own tally (`rolesOfCard`): a
 *   card is every role its fresh label names (any role job of that kind, not `labelRoleSet`'s
 *   refinements), and a card with no fresh label takes the classifier's single role, read off the
 *   whole oracle text as `card.role` is. A cached v3 profile counted by the other rule (7 ramp where
 *   the strip read 8) and would be served whole.
 *
 * 3 (2026-09-21) — the deck's own role classification moved to the FRONT FACE, and the roles
 *   gained a second count taken over the 99 alone.
 *
 *   Both are corrected classifications rather than new facts. `cards.oracle_text` holds both
 *   faces joined, so a land-backed MDFC had been read as ramp off the whole string — the
 *   defect the role DERIVATION was corrected for and this side never was, leaving the deck's
 *   counts classifying one way and the targets they are compared against the other. 82
 *   commander-legal cards disagree between the two readings.
 *
 *   `excludingCommanders` is the population the measured targets were taken over: EDHREC's
 *   support lists never contain the commander, so a deck led by a draw engine read a phantom
 *   surplus. A profile cached under version 2 carries neither correction and would be served
 *   whole.
 *
 * 2 (2026-09-20) — the profile gained a land-capable fact group: `counts.landCapable`,
 *   `landCapableCards`, and `layout` on every `ProfileCard`. That is a new fact group AND a
 *   different rule for what counts as a land drop, which is this constant's own bump
 *   criterion twice over.
 *
 *   Bumping matters more than it looks. The version rides in the FINGERPRINT, so without a
 *   bump a profile cached before this change keeps a fingerprint that still matches and is
 *   served whole — with `counts.landCapable` simply absent. The type says it is a required
 *   number, so every reader would believe it exists and any arithmetic on it yields NaN,
 *   silently, until the cache ages out.
 *
 * 1 — the original.
 */
