import { useEffect, type RefObject } from "react";
import { dialogIsUp } from "../../lib/card-search/shortcut";

/**
 * Tab leaves the desktop search for the page behind it, which its answers cover: once focus has gone, the search closes,
 * and focus stays where the reader put it. Only on Tab: a picked card or a sheet takes focus too, and the search waits
 * behind those. The rail's frame and Home's panel both host the one search, so both take this.
 */
export function useCloseOnTabAway(hostRef: RefObject<HTMLElement | null>, open: boolean, close: () => void) {
  useEffect(() => {
    if (!open) return;
    let tabbed = false;
    const onKey = (e: KeyboardEvent) => {
      tabbed = e.key === "Tab";
    };
    const onFocus = (e: FocusEvent) => {
      const host = hostRef.current;
      const to = e.target;
      if (!tabbed || !host || !(to instanceof HTMLElement) || host.contains(to)) return;
      if (dialogIsUp(document, host)) return;
      // Cleared first: closing hands focus to the opener, and that and the line after it both arrive here again.
      tabbed = false;
      close();
      to.focus();
    };
    document.addEventListener("keydown", onKey, true);
    document.addEventListener("focusin", onFocus);
    return () => {
      document.removeEventListener("keydown", onKey, true);
      document.removeEventListener("focusin", onFocus);
    };
  }, [hostRef, open, close]);
}
