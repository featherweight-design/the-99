"use client";
import { createContext, useContext, type ReactNode } from "react";

// Whether this reader has the steady Collection cards (`lib/collection/same-info-flag.ts`), for card details, which opens
// from any page. The shell decides it once; outside the shell it is off. It goes with the switch.
const SameInfo = createContext(false);

export function SameInfoScope({ on, children }: { on: boolean; children: ReactNode }) {
  return <SameInfo.Provider value={on}>{children}</SameInfo.Provider>;
}

export const useSameInfo = () => useContext(SameInfo);
