"use client";
// The commander page's synergy selection — the oracle ids the player has picked
// out of the synergy panel.
//
// It lives in a provider rather than in detail.tsx's own state so that
// detail.tsx stays a server component: that file imports from
// src/lib/collection/browse.ts, whose own first import is drizzle-orm, and
// resting a page on tree-shaking to keep the ORM out of the browser is thinner
// than it looks. The pattern here follows card-detail-provider.tsx, which
// already solves the same problem for the card modal.
//
// Task 7's promise line, Clear-selection control and Build href read the same
// state through `useSynergySelection` as siblings of the panel, which is why the
// state is context and not a prop threaded down one branch.

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import Link from "next/link";
import { deckBodySize } from "../../lib/decks/deck-size";
import { MAX_SELECTION } from "../../lib/decks/selection-param";
import { synergyCopy } from "../../lib/copy/synergy-discovery";
import { guidedBuildCopy } from "../../lib/copy/guided-build";
import { SynergyPanel } from "./synergy-panel";
import type { SynergyCard } from "../../lib/commanders/synergy-cards";
import { PendingReporter } from "../shell/pending-reporter";
import { ArrowLabel } from "../ui/chevron";
import { PRIMARY } from "../ui/button";
import { TOUCH_HIT_INLINE } from "../ui/touch-hit";
import { ringFocus } from "../feed/dismiss";
import { useDockClearance } from "../shell/dock-clearance";

type SynergySelectionValue = {
  /** Oracle ids currently picked. */
  selected: Set<string>;
  /** Add the id when it is absent, drop it when it is present. */
  toggle: (oracleId: string) => void;
  /** Drop every pick. */
  clear: () => void;
};

const SynergySelectionContext = createContext<SynergySelectionValue | null>(null);

export function useSynergySelection(): SynergySelectionValue {
  const ctx = useContext(SynergySelectionContext);
  if (!ctx) {
    throw new Error("useSynergySelection must be used inside a SynergySelectionProvider");
  }
  return ctx;
}

export function SynergySelectionProvider({ children }: { children: ReactNode }) {
  const [selected, setSelected] = useState<Set<string>>(new Set());

  // The picker honours the same bound the build does. `sanitizeSelection` caps
  // the URL at MAX_SELECTION, so a longer selection would show a pick count and
  // a promise the build could not keep, and would carry the surplus in a Build
  // href long enough to be refused before it arrived. Removing always works;
  // only adding past the bound is refused.
  const toggle = useCallback((oracleId: string) => {
    setSelected((prev) => {
      if (prev.has(oracleId)) {
        const next = new Set(prev);
        next.delete(oracleId);
        return next;
      }
      if (prev.size >= MAX_SELECTION) return prev;
      return new Set(prev).add(oracleId);
    });
  }, []);

  const clear = useCallback(() => setSelected(new Set()), []);

  const value = useMemo<SynergySelectionValue>(
    () => ({ selected, toggle, clear }),
    [selected, toggle, clear],
  );

  return (
    <SynergySelectionContext.Provider value={value}>{children}</SynergySelectionContext.Provider>
  );
}

// ─── SynergySelection — promise line + clear control ─────────────────────────
//
// Pure over its props; no provider dependency. Returns null at zero selection
// so the commander page says nothing about picks until one is made.

type SelectedCardRef = { oracleId: string; owned: boolean };

type SynergySelectionProps = {
  selectedCards: SelectedCardRef[];
  onClear: () => void;
};

// Desktop's column only: the phone's picks line lives in CommanderBuildDock's summary.
export function SynergySelection({ selectedCards, onClear }: SynergySelectionProps) {
  const picked = selectedCards.length;
  if (picked === 0) return null;

  // The page no longer promises how the deck is built (guided build, call 4): the new-deck screen offers the choice, and
  // every option keeps the picks, so the line says only where they go.
  const unownedCount = selectedCards.filter((c) => !c.owned).length;
  const promiseFontSize = 10.5;
  const promiseNode = guidedBuildCopy.commander.picks(picked);

  return (
    <div
      className="flex flex-col"
      style={{ marginTop: 12 }}
    >
      <span
        className="font-mono text-center text-[color:var(--fg-body)]"
        style={{ fontSize: promiseFontSize, lineHeight: 1.5 }}
      >
        {promiseNode}
      </span>
      {unownedCount > 0 && (
        <span
          className="font-mono text-center text-[var(--warning)]"
          style={{ fontSize: promiseFontSize, lineHeight: 1.5 }}
        >
          {synergyCopy.select.promiseUnowned(String(unownedCount))}
        </span>
      )}
      <button
        type="button"
        aria-label={synergyCopy.select.clearAria(String(picked))}
        onClick={onClear}
        className="font-mono text-center bg-transparent border-0 p-0 cursor-pointer text-[color:var(--accent-text)] text-[11px]"
        style={{ marginTop: 8 }}
      >
        {synergyCopy.select.clear(String(picked))}
      </button>
    </div>
  );
}

