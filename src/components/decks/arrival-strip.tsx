"use client";

// Arrival strip — state 13, §10 of the design table. A full-width band directly
// below the spine on the first render after a clean import.
//
// There is no "import complete" screen anywhere in this flow: the deck is the
// confirmation, and this one line is the only thing that says where it came from.

import Link from "next/link";
import { TOUCH_HIT_INLINE } from "../ui/touch-hit";
import { PendingReporter } from "../shell/pending-reporter";
import { deckImportCopy } from "../../lib/copy/deck-import";
import type { ArrivalPrintings } from "../../lib/decks/arrival";
import { preconsCopy } from "../../lib/copy/precons";
import type { PreconArrival } from "../../lib/precons/arrival-read";

const copy = deckImportCopy.arrival;

interface ArrivalStripProps {
  /** ✕: hides the receipt for the visit. The shell holds it; nothing is stored. */
  onDismiss: () => void;
  /** Lines that came over, not cards — the sentence below says "lines", and a
   *  single line can carry many copies. */
  importedLineCount: number;
  /** The import's printing counts (deck printings); null adds no clause. */
  printings?: ArrivalPrintings | null;
  /**
   * The ticked import's add (no-collection entry S10), read from the ledger for this reader; null when the import
   * added nothing. Present, the strip takes the precon start's three-line form at both widths.
   */
  added?: { entryId: string; copies: number } | null;
  /** The import left unresolved lines. Only an import that added cards draws a strip then: its head says what was
   *  added, never "came over clean", which the to-do card's unresolved row below it would contradict. */
  unresolved?: boolean;
  /** A deck brought over from a link: its card count and its address, which the sentence links to. */
  from?: { href: string; cards: number } | null;
}

export function ArrivalStrip({ onDismiss, importedLineCount, printings = null, added = null, unresolved = false, from = null }: ArrivalStripProps) {
  // The locale is pinned for the same reason src/lib/copy/commanders.ts pins
  // it: an unpinned toLocaleString renders "1.418" under a European locale.
  const n = importedLineCount.toLocaleString("en-US");
  if (added) {
    const own = copy.own;
    return (
      <ArrivalBand
        onDismiss={onDismiss}
        lines={{
          head: unresolved
            ? printings
              ? own.headUnresolvedWithPrintings(added.copies, printings.kept, printings.notOwned)
              : own.headUnresolved(added.copies)
            : printings ? own.headWithPrintings(n, printings.kept, printings.notOwned) : own.head(n),
          body: unresolved ? own.bodyUnresolved : own.body(added.copies),
          meta: own.meta,
          link: { href: `/collection/history?entry=${added.entryId}`, label: own.history },
        }}
      />
    );
  }
  if (from) {
    return (
      <ArrivalBand
        onDismiss={onDismiss}
        text={
          <>
            {copy.cleanLink(from.cards.toLocaleString("en-US"), printings?.kept ?? 0, printings?.notOwned ?? 0)}
            <a href={from.href} target="_blank" rel="noreferrer" className={`${TOUCH_HIT_INLINE} rounded-[3px] text-[color:var(--accent-text)] underline underline-offset-2`}>
              {copy.cleanLinkName}
            </a>
            {copy.cleanLinkEnd}
          </>
        }
      />
    );
  }
  return (
    // The phone takes the desktop sentence (deck messages A12): one line wherever it wraps.
    <ArrivalBand
      onDismiss={onDismiss}
      text={printings ? copy.cleanWithPrintings(n, printings.kept, printings.notOwned) : copy.clean(n)}
    />
  );
}

/**
 * The strip's shell, for any arrival that says where a deck came from: an import, in one line per
 * width, or a precon start, in three lines at both (its handoff's S2: a head, a body, a meta line).
 * It lasts the visit it arrived with: ✕ hides it for the visit and nothing is stored.
 */
