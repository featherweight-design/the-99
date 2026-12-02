import { useEffect, useRef, useState } from "react";

/** How long a search box waits after the last keystroke before the list under it filters. */
export const SEARCH_DEBOUNCE_MS = 250;

/**
 * A text field whose value is live while the work it drives waits. `text` is what the input shows and moves on every
 * keystroke; `commit` runs once the typing has paused for `ms`. When `value` (the committed value) changes from outside,
 * by a Clear press or Clear all, the field takes it at once and any pending commit is dropped, so a late timer cannot
 * put the old text back.
 */
export function useDebouncedField(value: string, commit: (next: string) => void, ms = SEARCH_DEBOUNCE_MS) {
  const [text, setText] = useState(value);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // The latest commit, read when the timer fires: it closes over the filters of that moment, not of the keystroke.
  const latest = useRef(commit);
  useEffect(() => {
    latest.current = commit;
  });
  // The committed value moved: take it during render (a state adjustment, not an effect) and drop the pending commit.
  const [seen, setSeen] = useState(value);
  // What this field last committed: the parent echoing it back is not an outside change, and must not overwrite a
  // keystroke typed between the commit and the echo.
  const [committed, setCommitted] = useState<string | null>(null);
  if (seen !== value) {
    setSeen(value);
    if (value !== committed) {
      setText(value);
      setCommitted(null);
    }
  }
  const committedRef = useRef<string | null>(null);
  useEffect(() => {
    if (value === committedRef.current) return;
    committedRef.current = null;
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  }, [value]);
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);
  const change = (next: string) => {
    setText(next);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      timer.current = null;
      setCommitted(next);
      committedRef.current = next;
      latest.current(next);
    }, ms);
  };
  /** Commits now, for a press that must not wait (Clear). */
  const flush = (next: string) => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    setText(next);
    setCommitted(next);
    committedRef.current = next;
    latest.current(next);
  };
  return { text, change, flush };
}
