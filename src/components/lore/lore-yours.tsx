"use client";

// The signed-in reader's own lines on a Card of the week piece (Lore handoff A3, readiness clarification 7). The page is
// public and the same for every visitor, so these come from the reader's browser: one GET to `/api/lore-yours` per
// printing, shared by both lines. Signed out the proxy refuses it (a 404 to a fetch), and nothing draws (A1). Only an
// answer is kept for the tab; a refusal or failure is asked again next time (after signing in, say).

import { useEffect, useState } from "react";
import { loreCopy as copy } from "../../lib/copy/lore";
import { captureClientError } from "../../lib/sentry/capture-client";

type Yours = { copies: number; decks: string[]; artistCards: number };

const asked = new Map<string, Promise<Yours | null>>();

function ask(printing: string): Promise<Yours | null> {
  let p = asked.get(printing);
  if (!p) {
    p = fetch(`/api/lore-yours?printing=${encodeURIComponent(printing)}`, { redirect: "manual", credentials: "same-origin" })
      .then((r) => (r.ok ? (r.json() as Promise<Yours | null>) : null))
      .catch((error: unknown) => {
        captureClientError("lore-yours", error);
        return null;
      })
      .then((y) => {
        if (!y) asked.delete(printing);
        return y;
      });
    asked.set(printing, p);
  }
  return p;
}

/** For tests: forget every answer. */
export function forgetLoreYours() {
  asked.clear();
}

function useYours(printing: string): Yours | null {
  const [yours, setYours] = useState<Yours | null>(null);
  useEffect(() => {
    let live = true;
    void ask(printing).then((y) => live && setYours(y));
    return () => {
      live = false;
    };
  }, [printing]);
  return yours;
}

/** "You own 2 · in Spellslinger Showcase", under the card's set line. Nothing when the reader has none and no deck runs it. */
export function LoreOwned({ printing }: { printing: string }) {
  const y = useYours(printing);
  if (!y || (y.copies === 0 && y.decks.length === 0)) return null;
  return (
    <p data-testid="lore-owned" className="m-0 text-[13px] leading-[1.5] text-[color:var(--fg-muted)]">
      <span className="text-[color:var(--accent-text)]">{copy.youOwn(y.copies)}</span>
      {y.decks.length > 0 ? copy.inDecks(y.decks.join(", ")) : null}
    </p>
  );
}

/** " 3 of their cards are in your collection.", run on inside The artist box's "Painted this week's card." line. Nothing at none. */
export function LoreArtistCount({ printing }: { printing: string }) {
  const y = useYours(printing);
  if (!y || y.artistCards === 0) return null;
  return (
    <span data-testid="lore-artist-count">
      {" "}
      {y.artistCards === 1 ? copy.artistCardsOne : copy.artistCards(y.artistCards)}
    </span>
  );
}