export function ArrivalBand({ onDismiss, action, ...text }: {
  onDismiss: () => void;
  /** A press in the ✕'s place (Upgrade precon on the deck page, A2c call 1): the band then has no ✕ for the visit. */
  action?: React.ReactNode;
} & (
  | { text: React.ReactNode }
  | { lines: { head: string; body: string; /** The import's own receipt keeps its meta line; the precon's does not. */ meta?: string; /** A small link at the end of the body line (the precon start's History entry). */ link?: { href: string; label: string } } }
)) {
  return (
    <ArrivalBandShell align={"lines" in text ? "start" : "center"}>
      {/* The mark sits at the band's top-left, level with the head, when the band has several lines. */}
      <span
        aria-hidden
        className={`text-[12px] md:text-[14px] leading-none ${"lines" in text ? "mt-[3px]" : ""}`}
        style={{ color: "var(--success)" }}
      >
        ✓
      </span>
      {"lines" in text ? (
        // The import's own receipt keeps three lines (head, body, meta). The precon's has no meta line: its body is the
        // board's `.mt` line, mono and faint with History beside it, one line from md and two on the phone.
        <div className={`flex flex-1 flex-col gap-[3px] ${text.lines.meta ? "" : "md:flex-row md:flex-wrap md:items-baseline md:gap-x-[12px]"}`}>
          <p className="m-0 text-[13.5px] font-semibold text-[color:var(--fg)]">{text.lines.head}</p>
          <p
            className={
              text.lines.meta
                ? "m-0 text-[12.5px] leading-[1.55] text-[color:var(--fg-body)]"
                : "m-0 font-mono text-[11px] leading-[1.55] text-[color:var(--fg-faint)]"
            }
          >
            {text.lines.body}
            {text.lines.link ? (
              <>
                {" "}
                <Link href={text.lines.link.href} prefetch={false} className={`${TOUCH_HIT_INLINE} inline rounded-[3px] text-[color:var(--accent-text)] underline underline-offset-2`}>
                  {text.lines.link.label}
                  <PendingReporter href={text.lines.link.href} />
                </Link>
              </>
            ) : null}
          </p>
          {text.lines.meta ? <p className="m-0 font-mono text-[10.5px] text-[color:var(--fg-faint)]">{text.lines.meta}</p> : null}
        </div>
      ) : (
        <p className="flex-1 m-0 text-[13.5px]" style={{ color: "var(--fg-body)" }}>
          {text.text}
        </p>
      )}
      {action ?? <ArrivalDismiss onDismiss={onDismiss} />}
    </ArrivalBandShell>
  );
}

/**
 * Every arrival strip's dismiss (no-collection entry R2, Hugh's audit): the ✕ alone at both widths, named for a
 * screen reader. A 44px press on the phone and 32px on desktop, its negative margins taking back what the press adds,
 * so the band keeps the height its text gives it.
 */
export function ArrivalDismiss({ onDismiss, label = copy.dismiss }: { onDismiss: () => void; label?: string }) {
  return (
    <button
      type="button"
      onClick={onDismiss}
      aria-label={label}
      className="flex h-[44px] w-[44px] flex-none cursor-pointer items-center justify-center bg-transparent border-0 p-0 -my-[12px] -mr-[12px] ml-auto text-[12px] md:h-[32px] md:w-[32px] md:-my-[6px] md:-mr-[8px] md:text-[13px] text-[color:var(--fg-faint)] md:hover:text-[color:var(--accent-text)] transition-colors focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-[color:var(--accent)] focus-visible:-outline-offset-[6px] md:focus-visible:outline-offset-0 focus-visible:rounded-[8px]"
    >
      <span aria-hidden>✕</span>
    </button>
  );
}

/** The band itself: full width under the header, on the rail's ground. Shared with the precon
 *  suggestion (R3 audit finding 5), so two strips under one header never differ. */
export function ArrivalBandShell({ children, align = "center", gap = "gap-[9px] md:gap-[11px]" }: {
  children: React.ReactNode;
  align?: "center" | "start";
  /** The precon band with Upgrade precon draws its own (A2c: 12px on a phone, 14px from md); every receipt keeps the shipped one. */
  gap?: string;
}) {
  return (
    <div
      className={`relative flex ${align === "center" ? "items-center" : "items-start"} ${gap} px-[16px] py-[10px] md:px-[30px] md:py-[12px]`}
      style={{ background: "var(--surface-rail)", borderBottom: "1px solid var(--border)" }}
    >
      {children}
    </div>
  );
}

/** The strip after a precon start (precons S2, S2b): where the deck came from, what you own of it, and, when the
 *  start also added the box to the collection, that it did and where History keeps it. One band, not two. */
export function PreconArrivalBand({ onDismiss, arrival, added = null, action }: {
  onDismiss: () => void;
  /** Upgrade precon's press in the ✕'s place, while the deck can take an upgrade (A2c). */
  action?: React.ReactNode;
  arrival: PreconArrival;
  /** The start's collection add, read from the ledger for this reader; null when it added nothing. */
  added?: { entryId: string } | null;
}) {
  const c = preconsCopy.arrival;
  return (
    <ArrivalBand
      onDismiss={onDismiss}
      action={action}
      lines={{
        head: c.head(arrival.name),
        // The shorter receipt: what you own, and no line about Shopping or the set's printings.
        body: added
          ? c.added(arrival.cards, arrival.unmapped)
          : arrival.owned === arrival.of
            ? c.bodyAll(arrival.unmapped)
            : c.bodyShort(arrival.unmapped, arrival.owned, arrival.of),
        ...(added ? { link: { href: `/collection/history?entry=${added.entryId}`, label: c.history } } : {}),
      }}
    />
  );
}
