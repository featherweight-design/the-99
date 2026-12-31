"use client";
import { createContext, useContext, type ReactNode } from "react";

// Whether this reader has the new scanner (`lib/scan/release-flag.ts`). The shell decides it once, for every Add cards
// sheet inside it; outside the shell it is off. It goes with the switch.
const Release = createContext(false);

export function ScannerReleaseScope({ on, children }: { on: boolean; children: ReactNode }) {
  return <Release.Provider value={on}>{children}</Release.Provider>;
}

export const useScannerRelease = () => useContext(Release);
