import type { OpenOffer } from "../../components/landing/launch-panel";
import { rewardCreditsEnabled } from "../rewards/flag";
import { openSignUpEnabled } from "./flag";

/**
 * The welcome credits a new account gets, for the public pages. A literal, not `WELCOME_UNITS`: that module opens the database
 * and the payments code, which a public page must not reach (`check:public-reads`). `offer.test.ts` pins it to the real one,
 * and the switch below to `welcomeCreditsEnabled`.
 */
export const OFFER_WELCOME_UNITS = 15;
/** The same while reward credits are on (`REWARD_WELCOME_UNITS`). */
export const OFFER_REWARD_WELCOME_UNITS = 10;

/** What the public pages say about joining while anyone can make an account, or null while The 99 is invite-only. */
export function openOffer(env: NodeJS.ProcessEnv): OpenOffer | null {
  if (!openSignUpEnabled(env)) return null;
  const units = rewardCreditsEnabled(env) ? OFFER_REWARD_WELCOME_UNITS : OFFER_WELCOME_UNITS;
  return { welcome: env.WELCOME_CREDITS_ENABLED === "true" && env.PAYMENTS_ENABLED === "true" ? units : null };
}
