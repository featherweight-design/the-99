// The All · Shopping · Stats · Notes switch lives in the builder's tab bar (`PinnedDeckWell`), not in the list's toolbar.
// A test that mounts a `Decklist` or `EmptyDeckNotes` outside the builder and presses the switch mounts this beside it,
// wired as `BuilderShell` wires it: one panel state shared with the list, the filter passed down, the counts the shell derives.

import { useState, type ReactNode } from "react";

import { DeckPanelContext } from "../components/decks/deck-panel";
import { PinnedDeckWell } from "../components/decks/deck-pinned-well";
import type { DeckPanel } from "../components/decks/group-toggle";

export function DeckSwitchHarness({
  filter,
  onFilterChange,
  allCount,
  shoppingCount,
  notesCount,
  children,
}: {
  filter: "all" | "shopping";
  onFilterChange: (filter: "all" | "shopping") => void;
  allCount: number;
  shoppingCount: number;
  notesCount: number;
  children: ReactNode;
}) {
  const panel = useState<DeckPanel>("list");
  return (
    <DeckPanelContext.Provider value={panel}>
      <PinnedDeckWell
        value={panel[0] === "list" ? filter : panel[0]}
        allCount={allCount}
        shoppingCount={shoppingCount}
        notesCount={notesCount}
        onChange={(v) => {
          if (v === "all" || v === "shopping") {
            panel[1]("list");
            onFilterChange(v);
          } else panel[1](v);
        }}
      />
      {children}
    </DeckPanelContext.Provider>
  );
}
