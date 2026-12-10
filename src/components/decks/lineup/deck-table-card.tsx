"use client";

// "Deck by deck" (decks stats R1, T1–T6): the Stats page's lead card, one row per deck with its own build figures,
// in the deck Stats tab's look (Hugh, 2026-12-10: the stats in each deck are the more helpful and visually interesting
// ones). Ramp, Draw and Removal are the deck Jobs card's squares in their job colors; the rest are figures. Every
// column head sorts, most first then by name (the Jobs card's rule); Value by default, beside Bracket (R2). On a phone a row has room for one
// figure, so the app's Sort menu picks it and sorts by it (R2: Hugh, the switch was too condensed). It takes over Jobs, deck by deck and What each deck is
// worth, whose rows were these same decks.

import { useState } from "react";
import { decksStatsCopy } from "../../../lib/copy/decks-stats";
import type { LineupDeck } from "../../../lib/lineup/types";
import { byName } from "../../../lib/lineup/figures";
import { BracketMark } from "../bracket-mark";
import { OrderMenu } from "../deck-sort-menu";
import { refreshCopy } from "../../../lib/copy/refresh";
import { DeckName } from "./deck-link";

const copy = decksStatsCopy.table;
/** Whole dollars, as This deck among yours prints a strip's ends: the column has room for $1,288, not $1,288.00. */
const money = decksStatsCopy.among.moneyShort;

type Col = "bracket" | "manaValue" | "lands" | "ramp" | "draw" | "removal" | "value";
const COLS: readonly Col[] = ["bracket", "value", "manaValue", "lands", "ramp", "draw", "removal"];
const JOB: Partial<Record<Col, string>> = { ramp: "var(--job-ramp)", draw: "var(--job-draw)", removal: "var(--job-removal)" };
/** Phone: the figures the switch offers, in the order the desktop heads read. */
const PHONE: readonly Col[] = ["value", "ramp", "draw", "removal", "lands", "manaValue", "bracket"];

function num(d: LineupDeck, c: Col): number | null {
  if (c === "bracket") return d.bracket ? Math.max(...d.bracket.permits) * 10 + Math.min(...d.bracket.permits) : null;
  const b = d.build;
  if (!b) return null;
  return c === "manaValue" ? b.manaValue : c === "value" ? b.valueCents : b[c];
}
const label = (d: LineupDeck, c: Col): string => {
  const v = num(d, c);
  if (v === null) return copy.noFigures;
  return c === "value" ? money(v) : c === "manaValue" ? v.toFixed(2) : String(v);
};
function sorted(decks: readonly LineupDeck[], by: Col): LineupDeck[] {
  return [...decks].sort((a, b) => (num(b, by) ?? -1) - (num(a, by) ?? -1) || byName(a.name, b.name));
}

/** The deck Jobs card's squares, one per copy, then the count. */
function Squares({ n, color, max }: { n: number; color: string; max: number }) {
  return (
    <span className="flex min-w-0 items-center gap-[7px]">
      <span className="w-[18px] flex-none text-right font-mono text-[11.5px] tabular-nums text-[color:var(--fg)]">{n}</span>
      <span aria-hidden="true" className="flex flex-wrap gap-[2px]" style={{ maxWidth: max }}>
        {Array.from({ length: n }, (_, k) => <span key={k} className="size-[8px] rounded-[1px]" style={{ background: color }} />)}
      </span>
    </span>
  );
}

function Bracket({ d }: { d: LineupDeck }) {
  if (!d.bracket) return <span className="font-mono text-[11px] text-[color:var(--fg-locked)]">{copy.noFigures}</span>;
  const [lo, hi] = [Math.min(...d.bracket.permits), Math.max(...d.bracket.permits)] as const;
  return (
    <span className="flex items-center" aria-label={decksStatsCopy.spread.bracketAria(lo, hi === lo ? null : hi)} role="img">
      {/* 26, the full form the Brackets card draws: at 22 the chip form's 1 reads small (Hugh, R1). */}
      <BracketMark bracket={lo as 1} px={26} />
      {hi !== lo ? <span className="-ml-[5px] inline-flex"><BracketMark bracket={hi as 1} px={26} dim /></span> : null}
    </span>
  );
}

const DESK = "grid grid-cols-[minmax(200px,1fr)_64px_72px_58px_48px_196px_196px_196px] items-center gap-x-[12px]";

/** The foot band: how to sort (desktop, where the heads are the control) and the price line. */
export function DeckTableFoot({ priced }: { priced: string | null }) {
  return (
    <span className="font-mono text-[10.5px] leading-[1.6] text-[color:var(--fg-faint)]">
      <span className="hidden md:inline">{copy.foot}{priced ? " · " : ""}</span>{priced}
    </span>
  );
}

