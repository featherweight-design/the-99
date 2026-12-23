import type { OpenOffer } from "../../components/landing/launch-panel";
import { openSignUpEnabled } from "./flag";

/**
 * The welcome credits a new account gets, for the public pages. A literal, not `WELCOME_UNITS`: that module opens the database
 * and the payments code, which a public page must not reach (`check:public-reads`). `offer.test.ts` pins it to the real one,
 * and the switch below to `welcomeCreditsEnabled`.
 */
export const OFFER_WELCOME_UNITS = 15;

/** What the public pages say about joining while anyone can make an account, or null while The 99 is invite-only. */
export function openOffer(env: NodeJS.ProcessEnv): OpenOffer | null {
  return openSignUpEnabled(env) ? { welcome: env.WELCOME_CREDITS_ENABLED === "true" && env.PAYMENTS_ENABLED === "true" ? OFFER_WELCOME_UNITS : null } : null;
}
