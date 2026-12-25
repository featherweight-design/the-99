"use client";

import { createContext, useContext } from "react";

import type { WelcomeWhereFrom } from "../../lib/analytics/tool-events";
import type { WelcomeFacts, WelcomeSheet } from "../../lib/payments/welcome-sheet";

/**
 * What the one credits modal needs about THIS reader (D9, E1), read when a credit line is pressed: the switches that
 * shape its rows (11.12), the welcome lot's facts and the Try it rows (`null` with nothing to draw), where the reader
 * stands once the free credit is spent, and whether buying is on (the `Get more credits` foot).
 */
export type CreditUses = {
  suggestedTwo: boolean;
  upgradeUnits: number | null;
  /** A live welcome lot (the status line's grant line), or null: none, expired or no lot. */
  lot: WelcomeFacts | null;
  /** The shipped `0 of N left · reset at` line's figures when no credit can start a run, decided by the credit line's own rule; null otherwise. The clock time is the reader's, drawn client-side. */
  standing: { total: number; nextAtMs: number | null; weekly?: boolean } | null;
  payments: boolean;
  /** The rows with each Try it, judged on this reader's cards and decks; null when there is nothing to list. */
  sheet: WelcomeSheet | null;
};

/**
 * The signed-in shell supplies the loader (`credit-uses-provider.tsx`, which holds the server action). A surface the
 * public landing draws, such as the precon synopsis, reads it from here and imports no action, so the landing's import
 * graph stays clear of per-user code. The loader is also where the press is counted (`welcome_where_opened`, from the
 * surface that opened the modal): the shell's provider sends it, so no surface a public page draws imports analytics.
 * With no loader (the landing, a signed-out page) the phrase is plain text.
 */
export const CreditUsesContext = createContext<((from: WelcomeWhereFrom) => Promise<CreditUses>) | null>(null);

export function useCreditUsesLoader() {
  return useContext(CreditUsesContext);
}
