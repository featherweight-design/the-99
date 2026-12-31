"use client";
import Link from "next/link";
import { useCallback, useSyncExternalStore } from "react";
import { newCardsCopy as copy } from "../../lib/copy/new-cards";
import type { NewCardsLine } from "../../lib/new-cards/line";
import { DEFAULT_RANGE, newCardsHref } from "../../lib/new-cards/range";
import { FitsGlyph } from "../cards/fits-glyph";
import { ArrivalDismiss } from "../decks/arrival-strip";
import { PendingReporter } from "../shell/pending-reporter";
import { GhostButton } from "../ui/button";
import { readRaw, subscribeToKey, writeRaw } from "../ui/local-store";

/** Holds the arrival time of the newest card the reader has closed the line on: a newer card brings the line back. */
export const NEW_CARDS_CLOSED_KEY = "the99.newCards.closed";
const subscribe = (onChange: () => void) => subscribeToKey(NEW_CARDS_CLOSED_KEY, onChange);

/**
 * The line above the Collection list (handoff C8). `kept`: the list is on In no deck, where the line always stands and has no
 * ✕, so the page can always be reached.
 */
export function NewCardsStrip({ line, kept = false }: { line: NewCardsLine; kept?: boolean }) {
  // The server cannot know what this browser closed, so it draws no line rather than one that vanishes at hydration.
  const closed = useSyncExternalStore(subscribe, () => Number(readRaw(NEW_CARDS_CLOSED_KEY) ?? 0) >= line.newest, () => true);
  const close = useCallback(() => writeRaw(NEW_CARDS_CLOSED_KEY, String(line.newest)), [line.newest]);
  if ((closed || line.range !== DEFAULT_RANGE) && !kept) return null;
  const href = newCardsHref(line.range);
  return (
    <div data-new-cards-line className="mx-[12px] mt-[12px] flex items-center rounded-[10px] border border-solid border-[color:var(--border-strong)] bg-[color:var(--surface-raised)] px-[14px] text-[color:var(--fg)] md:mx-[34px] md:mt-[14px] md:min-h-[54px] md:gap-[14px] md:px-[16px]">
      {/* Phone: one row, and the whole of it up to the ✕ is one press. */}
      <Link href={href} className="flex min-h-[44px] min-w-0 flex-1 items-center gap-[10px] py-[6px] text-[14px] leading-[1.4] md:hidden">
        <span className="min-w-0 flex-1 text-balance">{copy.strip.line(line.cards)}</span>
        <span className="flex-none text-[13px] font-semibold text-[color:var(--accent-text)]">{copy.strip.press} <span aria-hidden>›</span></span>
        <PendingReporter href={href} />
      </Link>
      <span className="hidden flex-none md:block"><FitsGlyph /></span>
      <p className="m-0 hidden min-w-0 flex-1 text-[14px] md:block">{copy.strip.line(line.cards)}</p>
      <GhostButton href={href} className="hidden h-[34px] min-h-0 flex-none items-center rounded-[9px] px-[14px] text-[13px] font-semibold md:inline-flex">{copy.strip.press}</GhostButton>
      {kept ? null : <ArrivalDismiss onDismiss={close} label={copy.strip.dismiss} />}
    </div>
  );
}
