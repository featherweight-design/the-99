import { announcementsEnabled } from "../announcements/flag";
import { listCacheEnabled } from "../cache/list-cache-flag";
import { pushEnabled } from "../push/flag";
import type { ModelFeature } from "../model/allowance-rule";
import { modelCallsEnabled } from "../model/calls-flag";
import { publicLandingEnabled, publicPagesEnabled } from "../public/flag";
import { paymentsEnabled, welcomeCreditsEnabled } from "../payments/flag";
import { preconUpgradeEnabled } from "../precons/upgrade/flag";
import { scanLabEnabled } from "../scan-lab/flag";
import { storePreferenceEnabled } from "../stores/flag";
import { feedbackEnabled } from "../feedback/flag";
import { flyerTrialEnabled } from "../flyer/flag";
import { friendLinksEnabled } from "../friend-links/flag";
import { publicDeckLinksEnabled } from "../decks/public-link-flag";
import { loreEnabled } from "../lore/flag";
import { releaseEnabled } from "../releases/flag";
import { suggestedChangesV2Enabled } from "../tuning/flag";
import type { SwitchName } from "./registry";

/**
 * Every switch's own flag function (admin PR 8). A switch is ON for a reader when this returns true
 * over that reader's resolved env, so a child whose parent is off counts as off, exactly as the app
 * decides it. Server-side by its imports.
 */
export const SWITCH_FLAGS: Readonly<Record<SwitchName, (env: NodeJS.ProcessEnv) => boolean>> = {
  ANNOUNCEMENTS_ENABLED: announcementsEnabled,
  FEEDBACK_ENABLED: feedbackEnabled,
  FLYER_TRIAL_ENABLED: flyerTrialEnabled,
  FRIEND_LINKS_ENABLED: friendLinksEnabled,
  LIST_CACHE_ENABLED: listCacheEnabled,
  LORE_ENABLED: loreEnabled,
  MODEL_CALLS_ENABLED: modelCallsEnabled,
  PAYMENTS_ENABLED: paymentsEnabled,
  PRECON_UPGRADE_ENABLED: preconUpgradeEnabled,
  PUBLIC_DECK_LINKS_ENABLED: publicDeckLinksEnabled,
  PUBLIC_LANDING_ENABLED: publicLandingEnabled,
  PUBLIC_PAGES_ENABLED: publicPagesEnabled,
  RELEASE_ENABLED: releaseEnabled,
  SCAN_LAB_ENABLED: scanLabEnabled,
  PUSH_ENABLED: pushEnabled,
  STORE_PREFERENCE_ENABLED: storePreferenceEnabled,
  SUGGESTED_CHANGES_V2_ENABLED: suggestedChangesV2Enabled,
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
  { key: "suggested_changes_v2", on: suggestedChangesV2Enabled },
  { key: "proposed_cuts", on: () => true },
  { key: "precon_upgrade", on: preconUpgradeEnabled },
  // Guided build rides Upgrade this precon's switch (READINESS Y2): one flip moves both.
  { key: "guided_build", on: preconUpgradeEnabled },
  // Help me choose's read followed its own switch, which is retired (always on): only the model-call kill switch stops it.
  { key: "intake", on: () => true },
  // Find a deck's read followed swap tools, whose switch is retired (always on): only the model-call kill switch stops it.
  { key: "fits_read", on: () => true },
];
