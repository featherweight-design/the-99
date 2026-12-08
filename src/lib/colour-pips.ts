/**
 * The colour pips' pure rules, apart from the copy module so a parser or a server read can import
 * them without the sprite art `filter-chassis.ts` draws in. `filter-chassis.ts` re-exports them.
 *
 * Colorless is the sixth pip (colorless-pip handoff): the empty identity. It stands alone, never
 * combined with a colour, because every surface keeps what carries EVERY lit colour and nothing
 * both carries White and carries no colour.
 */

/** The five hues in the order every surface draws and writes them. Colorless is drawn after them. */
export const HUE_ORDER = ["W", "U", "B", "R", "G"] as const;

/** Colorless: the empty identity. */
export const COLORLESS = "C" as const;

/** True when the selection is exactly Colorless, in either case. */
export function isColorless(selected: readonly string[]): boolean {
  return selected.length === 1 && selected[0].toUpperCase() === COLORLESS;
}

/**
 * One press on one pip. Pressing Colorless puts the colours out; pressing a colour puts Colorless
 * out. Rebuilt in HUE_ORDER so the chip and the URL read the same whatever the press order.
 * Case-tolerant in, same case out (the commander rack keeps lowercase).
 */
export function togglePip(current: readonly string[], code: string): string[] {
  const lower = current.length > 0 ? current[0] === current[0].toLowerCase() : code === code.toLowerCase();
  const up = current.map((c) => c.toUpperCase());
  const hit = code.toUpperCase();
  const next: string[] =
    hit === COLORLESS
      ? up.includes(COLORLESS) ? [] : [COLORLESS]
      : HUE_ORDER.filter((c) => (c === hit ? !up.includes(c) : up.includes(c)));
  return lower ? next.map((c) => c.toLowerCase()) : next;
}

/**
 * What a URL's colour list means once read: the hues in WUBRG order, or ["C"] when Colorless is the only
 * pick. Colours beside C win and C is dropped (R2), on every route. Upper-case in, upper-case out.
 */
export function readPips(given: readonly string[]): string[] {
  const up = new Set(given.map((c) => c.toUpperCase()));
  const hues = HUE_ORDER.filter((c) => up.has(c));
  return hues.length > 0 ? [...hues] : up.has(COLORLESS) ? [COLORLESS] : [];
}

/**
 * The rule every surface's colour match reads. Colorless is the empty identity under either mode.
 * Colours: every lit colour is carried (Any), and nothing else under Exactly.
 */
export function identityMatches(identity: readonly string[], selected: readonly string[], exactly: boolean): boolean {
  if (selected.length === 0) return true;
  // Stand-alone (R1): a stray C beside colours is dropped, as the URL parser drops it (R2).
  const picks = selected.filter((c) => c.toUpperCase() !== COLORLESS);
  // Nothing but C (however many): Colorless is the empty identity under either mode.
  if (picks.length === 0) return identity.length === 0;
  const has = new Set(identity.map((c) => c.toUpperCase()));
  if (exactly && has.size !== picks.length) return false;
  return picks.every((c) => has.has(c.toUpperCase()));
}
