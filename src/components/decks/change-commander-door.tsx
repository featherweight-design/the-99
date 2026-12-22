"use client";
// The door to Change commander (handoff R3-E): ONE joined plate on the commander's art, the card
// details control and the new one side by side on desktop and stacked on a phone. It takes the
// place `FullCardTrigger` holds on the deck header, and draws exactly that control outside the
// provider (the deck page mounts it), where `useChangeCommander()` reads null (audit F6).
//
// THE PLATE is FullCardTrigger's: opaque `--bg` under one `--border-strong` hairline at radius 7,
// 26px drawn, each half its own 44px target. The two halves are divided by a hairline in the same
// ink. Opaque for the same reason as there: ink on `--bg` is the page's own body contrast.

import { FullCardTrigger } from "../commanders/full-card-trigger";
import { BusyEdge } from "../ui/pending-mark";
import { useCardDetailActions, useCardDetailSelect, useCardIntent, type Sibling } from "../cards/card-detail-provider";
import { deckHeaderCopy } from "../../lib/copy/decks-builder";
import { changeCommanderCopy as copy } from "../../lib/copy/change-commander";
import { createPortal } from "react-dom";
import { SwapGlyph } from "./change-commander-glyph";
import { PLATE, type Width } from "./change-commander-door-inert";
import { useChangeCommander } from "./change-commander-context";
import { ChangeCommanderSheet } from "./change-commander-sheet";
import { useSheetHost } from "../ui/sheet-host";

/** The sheet, from the door that opened it (a deck header door, or the commander's card details). */
export function Sheet({ width }: { width: Width | "details" }) {
  const door = useChangeCommander();
  const open = door !== null && door.openFrom === width;
  const host = useSheetHost(open);
  if (!door || !open || !host) return null;
  return createPortal(
    <ChangeCommanderSheet
      deckId={door.deckId}
      deckName={door.deckName}
      pair={door.pair}
      hasVersion={door.hasVersion}
      onClose={door.closeSheet}
    />,
    host,
  );
}

