"use client";
import { createContext, useContext, type ReactNode } from "react";

// Whether this reader has Decks for your new cards (`lib/new-cards/flag.ts`). The shell decides it once, for every Add cards
// sheet inside it; outside the shell it is off. It goes with the switch.
const On = createContext(false);

export function NewCardsScope({ on, children }: { on: boolean; children: ReactNode }) {
  return <On.Provider value={on}>{children}</On.Provider>;
}

export const useNewCards = () => useContext(On);
