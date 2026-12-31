"use client";
import { createContext, useContext, type ReactNode } from "react";

// Whose unsaved Add cards list this browser keeps (`lib/collection/unsaved-cards.ts`). The shell names the reader, so every
// Add cards sheet inside it keeps its list; outside it (a test, a preview) nothing is kept.
const Reader = createContext<string | null>(null);

export function UnsavedCardsScope({ userId, children }: { userId: string; children: ReactNode }) {
  return <Reader.Provider value={userId}>{children}</Reader.Provider>;
}

export const useUnsavedCardsReader = () => useContext(Reader);
