"use client";
// A sequence number for async work where only the newest request may land: `next()` starts one and returns its number,
// `isCurrent(n)` says whether it is still the newest, and `cancel()` retires every request in flight.

import { useMemo, useRef } from "react";

export function useSeq() {
  const seq = useRef(0);
  return useMemo(
    () => ({
      next: () => ++seq.current,
      isCurrent: (n: number) => n === seq.current,
      cancel: () => {
        seq.current++;
      },
    }),
    [],
  );
}
