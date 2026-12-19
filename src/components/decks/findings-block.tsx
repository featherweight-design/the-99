"use client";

import { useState, type CSSProperties } from "react";

import { findings, type Finding } from "../../lib/bracket/findings";
import { deckAnalysisCopy } from "../../lib/copy/deck-analysis";
import type { DeckProfile } from "../../lib/profile/types";
import { DeckBox, DeckBoxBand, DeckBoxFoot } from "./deck-box";
import { FindingMark } from "./finding-mark";
import { ProvenanceOpener } from "./provenance-panel";
import { ReceiptModal, type FindingArt } from "./receipt-modal";
import { ARROW_CLASS } from "../ui/chevron";
import { fastManaOf } from "../../lib/bracket/slot";

const copy = deckAnalysisCopy.findings;

/** How many names a finding prints before its `+n`. The phone row has the whole width. */
const NAMES_DESKTOP = 2;
const NAMES_PHONE = 3;

/**
 * "What is in this deck" — five findings, each with its count and its cards, and the receipt
 * behind every one that has cards.
 *
 * ONE RULE GOVERNS THE TAB: the climb states, the findings open. A present finding's control
 * opens its receipt and a zero draws no control at all, except the combo tile holding combos that are
 * not live in this deck (combo needs R1), whose "see why" opens onto them; the section's only other control is the
 * head row's `How we make these decisions →`, which is about all five rather than any one.
 *
 * ONE LIST AT BOTH WIDTHS, restyled rather than drawn twice. Desktop lays the five out as tiles
 * in a row; the phone stacks them as rows in one box. Two subtrees would mount every control
 * twice, and a hidden copy of a button is a second thing for a test or a probe to find.
 */
export function FindingsBlock({ profile, art }: { profile: DeckProfile; art: FindingArt }) {
  const list = findings(profile);
  const [open, setOpen] = useState<Finding["id"] | null>(null);
  const opened = open ? list.find((f) => f.id === open) ?? null : null;

  return (
    // ONE OPENER for how these are decided, mounted once, in the box's foot at both widths (R3
    // Analysis). The head is the shared band; the tiles stay as shipped (R1c).
    <DeckBox aria-labelledby="findings-head" data-testid="findings-block">
      <DeckBoxBand id="findings-head" as="h3" title={copy.heading} />
      <ul
        className={
          "m-0 list-none p-0 flex flex-col "
          // The phone's rows divide inside the box; the desktop's tiles are their own surfaces.
          + "md:grid md:grid-cols-5 md:gap-[10px] md:p-[14px] md:pb-[16px]"
        }
      >
        {list.map((f) => (
          <FindingItem key={f.id} finding={f} art={art} fast={f.id === "gameChangers" ? fastManaOf(profile).length : 0} onOpen={() => setOpen(f.id)} />
        ))}
      </ul>
      <DeckBoxFoot>
        <ProvenanceOpener tone="accent" className="self-start md:min-h-0" />
      </DeckBoxFoot>
      {opened ? <ReceiptModal finding={opened} art={art} onClose={() => setOpen(null)} /> : null}
    </DeckBox>
  );
}

