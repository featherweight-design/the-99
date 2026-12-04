"use client";

import type { ReactNode } from "react";

import { getCreditUses } from "../../app/credit-uses-action";
import { CreditUsesContext } from "./credit-uses-context";

/** Mounted once in the signed-in shell: it hands every `What uses credits` phrase beneath it the per-reader loader. */
export function CreditUsesProvider({ children }: { children: ReactNode }) {
  return <CreditUsesContext.Provider value={getCreditUses}>{children}</CreditUsesContext.Provider>;
}
