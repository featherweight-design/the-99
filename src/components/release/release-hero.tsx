// The release page's hero (Set release R2): the set's symbol, the stage, the set's name, one line, the date, and a fan of
// three real cards (the headliner in front and centre, a precon face commander either side), in the set's look, E (R12):
// its ambient layer behind, its border light round the edge, the cards floating (`ReleaseFx*`; still with reduced
// motion). The card-deal reveal is dropped (readiness C27). No fan when a hero printing is missing from the catalog:
// the text stands alone.

import type { CSSProperties } from "react";
import { SetIcon } from "../sets/set-icon";
import { ArtLayer } from "../ui/art-layer";
import { releaseCopy } from "../../lib/copy/release";
import type { ReleaseThemeId } from "../../lib/releases/themes";
import { ReleaseFxBack, ReleaseFxRing } from "./release-fx";
import type { HeroCard } from "../../lib/releases/page";

// Left side, headliner, right side; the headliner sits on top.
const REST = [
  { x: -58, y: 10, r: -9 },
  { x: 0, y: 0, r: 0 },
  { x: 58, y: 10, r: 9 },
];
const PAINT_ORDER = [0, 2, 1];

export function ReleaseHero({ code, theme, name, iconSvgUri, stage, line, date, cards }: {
  code: string;
  theme: ReleaseThemeId;
  name: string;
  iconSvgUri: string | null;
  stage: string;
  line: string;
  date: string;
  cards: [HeroCard, HeroCard, HeroCard] | null;
}) {
  const backdrop = cards?.[1].art ?? null;
  return (
    <section
      aria-labelledby="release-title"
      data-release-hero=""
      className="relative flex flex-col-reverse gap-[22px] overflow-hidden rounded-[14px] [border:1px_solid_var(--accent)] bg-[color:var(--surface-rail)] p-[20px_18px_22px] md:flex-row md:items-center md:justify-between md:gap-[40px] md:p-[34px_40px_34px_38px]"
    >
      {backdrop ? (
        <div aria-hidden className="pointer-events-none absolute inset-[-40px] opacity-[.32] [filter:blur(38px)_saturate(1.3)]">
          <ArtLayer src={backdrop} />
        </div>
      ) : null}
      <ReleaseFxBack theme={theme} code={code} size="hero" />
      <div className="relative flex min-w-0 flex-col gap-[10px] md:max-w-[520px]">
        <p className="m-0 flex items-center gap-[10px] font-mono text-[10.5px] font-medium tracking-[.14em] text-[color:var(--accent-text)] uppercase">
          <SetIcon uri={iconSvgUri} size={22} />
          <span>{releaseCopy.kicker}</span>
          <span className="text-[color:var(--fg-muted)] before:mr-[8px] before:content-['·']">{stage}</span>
        </p>
        <h1 id="release-title" className="m-0 font-display text-[28px] leading-[1.12] font-bold text-[color:var(--fg)] md:text-[40px]">{name}</h1>
        <p className="m-0 text-[14px] leading-[1.55] text-[color:var(--fg-body)] md:text-[15px]">{line}</p>
        <p className="m-0 font-mono text-[11px] text-[color:var(--fg-muted)]">{date}</p>
      </div>
      {cards ? (
        <ReleaseFan cards={cards} />
      ) : null}
      <ReleaseFxRing theme={theme} />
    </section>
  );
}

type FanCard = Pick<HeroCard, "oracleId" | "image">;
/** The hero's fan, floating with the look's motion. The landing page's Set releases section draws the same one. */
export function ReleaseFan({ cards }: { cards: readonly [FanCard, FanCard, FanCard] }) {
  return (
    <div aria-hidden data-release-fan="" className="relative mx-auto h-[214px] w-[260px] flex-none md:mx-0 md:mr-[30px] md:h-[262px] md:w-[300px]">
      {PAINT_ORDER.map((i) => {
        const p = REST[i];
        const style = { "--x": `${p.x}px`, "--y": `${p.y}px`, "--r": `${p.r}deg`, "--rfx-i": i } as CSSProperties;
        return (
          <span
            key={`${i}-${cards[i].oracleId}`}
            data-hero-card={i}
            style={style}
            className="absolute top-[8px] left-1/2 -ml-[70px] h-[196px] w-[140px] translate-x-[var(--x)] translate-y-[var(--y)] rotate-[var(--r)] overflow-hidden rounded-[7px] shadow-[0_14px_30px_rgba(0,0,0,.6)] md:top-[10px] md:-ml-[86px] md:h-[240px] md:w-[172px] md:translate-x-[calc(var(--x)*1.25)]"
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- a card image at card size; the fan never crops it */}
            <img src={cards[i].image} alt="" className="block h-full w-full object-cover" />
          </span>
        );
      })}
    </div>
  );
}