function FindingItem({
  finding,
  art,
  fast,
  onOpen,
}: {
  finding: Finding;
  art: FindingArt;
  /** How many of the Game Changers are Permanent Fast Mana; 0 on every other finding. */
  fast: number;
  onOpen: () => void;
}) {
  const empty = finding.state === "empty";
  // NOT LIVE (combo needs R1): a held combo this deck can't make go off. It never moves the figure,
  // but a tile holding one is not empty: it names the pair and opens onto why it doesn't count.
  const notLive = finding.notLive ?? [];
  const quiet = empty && notLive.length === 0;
  const label = copy.labels[finding.id];
  const names = namesOf(finding.count === 0 && notLive.length > 0 ? { ...finding, combos: notLive } : finding, art);
  // FAST MANA RIDES THE GAME CHANGERS TILE (Dec 2026 rules). Wizards' Permanent Fast Mana is a
  // category inside the Game Changers list, so it is a line on this tile, never a sixth tile.

  return (
    <li
      data-testid={`finding-${finding.id}`}
      data-state={finding.state}
      className={
        // Desktop: one 1px `--border-strong` box on all four sides for every tile, zero or not (the
        // verdict frames draw `border:1px solid var(--border-strong)`); a zero is quietened through its
        // content's ink (K8 O3: no opacity), never its border. The phone's rows divide with a bottom `--border` rule.
        // A bare `border-b` also paints `border-color: var(--b)` (the mana palette) on all four sides,
        // and `md:last:border-b` repainted it over the tile's own color. Wherever the base rule has to
        // come back at `md`, bring only the WIDTH (`border-b-[1px]`), never the bare utility.
        "flex flex-col border-b border-b-[color:var(--border)] last:border-b-0 "
        + "md:rounded-[9px] md:border md:border-[color:var(--border-strong)] md:last:border-b-[1px] md:bg-[color:var(--surface)] md:gap-[7px] md:px-[14px] md:py-[12px] "
        + (quiet
          ? "px-[13px] py-[11px] "
          : "px-[13px] pt-[11px] ")
      }
    >
      <div className="flex flex-wrap items-center gap-x-[10px] gap-y-[7px] md:gap-x-[7px]">
        {/* A zero (K8 O3): the mark draws in the muted ink instead of its colour (its glow follows `--fact`), and the
            figure drops to the muted ink. Nothing is translucent. */}
        <span className="flex items-center gap-[10px] md:gap-[7px]" style={empty ? ({ "--fact": "var(--fg-muted)" } as CSSProperties) : undefined}>
          <FindingMark id={finding.id} />
          <span
            className="font-mono font-semibold leading-none text-[15px] md:text-[19px]"
            style={{ color: empty ? "var(--fg-muted)" : "var(--fg)" }}
          >
            {finding.count}
          </span>
        </span>
        {/* On its own line on desktop, beside the figure on the phone. */}
        <span className="flex flex-wrap items-center gap-[7px] md:basis-full">
          <span
            className={"text-[12.5px] md:text-[12px] " + (quiet ? "font-medium" : "font-semibold")}
            style={{ color: quiet ? "var(--fg-muted)" : "var(--fg)" }}
          >
            {label}
          </span>
          {finding.state === "notALimit" ? (
            <span
              className="font-mono text-[8.5px] uppercase tracking-[0.1em] rounded-full border border-[color:var(--border-strong)] px-[6px] py-[2px]"
              style={{ color: "var(--fg-faint)" }}
            >
              {copy.noLimit}
            </span>
          ) : null}
        </span>
      </div>

      {quiet ? (
        // Desktop only. The phone's empty row is one line, and the zero already says it.
        <span className="hidden md:block text-[10.5px]" style={{ color: "var(--fg-disabled)" }}>
          {copy.empty}
        </span>
      ) : (
        <>
          <span
            className="mt-[4px] pl-[26px] text-[11.5px] leading-[1.5] md:mt-0 md:pl-0 md:text-[10.5px] md:leading-normal"
            style={{ color: "var(--fg-muted)" }}
          >
            <span className="md:hidden">{names.phone}</span>
            <span className="hidden md:inline">{names.desktop}</span>
          </span>
          {notLive.length > 0 ? (
            <span
              data-testid="finding-not-live"
              className="mt-[2px] pl-[26px] text-[11.5px] font-medium leading-[1.5] md:mt-0 md:pl-0 md:text-[10.5px] md:leading-normal"
              style={{ color: "var(--fg-body)" }}
            >
              {copy.notLive(notLive.length)}
            </span>
          ) : null}
          {fast > 0 ? (
            <span
              data-testid="finding-fast-mana"
              className="mt-[2px] pl-[26px] text-[11.5px] font-medium leading-[1.5] md:mt-0 md:pl-0 md:text-[10.5px] md:leading-normal"
              style={{ color: "var(--fg-body)" }}
            >
              {copy.fastOf(fast)}
            </span>
          ) : null}
          <span className="flex justify-end md:justify-start">
            <button
              type="button"
              onClick={onOpen}
              aria-label={finding.combos && finding.count === 0 ? copy.openNotLiveAria : copy.openAria(finding.count, label)}
              aria-haspopup="dialog"
              className="inline-flex min-h-[44px] md:min-h-0 items-center bg-transparent border-0 p-0 font-mono text-[10px] md:text-[9.5px] cursor-pointer text-[color:var(--accent-text)]"
            >
              <span className="border-b border-b-[color:var(--accent)] border-dotted border-[color:var(--accent)]">
                {finding.combos ? (finding.count === 0 ? copy.openNotLive : copy.openCombo(finding.count)) : copy.open(finding.count)}
                <span aria-hidden className={`${ARROW_CLASS} md:hidden`}>{"\u00a0→"}</span>
              </span>
            </button>
          </span>
        </>
      )}
    </li>
  );
}

/**
 * The names line, at the two widths' own budgets. A combo is named as its pair; the second and
 * later combos are counted, not named, because a pair of pairs does not fit a line.
 */
function namesOf(finding: Finding, art: FindingArt): { desktop: string; phone: string } {
  const nameOf = (id: string, fallback: string) => art.get(id)?.name ?? fallback;
  if (finding.combos) {
    const first = finding.combos[0];
    if (!first) return { desktop: "", phone: "" };
    const pair = copy.comboPair(
      ...(first.cards.map((c) => nameOf(c.oracleId, c.name)) as [string, string]),
    );
    const line = copy.names([pair], finding.combos.length - 1);
    return { desktop: line, phone: line };
  }
  const all = finding.cards.map((c) => nameOf(c.oracleId, c.name));
  const cut = (n: number) => copy.names(all.slice(0, n), Math.max(0, all.length - n));
  return { desktop: cut(NAMES_DESKTOP), phone: cut(NAMES_PHONE) };
}
