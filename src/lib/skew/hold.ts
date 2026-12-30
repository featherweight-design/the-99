// A tab mid-pick holds the skew reload. A phone's file picker hides the page, so coming back fires the visibility check
// that would reload a stale tab and throw the chosen file away. A hold lasts until released or until the cap, so a
// cancelled picker (no change event, no release) cannot hold a reload forever. A pending reload still fires on the
// next route change.
export const SKEW_HOLD_MAX_MS = 60_000;

const holds = new Map<symbol, number>();

/** Holds the reload now; call the returned function once the work settles. Idempotent. */
export function holdSkewReload(now: number = Date.now()): () => void {
  const key = Symbol("skew-hold");
  holds.set(key, now);
  return () => {
    holds.delete(key);
  };
}

let unsaved = 0;

/** Holds the reload for as long as a page keeps changes it has not saved and no field shows (a rearranged list). No cap: release it when they are saved or dropped. */
export function holdWhileUnsaved(): () => void {
  unsaved += 1;
  let released = false;
  return () => {
    if (!released) unsaved -= 1;
    released = true;
  };
}

/** True while something unsaved is held, or any hold younger than the cap exists; expired holds are dropped. */
export function skewReloadHeld(now: number = Date.now()): boolean {
  for (const [key, since] of holds) if (now - since >= SKEW_HOLD_MAX_MS) holds.delete(key);
  return unsaved > 0 || holds.size > 0;
}
