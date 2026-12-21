"use client";

// New deck's partner list, read for the commander picked. The screen a commander's page opens is handed the same list with
// the page (`loadPartnerChoices`); the picker does not know the commander until the press, so it reads it then.

import { useEffect, useState } from "react";
import { partnerChoicesAction } from "../../app/decks/new/partner-actions";
import { OFFER_SETTLE_MS } from "../../lib/guided/choice";
import type { PartnerChoices } from "../../lib/decks/partner-choices";
import { captureClientError } from "../../lib/sentry/capture-client";

type Read = { id: string; attempt: number; choices: PartnerChoices | null; failed: boolean };

/**
 * `commanderId` is null for a commander that cannot pair. `owned` is the list the picker already holds, which stands in when
 * the read fails: the player's own partners, with no marks and nothing to buy.
 */
export function usePartnerChoices(commanderId: string | null, owned: PartnerChoices | null) {
  const [read, setRead] = useState<Read | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (commanderId === null) return;
    let live = true;
    // Server Actions run one at a time, so the read waits for the pick to settle, as the Guided offer's does.
    const timer = setTimeout(() => {
      partnerChoicesAction(commanderId)
        .then((choices) => ({ choices, failed: false }))
        .catch((err: unknown) => { captureClientError("deck.partner-list", err); return { choices: null, failed: true }; })
        .then((r) => { if (live) setRead({ id: commanderId, attempt, ...r }); });
    }, OFFER_SETTLE_MS);
    return () => { live = false; clearTimeout(timer); };
  }, [commanderId, attempt]);

  const current = commanderId !== null && read?.id === commanderId ? read : null;
  const stand = owned && owned.yours.length > 0 ? owned : null;
  return {
    reading: commanderId !== null && current?.attempt !== attempt,
    failed: current?.failed === true,
    /** Null until the first read answers, when nothing pairs, or when it failed and the player owns none. */
    choices: current === null ? null : current.failed ? stand : current.choices,
    /** Read the list again, keeping what is shown until it answers. */
    again: () => setAttempt((n) => n + 1),
  };
}
