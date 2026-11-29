import { useCallback, useEffect, useRef } from "react";

import { holdSkewReload } from "./hold";

/**
 * A file picker hides a phone's page, and coming back would let the skew guard reload a stale tab and drop the pick.
 * `openPicker` holds the reload from the press that opens the picker; `release` lets go once the pick (or the work
 * on it) settles. The hold's own cap covers a cancelled picker, and unmount releases.
 */
export function useSkewHold() {
  const releaseRef = useRef<(() => void) | null>(null);
  const release = useCallback(() => {
    releaseRef.current?.();
    releaseRef.current = null;
  }, []);
  const hold = useCallback(() => {
    releaseRef.current?.();
    releaseRef.current = holdSkewReload();
  }, []);
  useEffect(() => release, [release]);
  return { hold, release };
}
