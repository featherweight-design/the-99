"use client";

// The deck select (handoff R2 AmongCard, CollectionCard): a native select, so the platform owns its list and
// its keyboard, with the chosen deck's identity mark drawn beside it. Full width on a phone, content width
// from md.

import { twMerge } from "tailwind-merge";
import type { LineupDeck } from "../../../lib/lineup/types";
import { Chevron } from "../../ui/chevron";
import { IdentityPips } from "../../commanders/commander-art";

export function DeckSelect({ decks, value, onChange, label, allLabel, className }: {
  decks: readonly Pick<LineupDeck, "id" | "name" | "identity">[];
  /** The chosen deck's id, or "" for the `allLabel` option. */
  value: string;
  onChange: (id: string) => void;
  label: string;
  /** A first option with no deck (Collection's `All decks`); absent, every option is a deck. */
  allLabel?: string;
  /** Merged over the label's classes by a surface that draws the select at its own board's size; absent, the shipped select byte for byte. */
  className?: string;
}) {
  const chosen = decks.find((d) => d.id === value);
  return (
    <label className={twMerge("relative flex min-h-[44px] w-full max-w-full items-center gap-[8px] rounded-[9px] border border-[color:var(--border-strong)] bg-[var(--surface)] px-[12px] text-[13.5px] text-[color:var(--fg)] md:min-h-[36px] md:w-auto md:self-start", className)}>
      {chosen ? <IdentityPips colorIdentity={chosen.identity} colorless /> : null}
      <select
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        // 16px below md: iOS Safari zooms the page on focusing a control under 16px.
        className="min-w-0 flex-1 appearance-none bg-transparent pr-[16px] text-[16px] text-[color:var(--fg)] outline-none [@media(pointer:fine)]:md:text-[13.5px]"
      >
        {allLabel ? <option value="">{allLabel}</option> : null}
        {decks.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
      </select>
      <Chevron className="pointer-events-none absolute right-[12px] text-[color:var(--fg-muted)]" />
    </label>
  );
}
