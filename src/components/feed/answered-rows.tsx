"use client";
// What the reader answered in What's new this visit, by the item's key: a spare request's Yes or No, or a spares ask being shared or shared.
// The rail's row and Show all's row are two rows of one item, and Show all's goes away and comes back when it gives way to
// a sheet (`use-feed-sheet.ts`). Held in the row alone, the receipt would come back as an open ask, and an answer refused
// after the row had gone would say so nowhere. Home's feed itself moves on at the next visit.
import { createContext, useContext, useEffect, useRef, useState, type ReactElement, type ReactNode } from "react";
import { SocialToast, type SocialToastState } from "../social/social-toast";

type Rows = { of: ReadonlyMap<string, string>; set: (key: string, answer: string | null) => void; fail: (text: string) => void };
const AnsweredRowsContext = createContext<Rows | null>(null);

function useFailToast() {
  const [toast, setToast] = useState<SocialToastState | null>(null);
  const seq = useRef(0);
  return {
    fail: (text: string) => setToast({ id: ++seq.current, text }),
    node: <SocialToast toast={toast} onDone={() => setToast(null)} />,
  };
}

export function AnsweredRowsProvider({ children }: { children: ReactNode }) {
  const [of, setOf] = useState<ReadonlyMap<string, string>>(() => new Map());
  const toast = useFailToast();
  const set = (key: string, answer: string | null) =>
    setOf((prev) => {
      const next = new Map(prev);
      if (answer) next.set(key, answer);
      else next.delete(key);
      return next;
    });
  return (
    <AnsweredRowsContext.Provider value={{ of, set, fail: toast.fail }}>
      {children}
      {toast.node}
    </AnsweredRowsContext.Provider>
  );
}

/** The answer given to the item `key` this visit, and its setter. Outside a provider the row holds its own. */
export function useAnsweredRow<T extends string>(key: string): [T | null, (answer: T | null) => void] {
  const rows = useContext(AnsweredRowsContext);
  const own = useState<T | null>(null);
  return rows ? [(rows.of.get(key) as T | undefined) ?? null, (answer) => rows.set(key, answer)] : own;
}

/** A row's failure line, in the row's own toast. Once the row has gone (Show all gave way), the section says it instead. */
export function useRowToast(text: string): { fail: () => void; node: ReactElement } {
  const rows = useContext(AnsweredRowsContext);
  const own = useFailToast();
  const here = useRef(true);
  useEffect(() => {
    here.current = true;
    return () => {
      here.current = false;
    };
  }, []);
  return { fail: () => (here.current || !rows ? own.fail(text) : rows.fail(text)), node: own.node };
}
