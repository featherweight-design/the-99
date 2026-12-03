/**
 * The stored key an Upcoming drops row is dismissed under, apart from its news card's `post:<id>`. The group's read honours only
 * this one, so dismissing the Secret Lair card in What's new never hides the drop before it goes on sale, and the row's own ✕
 * (which writes both, so the card does not return as news) is the one thing that clears it.
 */
export const DROP_KEY_PREFIX = "drop:";

/** The drop key for a row's `post:<id>` key. Pure. */
export function dropKey(postKey: string): string {
  return `${DROP_KEY_PREFIX}${postKey.slice("post:".length)}`;
}
