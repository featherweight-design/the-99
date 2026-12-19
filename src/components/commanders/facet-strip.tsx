"use client";
// FacetStrip — the radiogroup of pills that filters the synergy row list.
// Pill order: All · Creatures · Instants & sorceries · Artifacts · Enchantments · Lands.
// Other never gets a pill — its rows are reachable through All.
// A zero-count facet is unavailable (commander page R1, K5): native `disabled` at 0.5, passed by the arrow keys,
// never disabled while chosen. A zero-count All is dropped, because the panel is never drawn when the full list
// is empty.

import type { CardFacet } from "../../lib/cards/facet";
import { synergyCopy } from "../../lib/copy/synergy-discovery";
import { SegmentedSwitch } from "../ui/segmented-switch";

// Fixed pill order per the brief.
const FACET_ORDER: Array<CardFacet | "all"> = [
  "all",
  "creature",
  "spell",
  "artifact",
  "enchantment",
  "land",
];

// Display label for each facet in the strip.
const FACET_LABEL: Record<CardFacet | "all", string> = {
  all: synergyCopy.facet.all,
  creature: synergyCopy.facet.creatures,
  spell: synergyCopy.facet.spells,
  artifact: synergyCopy.facet.artifacts,
  enchantment: synergyCopy.facet.enchantments,
  land: synergyCopy.facet.lands,
  other: "", // never shown
};

export function FacetStrip({
  counts,
  selected,
  onSelect,
}: {
  counts: Record<CardFacet | "all", number>;
  selected: CardFacet | "all";
  onSelect: (f: CardFacet | "all") => void;
}) {
  // The pills a player can actually reach, resolved before the render so the
  // roving tab stop and the arrow wrap both count the same list. "Other" never
  // gets a pill, and a zero-count "All" is dropped because the panel is only
  // drawn when the full list is non-empty.
  const shown = FACET_ORDER.filter(
    (facet) => facet !== "other" && !(facet === "all" && counts[facet] === 0),
  );

  // A radiogroup (segmented switch 3b): one tab stop, and the arrows, Home and End move the choice and the focus
  // together. Every pill is drawn alike: the dashed All and the accent ring went with the loose pills (d9, 2026-10-15).
  // The default size keeps the 44px phone floor, since a facet is the only route to its filter, and the well scrolls
  // sideways rather than wrapping, at any width the row overruns (R3 §2).
  return (
    <SegmentedSwitch<CardFacet | "all">
      kind="radio"
      scroll
      ariaLabel={synergyCopy.facet.groupAria}
      segments={shown.map((facet) => {
        const label = FACET_LABEL[facet];
        const countStr = String(counts[facet]);
        return {
          value: facet,
          ariaLabel: synergyCopy.facet.itemAria(label, countStr),
          // A type with no cards here is unavailable: it dims and takes no press (commander page R1, K5).
          disabled: counts[facet] === 0,
          label:
            facet === "spell" ? (
              <>
                <span className="md:hidden">{synergyCopy.facet.spellsShort}</span>
                <span className="hidden md:inline">{label}</span>
              </>
            ) : (
              label
            ),
          count: <span className="font-mono text-[10px] text-[color:var(--fg-faint)] md:text-[10.5px]">{countStr}</span>,
        };
      })}
      value={selected}
      onChange={onSelect}
    />
  );
}
