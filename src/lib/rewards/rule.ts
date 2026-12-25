import type { ModelFeature } from "../model/allowance-rule";

/**
 * What earns a free credit, as arithmetic (`REWARD_CREDITS_ENABLED`). Pure and client-safe; `grant.ts` reads the facts
 * and writes the lots.
 *
 * Six discoveries earn one credit each, once per account, and a logged game or a finished trade earns one more a week.
 * Every fact is read from what the player has already done, so something done before the switch turned on counts while its
 * record stands: a tracked game's goes after a week, and a scan has one only since `card_scanned_at` shipped.
 */
export const DISCOVERIES = ["scan", "tracker", "trade", "feedback", "friend", "tools"] as const;
export type Discovery = (typeof DISCOVERIES)[number];
/** The weekly credit's key names its week by the Monday it starts on, in UTC: one key a week, so one lot a week. */
export type RewardKey = Discovery | `week-${string}`;

export const EARNED_UNITS = 1;
/** The testers' launch bonus: a base for everyone with an account before launch, one more for each day they opened the app, up to a cap. */
export const BONUS_BASE = 5;
export const BONUS_MOST = 15;
export const launchBonus = (visitDays: number): number => Math.min(BONUS_MOST, BONUS_BASE + Math.max(0, visitDays));

export const launchBonusId = (userId: string): string => `gift:launch:${userId}`;

/** How many different smart tools earn the `tools` credit. */
export const TOOLS_NEEDED = 3;
/** The shortest tracked game that counts: a tracker opened and closed is not a game. */
export const TRACKED_GAME_MIN_MINUTES = 15;

/** The tool a player would name for each ledger feature: Suggested changes has run under two. */
const TOOL_OF: Record<ModelFeature, string> = {
  tuning: "suggested-changes",
  suggested_changes_v2: "suggested-changes",
  synopsis: "overview",
  proposed_cuts: "proposed-cuts",
  intake: "help-me-choose",
  fits_read: "find-a-deck",
  precon_upgrade: "upgrade-precon",
  guided_build: "guided-build",
};

/** How many different tools a player's charged runs cover. A feature this does not know is no tool. */
export function toolsTried(features: readonly string[]): number {
  return new Set(features.flatMap((f) => (Object.hasOwn(TOOL_OF, f) ? [TOOL_OF[f as ModelFeature]] : []))).size;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** The Monday, 00:00 UTC, of the week holding `now`. */
export function weekStart(now: Date): Date {
  const day = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const sinceMonday = (now.getUTCDay() + 6) % 7;
  return new Date(day - sinceMonday * DAY_MS);
}

export const weekKey = (now: Date): RewardKey => `week-${weekStart(now).toISOString().slice(0, 10)}`;

export type RewardFacts = {
  /** A card added from the camera (`user_prefs.card_scanned_at`). */
  scanned: boolean;
  /** A tracked game of a real length, saved with a result. */
  tracked: boolean;
  /** A trade both people confirmed, and whether one was finished this week. */
  traded: boolean;
  tradedThisWeek: boolean;
  /** A check-in answered or a problem reported, whatever it said. */
  feedback: boolean;
  /** A friend with cards or a deck of their own. */
  friend: boolean;
  /** The features the player's charged runs were for. */
  features: readonly string[];
  loggedThisWeek: boolean;
};

/** Every reward the facts earn at `now`, granted already or not. */
export function earnedKeys(f: RewardFacts, now: Date): RewardKey[] {
  const done: Record<Discovery, boolean> = {
    scan: f.scanned,
    tracker: f.tracked,
    trade: f.traded,
    feedback: f.feedback,
    friend: f.friend,
    tools: toolsTried(f.features) >= TOOLS_NEEDED,
  };
  const keys: RewardKey[] = DISCOVERIES.filter((d) => done[d]);
  if (f.loggedThisWeek || f.tradedThisWeek) keys.push(weekKey(now));
  return keys;
}

/** An earned lot's `external_id`, whose unique index is what makes each reward land once. */
export const rewardExternalId = (userId: string, key: RewardKey): string => `earned:${key}:${userId}`;

/** What Earn free credits draws (`read.ts`). */
export type RewardsState = {
  done: readonly Discovery[];
  /** Different smart tools tried so far, for the row that needs three. */
  toolsTried: number;
  weekDone: boolean;
};

/** What the message names: the discoveries that landed, and the week's once however many weeks it covers. `credits` counts them all. */
export type Landed = { keys: (Discovery | "week")[]; credits: number; earned: number };

export function landedOf(userId: string, externalIds: readonly string[]): (Discovery | "week")[] {
  const ids = new Set(externalIds);
  const week = [...ids].some((id) => id.startsWith("earned:week-"));
  return [...DISCOVERIES.filter((d) => ids.has(rewardExternalId(userId, d))), ...(week ? ["week" as const] : [])];
}
