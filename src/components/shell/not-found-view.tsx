import type { ReactNode } from "react";

import { shellCopy } from "../../lib/copy/shell";

/**
 * 12.7: the three lost-themed cards fanned behind the numeral, drawn from card images the app serves itself (`public/not-found/`, no Scryfall hotlink on an error page, no asset
 * copied from `design/`). Decorative, so hidden from assistive tech; the fan's feet sit under the numeral.
 * `tilt` and `lift` are the fan's spread: the outer two lean away from the middle one and sit slightly lower.
 */
const FAN = [
  { art: "/not-found/maze-of-ith.jpg", tilt: -16, shift: -46, lift: 8 },
  { art: "/not-found/totally-lost.jpg", tilt: 0, shift: 0, lift: 0 },
  { art: "/not-found/lost-in-the-woods.jpg", tilt: 16, shift: 46, lift: 8 },
] as const;

/**
 * The not-found page's body: the numeral, the heading, the caption and a row for its ways out, which the caller supplies.
 * Drawn by the app's own not-found (`Back home` and `View decks`) and by the public pages' (C3: `Back home` alone, since
 * `View decks` leads behind sign-in), so the two cannot drift apart.
 */
export function NotFoundView({ children }: { children: ReactNode }) {
  return (
    <div
      className="flex flex-col items-center justify-center text-center p-[40px] flex-1 min-h-[400px] md:min-h-[480px] bg-[color:var(--bg)] bg-[radial-gradient(520px_300px_at_50%_70%,color-mix(in_oklab,var(--accent)_7%,transparent),transparent_70%)]"
    >
      <div className="relative flex justify-center pt-[130px] md:pt-[170px] mb-[6px]">
        <div aria-hidden="true" data-not-found-fan="" className="pointer-events-none absolute left-1/2 top-0 z-[1] h-[150px] w-[108px] -translate-x-1/2 md:h-[200px] md:w-[144px]">
          {FAN.map((c) => (
            // A plain <img>: these are our own static files, so there is nothing for the image optimizer to resize or
            // for ArtLayer to fade, and no CSS url() for the art-layer guard to list.
            // eslint-disable-next-line @next/next/no-img-element
            <img
              key={c.art}
              data-fan-card=""
              src={c.art}
              alt=""
              draggable={false}
              className="absolute inset-0 h-full w-full rounded-[7px] object-cover"
              style={{
                transformOrigin: "50% 100%",
                transform: `translate(${c.shift}px, ${c.lift}px) rotate(${c.tilt}deg)`,
                boxShadow: "0 6px 18px color-mix(in oklab, var(--bg) 60%, transparent), 0 0 0 1px var(--border)",
              }}
            />
          ))}
        </div>
        <span
          aria-hidden="true"
          className="relative z-[3] font-display leading-none text-[64px] md:text-[96px]"
          style={{ fontWeight: 900, color: "var(--fg)", letterSpacing: "0.04em", textShadow: "0 4px 24px var(--bg), 0 0 2px var(--bg)" }}
        >
          {shellCopy.notFound.numeral}
        </span>
      </div>
      {/* No crown here: decision 7 makes the numeral itself the mark, so a
          second one would be one too many. */}
      <h1 className="font-display font-bold text-[21px] md:text-[24px] m-0" style={{ color: "var(--fg)" }}>
        {shellCopy.notFound.heading}
      </h1>
      <p
        className="text-[13.5px] md:text-[15px] max-w-[380px] mt-[10px] mb-0 leading-[1.6]"
        style={{ color: "var(--fg-body)" }}
      >
        {shellCopy.notFound.caption}
      </p>
      <div className="flex flex-col md:flex-row gap-[12px] mt-[24px]">{children}</div>
    </div>
  );
}

/** The size both not-found pages give their buttons. */
export const NOT_FOUND_ACTION = "text-[13px] md:text-[14px] px-[22px] py-[12px]";
