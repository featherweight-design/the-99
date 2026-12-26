import { ArtLayer } from "../ui/art-layer";

const TILT = ["-rotate-[9deg]", "z-[1] -translate-y-[6px]", "rotate-[9deg]"];
/** The same three cards on Home, in the list and on the post's own page. */
const SIZES = {
  home: { row: "pt-[8px] md:pt-[6px]", card: "w-[92px] rounded-[5px] md:w-[104px]", lap: "-ml-[26px]" },
  list: { row: "", card: "w-[96px] rounded-[4.75%/3.5%] md:w-[124px]", lap: "-ml-[7%]" },
  page: { row: "", card: "w-[108px] rounded-[4.75%/3.5%] md:w-[150px]", lap: "-ml-[7%]" },
} as const;

export function Fan({ cards, size }: { cards: readonly string[]; size: keyof typeof SIZES }) {
  const s = SIZES[size];
  return (
    <div aria-hidden className={`relative flex flex-none justify-center ${s.row}`}>
      {cards.map((src, i) => (
        // eslint-disable-next-line @next/next/no-img-element -- a card image is a remote Scryfall image
        <img key={src} src={src} width={488} height={680} alt="" className={`relative h-auto ${s.card} shadow-[0_10px_24px_rgba(0,0,0,.6)] ${i ? s.lap : ""} ${TILT[i]}`} />
      ))}
    </div>
  );
}

/** The middle card's art, blurred, behind the fan and the words. Its box clips it. */
export function FanGlow({ art }: { art: string }) {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-[-40px] opacity-[.28] [filter:blur(34px)_saturate(1.25)]">
      <ArtLayer src={art} />
    </div>
  );
}
