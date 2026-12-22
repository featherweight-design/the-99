"use client";
// How many Waiting on you rows the browser is showing, told by the list to the box around it. The list drops a row at the
// press (an answer, a ✕) while the server's count follows a redraw later; a box that waited for that count would sit
// collapsed with no rows and no empty state between the two.
import { createContext, useContext, useLayoutEffect } from "react";

export const WaitingLeftContext = createContext<((left: number) => void) | null>(null);

/** Tells the box the rows left, before the frame that drops them paints. Does nothing outside a box. */
export function useReportWaitingLeft(left: number): void {
  const report = useContext(WaitingLeftContext);
  useLayoutEffect(() => report?.(left), [report, left]);
}