// ─── SelectableSynergySelection — bridge from provider to the UI ──────────────
//
// Reads selection state from the provider and passes it as props to
// SynergySelection. The card list is needed to reconstruct the owned flags on
// the selected ids (only the oracle id is in the Set).

export function SelectableSynergySelection({ cards }: { cards: SynergyCard[] }) {
  const { selected, clear } = useSynergySelection();
  const selectedCards = cards.filter((c) => selected.has(c.oracleId));
  return <SynergySelection selectedCards={selectedCards} onClear={clear} />;
}

// ─── SelectableBuildButton — dynamic Build href from provider ─────────────────
//
// Renders the "Start a deck →" link whose href carries the selected oracle
// ids. At zero selection the href is byte-identical to what detail.tsx shipped.
// The className prop lets the caller match the existing PrimaryButton styles.

export function SelectableBuildButton({
  oracleId,
  className,
}: {
  oracleId: string;
  className?: string;
}) {
  const { selected } = useSynergySelection();
  // Encoded rather than interpolated raw: both values are oracle ids today, but
  // a query string built by concatenation is one upstream id-format change away
  // from breaking, and the redirect path already encodes.
  const params = new URLSearchParams({ commander: oracleId });
  if (selected.size > 0) params.set("select", [...selected].join(","));
  const buildHref = `/decks?${params}`;
  return (
    <Link href={buildHref} className={className}>
      <ArrowLabel>{guidedBuildCopy.commander.press}</ArrowLabel>
      <PendingReporter href={buildHref} />
    </Link>
  );
}

// ─── CommanderBuildDock — phone Start a deck, pinned over the tab bar ─────────
//
// The phone's Start a deck sat at the very end of the page, so a reader who never
// scrolled past EDHREC synergy never saw it (Hugh, 2026-12-20). It now takes the
// app's one pinned-foot shape, the precon page's Start dock and New deck's Create
// dock: fixed on --tabbar-h, --bg ground, --border hairline on top, 10/16/12
// padding, a one-line mono summary, then the full-width 48px press. The summary
// says what the press acts on: the commander and its identity before any pick
// (New deck's own dockSummary), the picks and their Clear once there are some,
// and the unowned count under that, the dock's only second line.
//
// The dock reserves its own height in flow (a fixed bar reserves none, and the
// last synergy row would sit under it) and publishes it for the Fan Content
// notice through useDockClearance.

