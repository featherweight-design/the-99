"use client";

// The picker's second slot — decisions 17 and 20.
//
// One slot serving both of create-picker's modes, drawn in the Selected sidebar
// on desktop and in the scrolling flow on a phone. It never lives in the dock:
// the dock is summary and button only, and anything else there moves its height
// under a thumb.
//
// State A — absent — is the caller's: the slot draws only where a partner is
// possible, so the caller gates on `addAbility` and this component is handed
// the resolved ability. That keeps one computation deciding both the slot and the
// `Commander` / `Partner` eyebrows, which appear with the slot and never before
// it, and it is what leaves a single-commander sidebar pixel-identical to today.

import type { ReactNode } from "react";
import { held, waiting } from "../ui/pending-mark";
import { CommanderThumb } from "../ui/commander-thumb";
import { deckImportCopy } from "../../lib/copy/deck-import";
import { partnerAddCopy } from "../../lib/copy/partner-add";
import { partnerAbilityLabel, secondNoun, type PartnerAbility } from "../../lib/decks/partner";

const copy = deckImportCopy.commander;

/**
 * The partner as this slot draws it. `caption` arrives as finished copy rather
 * than as a flag to interpret — the same contract `PickerRow` uses, and what
 * lets state C's `Proposed · from your list, line 2` and a create-mode pick's
 * identity line share one plate.
 */
export type PartnerSlotCard = {
  name: string;
  colorIdentity: string[];
  imageUri: string | null;
  caption: string;
  /**
   * The accessible name of the whole proposal, so a screen reader hears that it
   * is reversible before it hears the name. Finished by the caller for the same
   * reason `caption` is: only the caller knows whether this partner came from a
   * paste or was picked like any other row.
   */
  ariaLabel: string;
  /** A partner to buy carries its buy tag, one other decks hold its count-only marker, under the caption. */
  mark?: ReactNode;
};

type PartnerSlotProps = {
  primaryName: string;
  ability: PartnerAbility;
  partner: PartnerSlotCard | null;
  /** How many of the listed commanders `canPair` with the primary. */
  pairableCount: number;
  /** The empty slot's line, where the caller's list holds more than the player's own. Finished copy. */
  emptyLine?: string;
  onAdd: () => void;
  onChange: () => void;
  onRemove: () => void;
  /** The create is on its way: the presses keep their look and are held (pending pattern K1, K4). The caller guards the press. */
  held?: boolean;
  /** The list the press asked for is on its way (K1, K4): the pressed button draws the busy edge. */
  busy?: boolean;
};

// Dashed means not settled — the app's existing vocabulary for a soft claim, and
// a line style rather than an alpha fade, so it reads in greyscale. Carried by
// the EMPTY plate alone now: a partner is optional throughout and Create is
// never blocked on it, but a slot that holds one is settled, and drawing the dash
// over a filled thumb said the opposite while also giving that thumb two edges.
/** The EMPTY slot alone. It matches the thumb's box so the row does not move
    when a partner arrives, and keeps the dashed border it always had — the app's
    own vocabulary for an unsettled claim, shared with Building's chip. A filled
    slot draws `CommanderThumb` and no dash. */
const EMPTY_PLATE =
  "w-[44px] h-[62px] flex-none rounded-[6px] border border-dashed border-[color:var(--border-dashed)]";

export function PartnerSlot({
  primaryName,
  ability,
  partner,
  pairableCount,
  emptyLine,
  onAdd,
  onChange,
  onRemove,
  held: isHeld = false,
  busy = false,
}: PartnerSlotProps) {
  const noun = secondNoun(ability);
  const opens = busy ? waiting(true) : held(isHeld);
  const add = partnerAddCopy.section.title(ability.kind);
  return (
    <div data-partner-box="" style={{ marginTop: 16, paddingTop: 16, borderTop: "1px solid var(--border)" }}>
      <p
        className="font-mono uppercase"
        style={{
          fontSize: 9.5,
          letterSpacing: "0.12em",
          color: "var(--fg-faint)",
          marginBottom: 7,
        }}
      >
        {copy.partnerLabel(noun)}
      </p>

      {partner ? (
        <>
          <div
            role="group"
            aria-label={partner.ariaLabel}
            className="flex items-center gap-[11px] min-h-[44px]"
          >
            {/* The filled slot draws the app's row thumb and nothing of its
                own. It keeps no dashed border: the dash says *no partner yet*,
                and a slot holding one is not an unsettled claim. The empty plate
                below still carries it, which is the whole point of the
                vocabulary. */}
            <CommanderThumb
              imageUri={partner.imageUri}
              colorIdentity={partner.colorIdentity}
            />
            <div className="min-w-0 flex-1">
              <p
                className="font-display font-semibold"
                style={{ fontSize: 13.5, lineHeight: 1.25, color: "var(--fg)", margin: 0 }}
              >
                {partner.name}
              </p>
              <p
                className="font-mono"
                style={{
                  fontSize: 10,
                  lineHeight: 1.4,
                  color: "var(--fg-faint)",
                  marginTop: 4,
                  marginBottom: 0,
                }}
              >
                {partner.caption}
              </p>
              {partner.mark && <span className="mt-[5px] flex">{partner.mark}</span>}
            </div>
          </div>
          {/* Text, not buttons with fills, and neither is accent: refresh
              decision 3 reserves accent for `in use` and `to buy`, and a
              proposal is neither. */}
          <div className="flex gap-[14px]" style={{ marginTop: 9 }}>
            <button
              type="button"
              onClick={onChange}
              {...opens}
              className="font-mono text-[11px] text-[color:var(--fg-body)] border-b border-b-[color:var(--border-strong)] border-[color:var(--border-strong)]"
            >
              {copy.change}
            </button>
            <button
              type="button"
              onClick={onRemove}
              {...held(isHeld)}
              className="font-mono text-[11px] text-[color:var(--fg-faint)] border-b border-b-[color:var(--border)] border-[color:var(--border)]"
            >
              {copy.remove}
            </button>
          </div>
        </>
      ) : (
        // Still drawn at a pairable count of zero. The commander can pair; the
        // player just owns nothing to pair it with, and that is a collection
        // fact rather than a disabled control.
        <button
          type="button"
          onClick={onAdd}
          {...opens}
          aria-label={copy.addPartnerAria(add, primaryName)}
          className="w-full rounded-[6px] flex items-center gap-[11px] min-h-[44px] text-left"
        >
          <span className={EMPTY_PLATE} />
          <span className="min-w-0 flex-1">
            <span
              className="block font-display font-semibold"
              style={{ fontSize: 13.5, lineHeight: 1.25, color: "var(--fg)" }}
            >
              {add}
            </span>
            {/* The ability verbatim, then the count: the card's own words for
                why this deck may have two, rather than ours. */}
            <span
              className="block text-balance font-mono"
              style={{ fontSize: 10, lineHeight: 1.4, color: "var(--fg-faint)", marginTop: 4 }}
            >
              {emptyLine ?? (pairableCount === 0
                ? copy.partnerNoneOwned(partnerAbilityLabel(ability), noun)
                : copy.partnerAvailable(partnerAbilityLabel(ability), pairableCount, noun))}
            </span>
          </span>
        </button>
      )}
    </div>
  );
}
