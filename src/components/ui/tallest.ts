"use client";

import { useLayoutEffect, type RefObject } from "react";

/**
 * A short sheet that swaps one state for another keeps the greatest height it has reached (docs/agents/sheet-height.md,
 * S4): the box's own height is recorded as `--sheet-min`, which the box reads in a `min-h-[min(max(360px,var(--sheet-min,0px)),
 * <its cap>)]`. Bounded by the cap there rather than here, so a keyboard or a shorter window still shrinks the sheet.
 * `floor` is the tallest state's height for a sheet that opens on a shorter one, `[phone, desktop]` when they differ.
 * A window of another width starts over: the same words wrap to another height.
 */
export type TallestFloor = number | readonly [phone: number, desktop: number];

export function useTallest(box: RefObject<HTMLElement | null>, on: boolean, floor: TallestFloor = 0): void {
  const [phone, desktop] = typeof floor === "number" ? [floor, floor] : floor;
  useLayoutEffect(() => {
    const el = box.current;
    if (!on || !el) return;
    let width = -1;
    let most = 0;
    const read = () => {
      if (window.innerWidth !== width) {
        width = window.innerWidth;
        most = window.matchMedia("(min-width: 768px)").matches ? desktop : phone;
        el.style.setProperty("--sheet-min", `${most}px`);
      }
      const now = Math.ceil(el.getBoundingClientRect().height);
      if (now <= most) return;
      most = now;
      el.style.setProperty("--sheet-min", `${most}px`);
    };
    read();
    const watch = new ResizeObserver(read);
    watch.observe(el);
    return () => {
      watch.disconnect();
      el.style.removeProperty("--sheet-min");
    };
  }, [box, on, phone, desktop]);
}
