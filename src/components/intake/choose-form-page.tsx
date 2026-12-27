"use client";

// The Help me choose form's page, which gives way to the results' loading shapes the moment Find commanders is pressed
// (Hugh, 2026-12-26). The press is a Server Action that loads the pool before it redirects, and until then the form sat
// there with only its button working. The form stays mounted, hidden, so a press that is refused or fails brings back
// every answer, the reader's place on the page and their focus.
import { createContext, useCallback, useContext, useLayoutEffect, useRef, useState } from "react";

import { helpMeChooseCopy as copy } from "../../lib/copy/help-me-choose";
import { figureCount } from "../../lib/intake/present";
import { parseChooseParams, serializeChooseParams } from "../../lib/intake/params";
import { noteAppScroll } from "../../lib/ui/reveal";
import { useChoosePath } from "../commanders/place-paths";
import { windowToTop } from "../ui/scroll-reset";
import { ChooseHeader, RESULTS_COLUMN } from "./choose-header";
import { ResultsSkeleton } from "./choose-results";

/** What the pressed form asked for: its query, and whether a paid read was started (its rows hold room for reasons). */
export type ChooseSearch = { query: string; paid: boolean };

const SearchingContext = createContext<((search: ChooseSearch | null) => void) | null>(null);

/** Tells the page a search is under way, or (null) that the form is back. Null outside `ChooseFormPage`. */
export const useSearching = () => useContext(SearchingContext);

export function ChooseFormPage({ children }: { children: React.ReactNode }) {
  const [search, setSearch] = useState<ChooseSearch | null>(null);
  const choose = useChoosePath();
  const formRef = useRef<HTMLDivElement>(null);
  const shapesRef = useRef<HTMLDivElement>(null);
  const leftAt = useRef<number | null>(null);

  const show = useCallback((next: ChooseSearch | null) => {
    if (next && leftAt.current === null) leftAt.current = window.scrollY;
    setSearch(next);
  }, []);

  const searching = search !== null;
  useLayoutEffect(() => {
    if (searching) {
      windowToTop();
      shapesRef.current?.focus({ preventScroll: true });
      return;
    }
    if (leftAt.current === null) return;
    const top = leftAt.current;
    leftAt.current = null;
    // Two presses are drawn, one per width: the one with a box is the one that was pressed.
    const presses = Array.from(formRef.current?.querySelectorAll<HTMLElement>('form button[type="submit"]') ?? []);
    (presses.find((b) => b.getClientRects().length > 0) ?? presses[0])?.focus({ preventScroll: true });
    if (window.scrollY === top) return;
    noteAppScroll();
    window.scrollTo(0, top);
  }, [searching]);

  const p = search && parseChooseParams(new URLSearchParams(search.query));
  return (
    <SearchingContext.Provider value={show}>
      {p ? (
        <div ref={shapesRef} tabIndex={-1} data-testid="choose-pressed" className="flex flex-col outline-none">
          <ChooseHeader
            back={{ href: `${choose}${serializeChooseParams({ ...p, notUsed: [], readId: null, results: false })}`, label: copy.results.back }}
            title={copy.results.title}
            sub={copy.results.sub}
            subPhone={copy.results.subPhone}
          />
          <div className={RESULTS_COLUMN}>
            {/* Not watched as a stuck page load: this is the wait for the press, before any navigation. */}
            <ResultsSkeleton watch={false} reasons={search.paid} figures={figureCount(p)} />
          </div>
        </div>
      ) : null}
      <div ref={formRef} className={p ? "hidden" : "contents"}>{children}</div>
    </SearchingContext.Provider>
  );
}
