"use client";

import { createContext, type ReactNode } from "react";

/**
 * The deck press this document was asked for with (`OPEN_COOKIE`), as the server read it: what the deck's loading screen draws
 * on the server and while hydrating, where sessionStorage cannot be read. Null with no press in the last minute. A refresh inside
 * that minute draws the press's facts too, until the page's own read of the header lands.
 */
export const OpenSeed = createContext<string | null>(null);

export function OpenSeedProvider({ raw, children }: { raw: string | null; children: ReactNode }) {
  return <OpenSeed.Provider value={raw}>{children}</OpenSeed.Provider>;
}
