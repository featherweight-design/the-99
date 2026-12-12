/**
 * Native `disabled` only. Playwright's `isDisabled()` also counts `aria-disabled="true"`, and a
 * waiting control carries `aria-busy` + `aria-disabled` (pending pattern K1, docs/agents/pending-pattern.md),
 * so `isDisabled()` is true for waiting AND unavailable controls. A probe that means "unavailable"
 * asks this; one that means "waiting" reads `aria-busy`.
 *
 * @param {import("playwright").Locator} locator
 * @returns {Promise<boolean>}
 */
export const nativeDisabled = (locator) => locator.evaluate((el) => el.disabled === true);
