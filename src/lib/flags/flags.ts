import { announcementsEnabled } from "../announcements/flag";
import { listCacheEnabled } from "../cache/list-cache-flag";
import { pushEnabled } from "../push/flag";
import { newCardsEnabled } from "../new-cards/flag";
import type { ModelFeature } from "../model/allowance-rule";
import { modelCallsEnabled } from "../model/calls-flag";
import { publicLandingEnabled, publicPagesEnabled } from "../public/flag";
import { paymentsEnabled, welcomeCreditsEnabled } from "../payments/flag";
import { preconUpgradeEnabled } from "../precons/upgrade/flag";
import { scanLabEnabled } from "../scan-lab/flag";
import { strategyIdeasEnabled } from "../commander-strategies/flag";
import { featurePostsEnabled } from "../news/flag";
import { feedbackEnabled } from "../feedback/flag";
import { flyerTrialEnabled } from "../flyer/flag";
import { publicDeckLinksEnabled } from "../decks/public-link-flag";
import { loreEnabled } from "../lore/flag";
import { releaseEnabled } from "../releases/flag";
import { guidedV2Enabled } from "../guided/v2/flag";
import { howDeckWinsEnabled } from "../how-deck-wins/flag";
import { rewardCreditsEnabled } from "../rewards/flag";
import { preconPricesEnabled } from "../precons/price-flag";
import { scannerReleaseEnabled } from "../scan/release-flag";
import { stackGuideEnabled } from "../rules/stack-flag";
import { openSignUpEnabled } from "../sign-up/flag";
import { archidektLinksEnabled } from "../archidekt/flag";
import { sameInfoEnabled } from "../collection/same-info-flag";
import type { SwitchName } from "./registry";

/**
 * Every switch's own flag function (admin PR 8). A switch is ON for a reader when this returns true
 * over that reader's resolved env, so a child whose parent is off counts as off, exactly as the app
 * decides it. Server-side by its imports.
 */
export const SWITCH_FLAGS: Readonly<Record<SwitchName, (env: NodeJS.ProcessEnv) => boolean>> = {
  ANNOUNCEMENTS_ENABLED: announcementsEnabled,
  ARCHIDEKT_LINKS_ENABLED: archidektLinksEnabled,
  FEATURE_POSTS_ENABLED: featurePostsEnabled,
  FEEDBACK_ENABLED: feedbackEnabled,
  FLYER_TRIAL_ENABLED: flyerTrialEnabled,
  GUIDED_V2_ENABLED: guidedV2Enabled,
  HOW_DECK_WINS_ENABLED: howDeckWinsEnabled,
  LIST_CACHE_ENABLED: listCacheEnabled,
  LORE_ENABLED: loreEnabled,
  MODEL_CALLS_ENABLED: modelCallsEnabled,
  NEW_CARDS_ENABLED: newCardsEnabled,
  OPEN_SIGN_UP_ENABLED: openSignUpEnabled,
  PAYMENTS_ENABLED: paymentsEnabled,
  PRECON_UPGRADE_ENABLED: preconUpgradeEnabled,
  PUBLIC_DECK_LINKS_ENABLED: publicDeckLinksEnabled,
  PUBLIC_LANDING_ENABLED: publicLandingEnabled,
  PUBLIC_PAGES_ENABLED: publicPagesEnabled,
  COLLECTION_SAME_INFO_ENABLED: sameInfoEnabled,
  RELEASE_ENABLED: releaseEnabled,
  REWARD_CREDITS_ENABLED: rewardCreditsEnabled,
  SCAN_LAB_ENABLED: scanLabEnabled,
  PRECON_PRICES_ENABLED: preconPricesEnabled,
  SCANNER_RELEASE_ENABLED: scannerReleaseEnabled,
  STACK_GUIDE_ENABLED: stackGuideEnabled,
  STRATEGY_IDEAS_ENABLED: strategyIdeasEnabled,
  PUSH_ENABLED: pushEnabled,
  WELCOME_CREDITS_ENABLED: welcomeCreditsEnabled,
};

/**
 * What a reader can press that spends model calls, per ledger feature (READINESS audit finding 2):
 * each capability's predicate over a reader's resolved env. A parent's flip moves these as surely as a
 * child's, which is why `flags.test.ts` holds the registry's `model` tag to them. Admin PR 8c's confirm fires on a write that
 * raises how many accounts hold any of these (`riseBetween` in `explain.ts`).
 */
export type ModelCapabilityKey = ModelFeature;
export const MODEL_CAPABILITIES: readonly { key: ModelCapabilityKey; on: (env: NodeJS.ProcessEnv) => boolean }[] = [
  // The Analysis tab's switch is retired (always on, Hugh 2026-11-01): the Overview, Suggested changes and Proposed cuts
  // mount on it, so their paid runs are always offered and only the model-call kill switch stops them.
  { key: "synopsis", on: () => true },
  { key: "tuning", on: () => true },
  // Suggested changes v2's switch is retired (always on, 2026-12-21): only the model-call kill switch stops it.
  { key: "suggested_changes_v2", on: () => true },
  { key: "proposed_cuts", on: () => true },
  { key: "precon_upgrade", on: preconUpgradeEnabled },
  // Guided build rides Upgrade this precon's switch (READINESS Y2): one flip moves both.
  { key: "guided_build", on: preconUpgradeEnabled },
  // Help me choose's read followed its own switch, which is retired (always on): only the model-call kill switch stops it.
  { key: "intake", on: () => true },
  // Find a deck's read followed swap tools, whose switch is retired (always on): only the model-call kill switch stops it.
  { key: "fits_read", on: () => true },
];
