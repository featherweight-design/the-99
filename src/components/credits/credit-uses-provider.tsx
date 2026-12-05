"use client";

import type { ReactNode } from "react";

import { captureToolEvent } from "../../lib/analytics/posthog";
import type { WelcomeWhereFrom } from "../../lib/analytics/tool-events";
import { getCreditUses } from "../../app/credit-uses-action";
import { CreditUsesContext } from "./credit-uses-context";

/** Mounted once in the signed-in shell: it hands every `What uses credits` phrase beneath it the per-reader loader. */
const loadAndCount = (from: WelcomeWhereFrom) => {
  captureToolEvent("welcome_where_opened", { from });
  return getCreditUses();
};

export function CreditUsesProvider({ children }: { children: ReactNode }) {
  return <CreditUsesContext.Provider value={loadAndCount}>{children}</CreditUsesContext.Provider>;
}
