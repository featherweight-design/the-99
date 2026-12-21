"use client";

// A new deck's second commander, once for both New deck screens (the picker, and the one a commander's page or a Help me
// choose result opens), so the slot, its line, its marks and where focus lands cannot differ by the way in.

import { useEffect, useRef } from "react";
import { commanderDisplayName } from "../../lib/cards/printed-name";
import { deckImportCopy } from "../../lib/copy/deck-import";
import { partnerAbilityLabel, secondNoun, type PartnerAbility } from "../../lib/decks/partner";
import type { PartnerChoices } from "../../lib/decks/partner-choices";
import type { OwnedLegalCommander } from "../../lib/decks/read";
import { AvailabilityMarker } from "../ui/availability-marker";
import { BuyTag } from "./buy-tag";
import { createRow } from "./commander-picker-row";
import { PartnerSlot } from "./partner-slot";

const copy = deckImportCopy.commander;

/** The picked partner's card, from either group. */
export function pickedPartner(choices: PartnerChoices | null, partnerId: string | null): OwnedLegalCommander | null {
  if (!choices || partnerId === null) return null;
  return [...choices.yours, ...choices.toBuy].find((p) => p.oracleId === partnerId) ?? null;
}

/** The empty slot's line: both groups' counts, or the one there is (the slot's own line when nothing is left to buy). */
function partnerLine({ ability, yours, toBuy }: PartnerChoices): string | undefined {
  if (toBuy.length === 0) return undefined;
  const label = partnerAbilityLabel(ability);
  const noun = secondNoun(ability);
  return yours.length === 0
    ? copy.partnerBuyOnly(label, toBuy.length, noun)
    : copy.partnerYoursAndBuy(label, yours.length, toBuy.length, noun);
}

export function PartnerChoiceSlot({ primaryName, ability, choices, partnerId, unread = false, busy = false, held, onOpen, onRemove }: {
  primaryName: string;
  ability: PartnerAbility;
  /** Null while the list is being read: the line then gives the ability alone. */
  choices: PartnerChoices | null;
  partnerId: string | null;
  /** The list could not be read and there is nothing to show in its place. */
  unread?: boolean;
  busy?: boolean;
  /** The create is on its way. The presses are guarded here. */
  held: boolean;
  onOpen: () => void;
  onRemove: () => void;
}) {
  const partner = pickedPartner(choices, partnerId);
  const claims = choices?.yours.find((p) => p.oracleId === partnerId)?.held ?? null;
  const toBuy = choices?.toBuy.find((p) => p.oracleId === partnerId) ?? null;
  const label = partnerAbilityLabel(ability);
  const open = () => { if (!held && !busy) onOpen(); };
  return (
    <PartnerSlot
      primaryName={primaryName}
      ability={ability}
      partner={partner ? {
        name: commanderDisplayName(partner), colorIdentity: partner.colorIdentity, imageUri: partner.imageUri,
        caption: createRow(partner).metaDesktop, ariaLabel: commanderDisplayName(partner),
        mark: toBuy ? <BuyTag variant="row" price={toBuy.price} newestAsOf={choices?.newestAsOf ?? null} />
          : claims ? <AvailabilityMarker nameless availability={claims} density="row" className="font-mono text-[10px]" /> : undefined,
      } : null}
      pairableCount={choices?.yours.length ?? 0}
      emptyLine={unread ? copy.partnerUnread(label) : choices ? partnerLine(choices) : label}
      onAdd={open}
      onChange={open}
      held={held}
      busy={busy}
      onRemove={() => { if (!held) onRemove(); }}
    />
  );
}

/**
 * Picking a partner and Remove each unmount the button pressed (or the one that opened the sheet), so focus goes to the
 * slot's first button in what replaced it, in the copy of the slot this width draws. Call the returned function as the
 * partner changes.
 */
export function useSlotFocus(partnerId: string | null): () => void {
  const wanted = useRef(false);
  useEffect(() => {
    if (!wanted.current) return;
    wanted.current = false;
    const slots = [...document.querySelectorAll<HTMLElement>("[data-partner-box]")];
    (slots.find((s) => s.getClientRects().length > 0) ?? slots[0])?.querySelector("button")?.focus({ preventScroll: true });
  }, [partnerId]);
  return () => { wanted.current = true; };
}
