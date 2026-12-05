"use client";

// The Maybeboard press in card details (handoff Q1): the same mark and words as the quick-add cell, in the details'
// box row. Drawn only for a card the deck does not hold, on the reader's own deck (the handle is null elsewhere).
// Pressing sends the card and the lit state answers in place; pressing the lit state takes it back off, as the quick-add cell does.

import { maybeCopy } from "../../lib/copy/maybe";
import { useDeckMaybe } from "../decks/deck-maybe-handle";
import { MaybeMark } from "../decks/maybe-mark";

export function CardModalMaybe({ oracleId, name }: { oracleId: string; name: string }) {
  const maybe = useDeckMaybe();
  if (!maybe) return null;
  const onBoard = maybe.holds(oracleId);
  const busy = maybe.pressing === oracleId;
  return (
    <div className="px-5 md:px-0 py-2">
      <button
        type="button"
        data-maybe-detail
        aria-label={onBoard ? maybeCopy.onBoardAria(name) : maybeCopy.sendAria(name)}
        aria-disabled={busy || undefined}
        onClick={() => {
          if (busy) return;
          if (onBoard) maybe.unpark({ oracleId, name });
          else maybe.park({ oracleId, name }, "details");
        }}
        className={`inline-flex items-center gap-2 min-h-[44px] md:min-h-[36px] px-3 rounded-[7px] text-[13px] transition-colors border ${
          onBoard
            ? "text-[var(--accent-text)] bg-[color-mix(in_oklab,var(--accent)_18%,transparent)] border-[var(--accent)]"
            : "text-[var(--fg-muted)] bg-transparent border-[var(--border)]"
        } ${busy ? "opacity-50" : ""}`}
      >
        <MaybeMark size={16} />
        <span>{onBoard ? maybeCopy.onBoard : maybeCopy.send}</span>
      </button>
    </div>
  );
}