export function DeckTableBody({ decks, chosenId }: { decks: readonly LineupDeck[]; chosenId: string | null }) {
  const [by, setBy] = useState<Col>("value");
  const rows = sorted(decks, by);
  const phoneBy: Col = by;
  const phoneRows = sorted(decks, phoneBy);
  const most = Math.max(1, ...decks.map((d) => num(d, phoneBy) ?? 0));
  return (
    <>
      {/* Desktop: every figure a column, every head a sort. */}
      <div role="table" aria-label={copy.title} className="hidden flex-col overflow-x-auto md:flex">
        <div role="row" className={`${DESK} border-b border-b-[color:var(--border)] pb-[6px]`}>
          <span role="columnheader" className="font-mono text-[9.5px] uppercase tracking-[0.06em] text-[color:var(--fg-faint)]">{copy.deck}</span>
          {COLS.map((c) => (
            <span key={c} role="columnheader" aria-sort={by === c ? "descending" : "none"} className={JOB[c] ? "pl-[25px]" : c === "bracket" ? "" : "text-right"}>
              <button type="button" onClick={() => setBy(c)} className={`min-h-[28px] font-mono text-[9.5px] uppercase tracking-[0.06em] ${by === c ? "text-[color:var(--accent-text)]" : "text-[color:var(--fg-faint)]"}`}>
                {copy.cols[c]}{by === c ? ` ${copy.sorted}` : ""}
              </button>
            </span>
          ))}
        </div>
        {rows.map((d) => (
          <div key={d.id} role="row" data-stats-deck-row={d.id} className={`${DESK} min-h-[38px] border-b border-b-[color:var(--border)] py-[4px] last:border-b-0`}>
            <span role="rowheader" className="min-w-0"><DeckName id={d.id} name={d.name} identity={d.identity} accent={d.id === chosenId} /></span>
            <span role="cell"><Bracket d={d} /></span>
            <span role="cell" className={`text-right font-mono text-[11.5px] tabular-nums ${by === "value" ? "text-[color:var(--fg)]" : "text-[color:var(--fg-body)]"}`}>{label(d, "value")}</span>
            {(["manaValue", "lands"] as const).map((c) => (
              <span key={c} role="cell" className={`text-right font-mono text-[11.5px] tabular-nums ${by === c ? "text-[color:var(--fg)]" : "text-[color:var(--fg-body)]"}`}>{label(d, c)}</span>
            ))}
            {(["ramp", "draw", "removal"] as const).map((c) => (
              <span key={c} role="cell">{d.build ? <Squares n={d.build[c]} color={JOB[c]!} max={170} /> : <span className="pl-[25px] font-mono text-[11px] text-[color:var(--fg-locked)]">{copy.noFigures}</span>}</span>
            ))}
          </div>
        ))}
      </div>

      {/* Phone: one figure per row, picked and sorted by the switch. */}
      <div className="flex flex-col gap-[10px] md:hidden">
        {/* The app's order menu as a labelled pill (Tuning's Consider list draws the same): `Sort · Value ▾`. */}
        <div>
          <OrderMenu<Col>
            value={phoneBy}
            order={PHONE}
            labels={copy.cols}
            triggerLabel={refreshCopy.decks.sort}
            heading={copy.showAria}
            onChange={setBy}
            pill={{
              trigger:
                "inline-flex min-h-[44px] cursor-pointer items-center gap-[8px] rounded-[8px] border border-solid border-[color:var(--border-strong)] bg-[color:var(--elevated)] px-[11px] text-[13px] font-medium text-[color:var(--fg)]",
              menu: "left-0",
            }}
          />
        </div>
        <div className="flex flex-col">
          {phoneRows.map((d) => {
            const v = num(d, phoneBy);
            return (
              <div key={d.id} data-stats-deck-row={d.id} className="flex flex-col gap-[6px] border-b border-b-[color:var(--border)] py-[9px] last:border-b-0">
                <span className="flex min-w-0 items-center gap-[10px]">
                  <span className="min-w-0 flex-1"><DeckName id={d.id} name={d.name} identity={d.identity} accent={d.id === chosenId} /></span>
                  <Bracket d={d} />
                </span>
                {phoneBy === "bracket" ? null : JOB[phoneBy] ? (
                  d.build ? <Squares n={d.build[phoneBy as "ramp"]} color={JOB[phoneBy]!} max={300} /> : <span className="font-mono text-[11px] text-[color:var(--fg-locked)]">{copy.noFigures}</span>
                ) : (
                  <span className="flex items-center gap-[10px]">
                    <span aria-hidden="true" className="relative h-[10px] flex-1">
                      {v !== null ? <span className="absolute inset-y-0 left-0 rounded-r-[3px] bg-[var(--fg-muted)] opacity-75" style={{ width: `${(v / most) * 100}%` }} /> : null}
                    </span>
                    <span className="w-[72px] text-right font-mono text-[11.5px] tabular-nums text-[color:var(--fg)]">{label(d, phoneBy)}</span>
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </>
  );
}
