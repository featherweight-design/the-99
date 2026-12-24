"use client";

// A new deck's partner list, the one sheet New deck and the screen a commander's page or a Help me choose result opens both
// use: New deck's own rows. The player's own lead, then the partners to buy with their price. A press on a row picks and closes.
// An owned partner other decks hold reads `none free`, never the deck's name (Hugh, 2026-12-19).
// Past a screenful it draws the picker's search and holds one height while the list narrows (steady sheets S1); a short
// list fits its content (S3).

import { useState, type ReactNode } from "react";
import { addPanelCopy } from "../../lib/copy/decks-builder";
import { deckImportCopy } from "../../lib/copy/deck-import";
import { secondNoun, type SecondNoun } from "../../lib/decks/partner";
import type { PartnerChoices, PartnerOwned, PartnerToBuy } from "../../lib/decks/partner-choices";
import type { OwnedLegalCommander } from "../../lib/decks/read";
import { escapeDismisses } from "../../lib/ui/search-dismiss";
import { SocialModal } from "../social/social-modal";
import { AvailabilityMarker } from "../ui/availability-marker";
import { SheetGroupHeading } from "../ui/sheet-group";
import { SearchField } from "../ui/text-field";
import { BuyTag } from "./buy-tag";
import { CommanderPickerRow, createRow } from "./commander-picker-row";
import { foldName, foldQuery } from "../../lib/cards/fold-name";

const copy = deckImportCopy.commander;
/** The list is searched past this many partners. */
export const PARTNER_SEARCH_OVER = 6;

type PartnerSheetProps = {
  /** The commander's short name, for the title. */
  primaryShort: string;
  choices: PartnerChoices;
  selectedId: string | null;
  onPick: (oracleId: string) => void;
  onClose: () => void;
};

export function PartnerSheet(props: PartnerSheetProps) {
  return props.choices.yours.length + props.choices.toBuy.length > PARTNER_SEARCH_OVER ? <SearchedPartners {...props} /> : <ShortPartners {...props} />;
}

function ShortPartners({ primaryShort, choices, selectedId, onPick, onClose }: PartnerSheetProps) {
  return (
    <SocialModal title={copy.pairingSheet(primaryShort, secondNoun(choices.ability))} closeLabel={addPanelCopy.createPicker.buildSheetClose} onClose={onClose} width={520}>
      <Groups yours={choices.yours} toBuy={choices.toBuy} newestAsOf={choices.newestAsOf} noun={secondNoun(choices.ability)} selectedId={selectedId} onPick={onPick} />
    </SocialModal>
  );
}

function SearchedPartners({ primaryShort, choices, selectedId, onPick, onClose }: PartnerSheetProps) {
  const [query, setQuery] = useState("");
  const backgrounds = secondNoun(choices.ability) === "background";
  const needle = foldQuery(query);
  // Either name, as the picker's search matches.
  const found = <T extends OwnedLegalCommander>(list: readonly T[]) => list.filter(
    (p) => foldName(p.name).includes(needle) || foldName(p.printedName ?? "").includes(needle),
  );
  const yours = found(choices.yours);
  const toBuy = found(choices.toBuy);
  return (
    <SocialModal title={copy.pairingSheet(primaryShort, secondNoun(choices.ability))} closeLabel={addPanelCopy.createPicker.buildSheetClose} onClose={onClose} width={520} steady>
      <div className="sticky top-0 z-[1] bg-[color:var(--surface-raised)] pb-[12px] pt-[4px]">
        <SearchField
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onClear={() => setQuery("")}
          onKeyDown={(e) => escapeDismisses(e, query !== "", () => setQuery(""))}
          placeholder={backgrounds ? copy.backgroundSearch : addPanelCopy.createPicker.searchPlaceholder}
          aria-label={backgrounds ? copy.backgroundSearchAria : addPanelCopy.createPicker.searchAria}
          autoComplete="off"
          containerClassName="h-[46px] flex-none md:h-[44px]"
          className="text-[16px] [@media(pointer:fine)]:md:text-[14px]"
        />
      </div>
      {yours.length + toBuy.length === 0
        ? <Line>{backgrounds ? copy.backgroundNoMatch(query) : addPanelCopy.createPicker.noMatch(query)}</Line>
        : <Groups yours={yours} toBuy={toBuy} newestAsOf={choices.newestAsOf} noun={secondNoun(choices.ability)} selectedId={selectedId} onPick={onPick} />}
    </SocialModal>
  );
}

function Line({ children }: { children: ReactNode }) {
  return <p className="py-[32px] text-center font-mono text-[12px]" style={{ color: "var(--fg-faint)" }}>{children}</p>;
}

function Groups({ yours, toBuy, newestAsOf, noun, selectedId, onPick }: {
  yours: PartnerOwned[];
  toBuy: PartnerToBuy[];
  newestAsOf: Date | null;
  noun: SecondNoun;
} & Pick<PartnerSheetProps, "selectedId" | "onPick">) {
  return (
    <div className="flex flex-col gap-[22px] pt-[4px]">
      {yours.length > 0 && (
        <Group label={copy.partnerGroupYours(yours.length)} note={yours.length > 1 ? copy.partnerGroupYoursNote : ""}>
          {yours.map((p) => (
            <li key={p.oracleId}>
              <CommanderPickerRow
                lazy
                row={createRow(p)}
                selected={p.oracleId === selectedId}
                onPick={() => onPick(p.oracleId)}
                mark={p.held && <AvailabilityMarker nameless availability={p.held} density="row" />}
              />
            </li>
          ))}
        </Group>
      )}
      {toBuy.length > 0 && (
        <Group label={copy.partnerGroupBuy(toBuy.length)} note={toBuy.length > 1 ? copy.partnerGroupBuyNote(noun) : ""}>
          {toBuy.map((p) => (
            <li key={p.oracleId}>
              <CommanderPickerRow
                lazy
                row={createRow(p)}
                selected={p.oracleId === selectedId}
                onPick={() => onPick(p.oracleId)}
                mark={<BuyTag variant="row" price={p.price} newestAsOf={newestAsOf} />}
              />
            </li>
          ))}
        </Group>
      )}
    </div>
  );
}

function Group({ label, note, children }: { label: string; note: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-[10px]">
      <SheetGroupHeading as="h3" label={label} note={note} />
      <ul className="m-0 flex list-none flex-col gap-[10px] p-0">{children}</ul>
    </section>
  );
}
