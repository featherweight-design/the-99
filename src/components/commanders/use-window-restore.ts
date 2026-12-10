"use client";

import { useEffect, useLayoutEffect, useRef } from "react";
import { REVEAL_STEP } from "../../lib/commanders/reveal-step";
import { noteAppScroll } from "../../lib/ui/reveal";
import { mirrorState, readEntryState } from "../../lib/url/mirror";

// A list's revealed window and scroll offset ride the history entry's own state, so Back to the
// entry hands them back and a fresh visit (a new entry) has none and starts at the first window.
// The state names the list it was written for (`key`: the lane and every parameter that decides
// which commanders occupy the window), so an entry whose address was edited in place cannot hand
// one list's window to another.

const FIELD = "listWindow";

type Saved = { key: string; shown: number; scrollY: number };

function readSaved(key: string): Saved | null {
  const raw = readEntryState()?.[FIELD];
  if (raw === null || typeof raw !== "object") return null;
  const s = raw as Partial<Saved>;
  if (s.key !== key || typeof s.shown !== "number" || typeof s.scrollY !== "number") return null;
  return s as Saved;
}

/**
 * Restore the window a Back left, once, on mount; keep the entry's state current from then on.
 *
 * `shown` and `setShown` are the list's own window state. `key` changes with the list's
 * parameters. `total` caps a restored count at the rows this list has now. `drawn` is how many
 * rows are on screen, which trails `shown` where rows arrive late: the scroll waits for them.
 */
export function useWindowRestore(
  key: string,
  shown: number,
  setShown: (n: number) => void,
  total: number,
  drawn: number = shown,
) {
  const restored = useRef<Saved | null>(null);
  const done = useRef(false);

  // Before paint, so the reader never sees the first window flash. The server render is always
  // the first window (history state does not exist there), so this runs after hydration or on a
  // client mount alike, and never makes the two disagree.
  useLayoutEffect(() => {
    const saved = readSaved(key);
    if (saved && saved.shown > REVEAL_STEP) {
      restored.current = saved;
      setShown(Math.min(saved.shown, Math.max(total, REVEAL_STEP)));
    } else {
      done.current = true;
    }
    // Once, on mount: the saved state belongs to the arrival, not to later renders.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The rows the window now holds are drawn: put the scroll back where the reader left it.
  useLayoutEffect(() => {
    const saved = restored.current;
    if (!saved || done.current || drawn < Math.min(saved.shown, total)) return;
    done.current = true;
    noteAppScroll();
    window.scrollTo(0, saved.scrollY);
  }, [drawn, total]);

  // Record the window when it changes (a press), and the scroll offset when the reader presses
  // anything on the page, which is the moment a row may open and the page be left. A write
  // from a settling scroll listener could land over a navigation already pending, so there is
  // none. Held back until the restore has run, so the first window never overwrites the saved one.
  const latest = useRef({ key, shown });
  const first = useRef(true);
  useEffect(() => {
    latest.current = { key, shown };
    const initial = first.current;
    first.current = false;
    if (!done.current && restored.current) return;
    if (initial && shown === REVEAL_STEP) return;
    mirrorState({ [FIELD]: { key, shown, scrollY: window.scrollY } });
  }, [key, shown]);

  useEffect(() => {
    const onPress = () => {
      if (!done.current && restored.current) return;
      if (latest.current.shown === REVEAL_STEP && readSaved(latest.current.key) === null) return;
      mirrorState({ [FIELD]: { ...latest.current, scrollY: window.scrollY } });
    };
    document.addEventListener("click", onPress, true);
    return () => document.removeEventListener("click", onPress, true);
  }, []);
}
