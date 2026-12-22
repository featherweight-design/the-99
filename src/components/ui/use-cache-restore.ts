"use client";

import { useEffect } from "react";

/** Coming back through the back/forward cache restores the page as it was left, a press that left it still busy: `restored` frees it. */
export function useCacheRestore(restored: () => void) {
  useEffect(() => {
    const shown = (e: PageTransitionEvent) => {
      if (e.persisted) restored();
    };
    window.addEventListener("pageshow", shown);
    return () => window.removeEventListener("pageshow", shown);
    // `restored` is a fresh closure each render; the listener only needs adding once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}