export function CommanderBuildDock({
  oracleId,
  cards,
  summary,
}: {
  oracleId: string;
  cards: SynergyCard[];
  /** "Thranduil, the Elvenking · Sultai": what the press starts, before any pick. */
  summary: string;
}) {
  const { selected, clear } = useSynergySelection();
  const picked = cards.filter((c) => selected.has(c.oracleId));
  const unowned = picked.filter((c) => !c.owned).length;
  const dockRef = useRef<HTMLDivElement>(null);
  const pressRef = useRef<HTMLDivElement>(null);
  const [reserve, setReserve] = useState(0);
  // Clear takes its own button away, so focus goes on to the press beside it rather than falling to the page. It rings
  // only when Clear was pressed from the keyboard (focus rule F5): `:focus-visible` does not match a scripted focus, so
  // the ring rides the `data-ring` marker (`ringFocus`), as the feed ✕ does.
  const onClear = (e: React.MouseEvent<HTMLButtonElement>) => {
    const byKey = e.detail === 0;
    clear();
    const link = pressRef.current?.querySelector("a");
    if (!link) return;
    if (byKey) ringFocus(link);
    else link.focus({ preventScroll: true });
  };
  useDockClearance(dockRef);
  useLayoutEffect(() => {
    const el = dockRef.current;
    if (!el) return;
    const write = () => setReserve(getComputedStyle(el).position === "fixed" ? Math.round(el.getBoundingClientRect().height) : 0);
    write();
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(write);
    observer?.observe(el);
    return () => observer?.disconnect();
  }, []);
  return (
    <>
      <div aria-hidden data-testid="commander-dock-reserve" className="sm:hidden flex-none" style={{ height: reserve }} />
      <div
        ref={dockRef}
        data-testid="commander-build-dock"
        className="sm:hidden fixed inset-x-0 bottom-[var(--tabbar-h)] z-20 flex flex-col border-x-0 border-b-0 border-t-[1px] border-solid border-t-[color:var(--border)] bg-[color:var(--bg)] p-[10px_16px_12px]"
      >
        <div className="mb-[7px] flex items-baseline gap-[12px] font-mono text-[10.5px]">
          <span className="min-w-0 flex-1 truncate text-[color:var(--fg-faint)]">
            {picked.length === 0 ? summary : guidedBuildCopy.commander.picks(picked.length)}
          </span>
          {picked.length > 0 && (
            <button
              type="button"
              aria-label={synergyCopy.select.clearAria(String(picked.length))}
              onClick={onClear}
              // The small-text-button treatment the page's Show all links take: a 44px hit on a coarse pointer that keeps
              // to the words' width, and a keyboard ring hugging the words (focus rule F1/F4).
              className={`${TOUCH_HIT_INLINE} flex-none cursor-pointer rounded-[3px] border-0 bg-transparent p-0 font-mono text-[10.5px] text-[color:var(--accent-text)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--accent)]`}
            >
              {synergyCopy.select.clear(String(picked.length))}
            </button>
          )}
        </div>
        {unowned > 0 && (
          <span className="mb-[7px] mt-[-3px] font-mono text-[10.5px] text-[var(--warning)]">
            {synergyCopy.select.promiseUnowned(String(unowned))}
          </span>
        )}
        {/* relative z-[1]: the press sits above Clear's 44px coarse-pointer hit, which reaches down past the summary
            line's 7px gap, so a tap on the press's top edge starts the deck rather than clearing the picks. */}
        <div ref={pressRef} className="relative z-[1] flex">
          <SelectableBuildButton
            oracleId={oracleId}
            className={`font-sans font-semibold transition-colors cursor-pointer ${PRIMARY} flex h-[48px] w-full items-center justify-center rounded-[10px] text-[14px] data-[ring]:outline-2 data-[ring]:outline-offset-2 data-[ring]:outline-[color:var(--accent)]`}
          />
        </div>
      </div>
    </>
  );
}

// ─── SelectableLiveAnnouncer — debounced ARIA live region ─────────────────────
//
// One region for the whole page; announces the pick count on settle.
// Placed once in the provider tree (detail.tsx mounts it once).

export function SelectableLiveAnnouncer({ cards }: { cards: SynergyCard[] }) {
  const { selected } = useSynergySelection();
  const picked = cards.filter((c) => selected.has(c.oracleId)).length;
  const total = deckBodySize(false);

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [announcement, setAnnouncement] = useState("");

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    const next = picked;
    debounceRef.current = setTimeout(() => {
      // At zero picks, clear the region so an assistive technology that replays
      // live regions on focus doesn't repeat a stale count.
      setAnnouncement(
        next === 0 ? "" : synergyCopy.select.announce(String(next), String(total)),
      );
    }, 500);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [picked, total]);

  return (
    <span className="sr-only" aria-live="polite" aria-atomic="true">
      {announcement}
    </span>
  );
}

/**
 * The thin bridge a server component mounts. SynergyPanel itself stays
 * prop-driven — it takes `selected` and `onToggle` and can be unit-tested with
 * no provider at all — and this is the only place that reads them from context.
 */
export function SelectableSynergyPanel({
  cards,
  ownedCount,
  edhrecTotal,
  width,
  newestAsOf,
}: {
  cards: SynergyCard[];
  ownedCount: number;
  edhrecTotal: number;
  width: "desktop" | "phone";
  /**
   * REQUIRED, with no default, on purpose.
   *
   * It defaulted to null and one of the two call sites in `detail.tsx` was never
   * given it — so the desktop panel priced nothing at all: `priceState(price,
   * null)` is `absent`, every row drew a bare `buy`, and the accessible name said
   * "available to buy" over a card with a live figure. The phone was correct, so
   * a diff review saw a threaded prop and the component tests, which hand it
   * straight to `SynergyRow`, never rendered the wiring that was missing.
   *
   * A default turns a missing prop into a wrong price. No default turns it into
   * a type error.
   */
  newestAsOf: Date | null;
}) {
  const { selected, toggle } = useSynergySelection();
  return (
    <SynergyPanel
      cards={cards}
      ownedCount={ownedCount}
      edhrecTotal={edhrecTotal}
      selected={selected}
      onToggle={toggle}
      width={width}
      newestAsOf={newestAsOf}
    />
  );
}
