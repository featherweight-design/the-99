"use client";

import { setStrategyFocus } from "../../app/decks/strategy-actions";
import type { Focus } from "../../lib/strategy/focus-pick";
import { useHeldPick } from "./use-held-pick";

/**
 * The deck's strategy focus, held for the visit and written through `setStrategyFocus`. Drawn at once on a press, put
 * back on a refusal; `null` is no focus, and two picks are one value (`toFocus`). The ordering rules are `useHeldPick`'s.
 */
export function useStrategyFocus(deckId: string, stored: Focus | null) {
  const { value, settled, revision, refused, pick } = useHeldPick<Focus | null>(deckId, stored, async (forDeck, key) => {
    const result = await setStrategyFocus(forDeck, key);
    return result.ok ? { ok: true, value: result.focus } : { ok: false };
  });
  return { focus: value, settled, settledRevision: revision, refused, setFocus: pick };
}
