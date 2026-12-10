"use client";

// The nav highlight that travels (shell motion round, calls N1-N6). One pill per bar: the chosen look (the 16% accent
// wash, the slot's own radius) drawn once, under the slots, and slid to the slot it names. The slots draw no wash of
// their own; their ink turns on the pill's own length and curve, so ink and wash land together.
//
// N1 Where it goes: the pressed slot from the frame of the press (`useHighlightedPath`), else the current page's slot.
// N2 How: `translate` + `width`/`height` over `--motion-quick` on `--motion-ease-out`, no beat. N3 Cancelled: the
// pending target clears and the pill slides back from where it is. N4 Pressed again mid-slide: a CSS transition
// retargets from the value it is drawn at. N5 No slot for this page: it fades where it stands over `--motion-exit-quick`;
// from none to a slot it fades in at the slot, no slide; a page load places it with no motion. N6 Reduced motion: it jumps.

import { useEffect, useRef, useState, type RefObject } from "react";

type Box = { x: number; y: number; w: number; h: number };

export function NavPill({
  host,
  target,
  radius,
}: {
  /** The bar whose `[data-nav-slot]` children the pill measures; it is the pill's positioned ancestor. */
  host: RefObject<HTMLElement | null>;
  /** The href the pill names (pressed, else current), or null for none. */
  target: string | null;
  radius: string;
}) {
  const [box, setBox] = useState<Box | null>(null);
  const [shown, setShown] = useState(false);
  // Arriving from no slot the pill is placed and faded in, not slid.
  const placed = useRef(false);
  // First paint: no transition at all, so a page load neither slides nor fades the pill in.
  const first = useRef(true);
  const [slide, setSlide] = useState(false);
  const [still, setStill] = useState(true);

  // A passive effect, not a layout one: the bar's ref is attached after its children's layout effects run.
  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const measure = () => {
      const slot = target
        ? [...el.querySelectorAll<HTMLElement>("[data-nav-slot]")].find((n) => n.dataset.navSlot === target)
        : undefined;
      if (!slot) {
        setSlide(false);
        setStill(first.current);
        first.current = false;
        setShown(false);
        placed.current = false;
        return;
      }
      setSlide(placed.current);
      setStill(first.current);
      first.current = false;
      setBox({ x: slot.offsetLeft, y: slot.offsetTop, w: slot.offsetWidth, h: slot.offsetHeight });
      setShown(true);
      placed.current = true;
    };
    measure();
    // The bar or a slot changing size (a touch media query, a rotation) re-places the pill without sliding.
    const geometry = () =>
      `${el.clientWidth}x${el.clientHeight}|` +
      [...el.querySelectorAll<HTMLElement>("[data-nav-slot]")]
        .map((n) => `${n.offsetLeft},${n.offsetTop},${n.offsetWidth},${n.offsetHeight}`)
        .join(";");
    let size = geometry();
    const ro =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver(() => {
            const now = geometry();
            if (now === size) return;
            size = now;
            first.current = true;
            measure();
          });
    ro?.observe(el);
    el.querySelectorAll("[data-nav-slot]").forEach((n) => ro?.observe(n));
    return () => ro?.disconnect();
  }, [host, target]);

  return (
    <span
      aria-hidden
      data-nav-pill=""
      className={`pointer-events-none absolute top-0 left-0 bg-[color-mix(in_oklab,var(--accent)_16%,transparent)] motion-reduce:transition-none ${
        still
          ? ""
          : slide
            ? "transition-[translate,width,height,opacity] duration-[var(--motion-quick)] ease-[var(--motion-ease-out)]"
            : shown
              ? "transition-[opacity] duration-[var(--motion-quick)] ease-[var(--motion-ease)]"
              : "transition-[opacity] duration-[var(--motion-exit-quick)] ease-[var(--motion-ease)]"
      }`}
      style={{
        borderRadius: radius,
        translate: box ? `${box.x}px ${box.y}px` : undefined,
        width: box?.w ?? 0,
        height: box?.h ?? 0,
        opacity: shown ? 1 : 0,
      }}
    />
  );
}
