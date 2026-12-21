"use client";

// The commander picker's row, once: the New deck and import pickers' list, and the partner sheet the pre-filled New deck
// screen opens (`partner-sheet.tsx`).

import { WUBRG_COLOR } from "../../lib/collection/browse";
import { commanderDisplayName } from "../../lib/cards/printed-name";
import { addPanelCopy } from "../../lib/copy/decks-builder";
import { colorLabel } from "../../lib/decks/format";
import type { OwnedLegalCommander } from "../../lib/decks/read";
import type { ReactNode } from "react";
import { CommanderThumb } from "../ui/commander-thumb";

/**
 * What the shared row renders. Both modes normalise into this so there is exactly
 * one row implementation — the meta line is the only thing that differs, and it
 * arrives as finished copy rather than as a flag the row has to interpret.
 */
export type PickerRow = {
  oracleId: string;
  /**
   * The ORACLE name, and it stays that on purpose: `canPair` matches a "Partner with"
   * ability against the named card, which is an oracle-level rule. Display reads
   * `printedName` through `commanderDisplayName` instead.
   */
  name: string;
  /** The name on the copy the player owns, where it differs. Absent on the import door,
      whose rows are a decklist's legends and not necessarily owned at all. */
  printedName?: string | null;
  colorIdentity: string[];
  imageUri: string | null;
  metaMobile: string;
  metaDesktop: string;
};

export function createRow(c: OwnedLegalCommander): PickerRow {
  const meta = addPanelCopy.createPicker.rowMeta(colorLabel(c.colorIdentity), c.poolCount);
  return {
    oracleId: c.oracleId,
    name: c.name,
    printedName: c.printedName,
    colorIdentity: c.colorIdentity,
    imageUri: c.imageUri,
    metaMobile: meta,
    metaDesktop: meta,
  };
}

export function CommanderPickerRow({ row, selected, onPick, mark, under, lazy = false }: {
  row: PickerRow;
  selected: boolean;
  onPick: () => void;
  /** Drawn at the end of the caption, so the name keeps the row: a partner to buy carries its buy tag. */
  mark?: ReactNode;
  /** A line under the caption, inside the thumb's height: the deck that holds an owned card, whose name needs the width. */
  under?: ReactNode;
  /** A list opened by a press fetches a row's art as the row nears the screen. */
  lazy?: boolean;
}) {
  return (
    <button
      type="button"
      data-picker-row={row.oracleId}
      onClick={onPick}
      className={[
        "w-full flex items-center gap-[11px] md:gap-[14px] rounded-[10px] md:rounded-[11px] text-left transition-colors p-[10px_12px] md:p-[12px_15px] min-h-[44px] border border-solid",
        selected
          ? "bg-[color:var(--elevated-hover)] border-[color:var(--accent)]"
          : "bg-[color:var(--surface-rail)] border-[color:var(--border)]",
      ].join(" ")}
      aria-pressed={selected}
    >
      {/* §Commander picker row — the app's row thumb, one size at
          both widths. It drew 34×48 on a phone and 40×56 on a
          desktop for the same job, which is a viewport choosing
          a size rather than the thumb's purpose choosing it. */}
      <CommanderThumb imageUri={row.imageUri} colorIdentity={row.colorIdentity} lazy={lazy} />

      {/* Name + pips + meta caption */}
      <div className="flex-1 min-w-0">
        {/* §Commander picker row — name: Cinzel 600 14/16px var(--fg), ellipsis */}
        <p
          className="font-display font-semibold truncate text-[14px] md:text-[16px]"
          style={{
            color: "var(--fg)",
            lineHeight: 1.3,
            margin: 0,
          }}
        >
          {commanderDisplayName(row)}
        </p>

        {/* §Commander picker row — pip + caption: mobile gap 5 mt 4 fs 10; desktop gap 6 mt 5 fs 11 */}
        <div
          className="flex items-center font-mono gap-[5px] md:gap-[6px] mt-[4px] md:mt-[5px] text-[10px] md:text-[11px]"
          style={{ color: "var(--fg-muted)" }}
        >
          {row.colorIdentity.map((color) => (
            <span
              key={color}
              className="rounded-full shrink-0 w-[9px] h-[9px] md:w-[11px] md:h-[11px]"
              style={{
                background: WUBRG_COLOR[color] ?? "var(--fg-faint)",
              }}
              aria-hidden
            />
          ))}
          {row.metaMobile === row.metaDesktop ? (
            <span>{row.metaMobile}</span>
          ) : (
            <>
              <span className="md:hidden">{row.metaMobile}</span>
              <span className="hidden md:inline">{row.metaDesktop}</span>
            </>
          )}
          {mark && <span className="ml-[4px] flex flex-none">{mark}</span>}
        </div>
        {under && <div className="mt-[4px] flex min-w-0 font-mono text-[10px] md:text-[11px]">{under}</div>}
      </div>

      {/* §Commander picker row — radio control: mobile 20×20, desktop 22×22 */}
      <div
        className="shrink-0 rounded-full w-[20px] h-[20px] md:w-[22px] md:h-[22px]"
        style={{
          border: `2px solid ${selected ? "var(--accent)" : "var(--border-dashed)"}`,
          background: selected ? "var(--accent)" : "transparent",
        }}
        aria-hidden
      />
    </button>
  );
}