export function ChangeCommanderDoor({
  oracleId, width, hasCrop, siblings,
}: {
  oracleId: string;
  /** What the commander's card details page through: the deck's own list (`useCommanderSiblings`). */
  siblings?: readonly Sibling[];
  width: Width;
  /** With no crop there is no printing to open, so the card-details half is absent (§G) and the
   *  ⇄ half is drawn alone. */
  hasCrop: boolean;
}) {
  const door = useChangeCommander();
  const { open } = useCardDetailActions();
  const intent = useCardIntent(oracleId);
  const pending = useCardDetailSelect((s) => s.pendingOracleId === oracleId);
  if (!door) {
    // Today's control, exactly, and exactly when today drew it.
    return hasCrop ? (
      <FullCardTrigger
        oracleId={oracleId}
        placement={width === "desktop" ? "deck-desktop" : "deck-mobile"}
        bandTapTarget={false}
        siblings={siblings}
      />
    ) : null;
  }
  const label = door.pair ? copy.door.pair : copy.door.single;
  const detailsGlyph = (
    <span style={{ color: "var(--fg)", fontSize: 14, lineHeight: 1 }}>
      ⛶
    </span>
  );

  if (width === "desktop") {
    // Bottom-left at 16 / 14, as `deck-desktop` places the trigger: the 44px row is pulled down
    // by 9 so the 26px plate lands on the stated inset.
    return (
      <div
        data-testid="change-commander-door"
        className="absolute z-[2] flex items-center"
        style={{ left: 16, bottom: 14 - 9, height: 44 }}
      >
        <span className={PLATE} style={{ left: 0, right: 0, top: 9, bottom: 9 }} />
        {hasCrop ? (<>
        <button
          type="button"
          aria-label={copy.detailsAria}
          aria-busy={pending}
          onClick={(e) => open(oracleId, siblings, undefined, { opener: e.currentTarget })}
          {...intent}
          className="relative flex h-[44px] items-center bg-transparent p-0 font-mono whitespace-nowrap text-[color:var(--fg)]"
          style={{ gap: 6, padding: "0 9px", fontSize: 11, cursor: "pointer" }}
        >
          {/* Pending K1: full ink while the card loads; the busy edge runs along the plate's foot under this half. */}
          <span aria-hidden className="pointer-events-none absolute inset-x-0 rounded-l-[7px]" style={{ top: 9, bottom: 9 }}>
            <BusyEdge busy={pending} />
          </span>
          {detailsGlyph}
          <span style={{ lineHeight: 1 }}>{deckHeaderCopy.cardDetails}</span>
        </button>
        <span aria-hidden="true" className="relative" style={{ width: 1, height: 26, background: "var(--border-strong)" }} />
        </>) : null}
        <button
          type="button"
          onClick={() => door.openSheet("desktop")}
          className="relative flex h-[44px] items-center bg-transparent p-0 font-mono whitespace-nowrap text-[color:var(--fg)]"
          style={{ gap: 6, padding: "0 9px", fontSize: 11, cursor: "pointer" }}
        >
          <SwapGlyph />
          <span style={{ lineHeight: 1 }}>{label}</span>
        </button>
        <Sheet width="desktop" />
      </div>
    );
  }

  // Phone: a 26px-wide vertical pair, swap over details, 53 tall, its bottom raised to 23 so the
  // lower half's 44px target clears the band's edge. Each half's target overhangs the plate by the
  // same 17.5px outward, so the two meet at the divider and neither covers the other.
  if (!hasCrop) {
    // No crop: the ⇄ half alone, as the icon-only trigger sits (26px plate, 44px target).
    return (
      <div data-testid="change-commander-door" className="absolute z-[2]" style={{ right: 16 - 9, bottom: 14 - 9, width: 44, height: 44 }}>
        <span className={PLATE} style={{ left: 9, right: 9, top: 9, bottom: 9 }} />
        <button
          type="button"
          aria-label={copy.door.aria}
          onClick={() => door.openSheet("mobile")}
          className="absolute inset-0 flex items-center justify-center bg-transparent p-0 text-[color:var(--fg)]"
          style={{ cursor: "pointer" }}
        >
          <SwapGlyph />
        </button>
        <Sheet width="mobile" />
      </div>
    );
  }
  const half = 53 / 2;
  // How far each 44px target reaches past its half of the plate; padding by it centres the
  // glyph on that half rather than on the target.
  const overhang = 44 - half;
  return (
    <div
      data-testid="change-commander-door"
      className="absolute z-[2]"
      style={{ right: 16 - 9, bottom: 23, width: 44, height: 53 }}
    >
      <span className={PLATE} style={{ left: 9, right: 9, top: 0, bottom: 0 }} />
      <span
        aria-hidden="true"
        className="absolute"
        style={{ left: 9, right: 9, top: half, height: 1, background: "var(--border-strong)" }}
      />
      <button
        type="button"
        // Icon only, so the handoff's one accessible name: `door.aria`.
        aria-label={copy.door.aria}
        onClick={() => door.openSheet("mobile")}
        className="absolute flex items-center justify-center bg-transparent p-0 text-[color:var(--fg)]"
        style={{ left: 0, width: 44, top: half - 44, height: 44, paddingTop: overhang, cursor: "pointer" }}
      >
        <SwapGlyph />
      </button>
      <button
        type="button"
        aria-label={copy.detailsAria}
        aria-busy={pending}
        onClick={(e) => open(oracleId, siblings, undefined, { opener: e.currentTarget })}
        {...intent}
        className="absolute flex items-center justify-center bg-transparent p-0"
        style={{ left: 0, width: 44, top: half, height: 44, paddingBottom: overhang, cursor: "pointer" }}
      >
        {/* Pending K1: the busy edge runs along the plate's foot (this half of it), not the 44px target's. */}
        <span aria-hidden className="pointer-events-none absolute rounded-b-[7px]" style={{ left: 9, right: 9, top: 0, height: half }}>
          <BusyEdge busy={pending} />
        </span>
        {detailsGlyph}
      </button>
      <Sheet width="mobile" />
    </div>
  );
}
