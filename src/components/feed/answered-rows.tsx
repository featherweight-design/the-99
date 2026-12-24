"use client";
// What the reader answered in What's new this visit, by the item's key: the rail's row and Show all's row are two rows of
// one item, and Show all's goes away and comes back when it gives way to a sheet (`use-feed-sheet.ts`). Held in the row
// alone, the receipt would come back as an open ask. Home's feed itself moves on at the next visit.
import { createContext, useContext, useState, type ReactNode } from "react";
import type { Answer } from "../social/spare-answer";

type Rows = { of: ReadonlyMap<string, Answer>; set: (key: string, answer: Answer | null) => void };
const AnsweredRowsContext = createContext<Rows | null>(null);

export function AnsweredRowsProvider({ children }: { children: ReactNode }) {
  const [of, setOf] = useState<ReadonlyMap<string, Answer>>(() => new Map());
  const set = (key: string, answer: Answer | null) =>
    setOf((prev) => {
      const next = new Map(prev);
      if (answer) next.set(key, answer);
      else next.delete(key);
      return next;
    });
  return <AnsweredRowsContext.Provider value={{ of, set }}>{children}</AnsweredRowsContext.Provider>;
}

/** The answer given to the item `key` this visit, and its setter. Outside a provider the row holds its own. */
export function useAnsweredRow(key: string): [Answer | null, (answer: Answer | null) => void] {
  const rows = useContext(AnsweredRowsContext);
  const own = useState<Answer | null>(null);
  return rows ? [rows.of.get(key) ?? null, (answer) => rows.set(key, answer)] : own;
}
