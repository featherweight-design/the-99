"use client";

import { createContext, useContext } from "react";

/** What the `What uses credits` sheet needs from the reader's switches (11.12). */
export type CreditUses = { suggestedTwo: boolean; upgradeUnits: number | null };

/**
 * The signed-in shell supplies the loader (`credit-uses-provider.tsx`, which holds the server action). A surface the
 * public landing draws, such as the precon synopsis, reads it from here and imports no action, so the landing's import
 * graph stays clear of per-user code. With no loader (the landing, a signed-out page) the phrase is plain text.
 */
export const CreditUsesContext = createContext<(() => Promise<CreditUses>) | null>(null);

export function useCreditUsesLoader() {
  return useContext(CreditUsesContext);
}
