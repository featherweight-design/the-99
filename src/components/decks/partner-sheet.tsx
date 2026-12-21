"use client";

// The pre-filled New deck screen's partner list: New deck's own rows, in a sheet, because that screen has no commander
// list to re-head. A press on a row picks and closes. Past a screenful it draws the picker's search and holds one height
// while the list narrows (steady sheets S1); a short list fits its content (S3).

import { useState, type ReactNode } from "react";
import { addPanelCopy } from "../../lib/copy/decks-builder";
import { deckImportCopy } from "../../lib/copy/deck-import";
import { partnerAbilityLabel, type PartnerAbility } from "../../lib/decks/partner";
import type { OwnedLegalCommander } from "../../lib/decks/read";
import { escapeDismisses } from "../../lib/ui/search-dismiss";
import { SocialModal } from "../social/social-modal";
import { SearchField } from "../ui/text-field";
import { CommanderPickerRow, createRow } from "./commander-picker-row";

const copy = deckImportCopy.commander;
/** The list is searched past this many partners. */
export const PARTNER_SEARCH_OVER = 6;

type PartnerSheetProps = {
  /** The commander's short name, for the title. */
  primaryShort: string;
  ability: PartnerAbility;
  /** The player's commanders that can pair with it. */
  partners: OwnedLegalCommander[];
  selectedId: string | null;
  onPick: (oracleId: string) => void;
  onClose: () => void;
};

export function PartnerSheet(props: PartnerSheetProps) {
  return props.partners.length > PARTNER_SEARCH_OVER ? <SearchedPartners {...props} /> : <ShortPartners {...props} />;
}

function ShortPartners({ primaryShort, ability, partners, selectedId, onPick, onClose }: PartnerSheetProps) {
  return (
    <SocialModal title={copy.pairingSheet(primaryShort)} closeLabel={addPanelCopy.createPicker.buildSheetClose} onClose={onClose} width={520}>
      {partners.length === 0
        ? <Line>{copy.partnerNoneOwned(partnerAbilityLabel(ability))}</Line>
        : <Rows partners={partners} selectedId={selectedId} onPick={onPick} />}
    </SocialModal>
  );
}

function SearchedPartners({ primaryShort, partners, selectedId, onPick, onClose }: PartnerSheetProps) {
  const [query, setQuery] = useState("");
  const needle = query.trim().toLowerCase();
  // Either name, as the picker's search matches.
  const visible = needle === "" ? partners : partners.filter(
    (p) => p.name.toLowerCase().includes(needle) || (p.printedName ?? "").toLowerCase().includes(needle),
  );
  return (
    <SocialModal title={copy.pairingSheet(primaryShort)} closeLabel={addPanelCopy.createPicker.buildSheetClose} onClose={onClose} width={520} steady>
      <div className="sticky top-0 z-[1] bg-[color:var(--surface-raised)] pb-[12px] pt-[4px]">
        <SearchField
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onClear={() => setQuery("")}
          onKeyDown={(e) => escapeDismisses(e, query !== "", () => setQuery(""))}
          placeholder={addPanelCopy.createPicker.searchPlaceholder}
          aria-label={addPanelCopy.createPicker.searchAria}
          autoComplete="off"
          containerClassName="h-[46px] flex-none md:h-[44px]"
          className="text-[16px] [@media(pointer:fine)]:md:text-[14px]"
        />
      </div>
      {visible.length === 0
        ? <Line>{addPanelCopy.createPicker.noMatch(query)}</Line>
        : <Rows partners={visible} selectedId={selectedId} onPick={onPick} />}
    </SocialModal>
  );
}

function Line({ children }: { children: ReactNode }) {
  return <p className="py-[32px] text-center font-mono text-[12px]" style={{ color: "var(--fg-faint)" }}>{children}</p>;
}

function Rows({ partners, selectedId, onPick }: Pick<PartnerSheetProps, "partners" | "selectedId" | "onPick">) {
  return (
    <ul className="flex flex-col gap-[10px] pt-[4px]">
      {partners.map((p) => (
        <li key={p.oracleId}>
          <CommanderPickerRow row={createRow(p)} selected={p.oracleId === selectedId} onPick={() => onPick(p.oracleId)} />
        </li>
      ))}
    </ul>
  );
}
