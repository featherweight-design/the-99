/**
 * `REWARD_CREDITS_ENABLED`: the launch's free credits. On, a reader on the app-wide default allowance gets one free credit
 * a week instead of one a day, starting once their welcome credits are used or gone (`freeRule`); a new account that did not come
 * from a store code gets 10 welcome credits instead of 15 (`welcomeUnits`); and trying a feature earns a credit once, a
 * game or trade one a week (`grantRewards`). A group's own allowance and the owner's are untouched. It gates the WRITE of
 * an earned lot: one already earned is spent whatever the switch says. Exactly `'true'` turns it on; every caller passes
 * the reader's resolved env.
 */
export function rewardCreditsEnabled(env: NodeJS.ProcessEnv): boolean {
  return env.REWARD_CREDITS_ENABLED === "true";
}
