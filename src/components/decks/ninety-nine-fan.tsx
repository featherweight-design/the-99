// The Games tab's empty mark, shared (empty states with a graphic R2): the Proxies list and Decks › Stats' Last played draw it too.
// `small` is the panel size, for a dashed box under a section head.

// The brand sheet's secondary mark — three cards fanned at -18°, 0° and +18°,
// the front one carrying the numerals. Decoration only: the heading carries the
// meaning, so it is hidden from the accessibility tree. The brand sheet gives
// the three fills as literal hexes; they ship as the nearest surface tokens
// because six themes redefine the palette and a component naming a hex fails
// the repo's own test.
export function NinetyNineFan({ small = false }: { small?: boolean }) {
  const shift = small ? "translate-x-[11px] md:translate-x-[14px]" : "translate-x-[14px] md:translate-x-[21px]";
  const back = small ? "-translate-x-[11px] md:-translate-x-[14px]" : "-translate-x-[14px] md:-translate-x-[21px]";
  const card = small
    ? "absolute w-[30px] h-[46px] md:w-[38px] md:h-[58px] rounded-[5px] md:rounded-[6px] border-[1.5px]"
    : "absolute w-[38px] h-[58px] md:w-[56px] md:h-[84px] rounded-[6px] md:rounded-[8px] border-[1.5px]";
  return (
    <div
      aria-hidden
      className={small
        ? "relative flex-none flex items-center justify-center w-[72px] h-[64px] md:w-[96px] md:h-[80px]"
        : "relative flex-none flex items-center justify-center w-[96px] h-[96px] md:w-[150px] md:h-[150px] mx-auto md:mx-0"}
    >
      <div className={card + " bg-elevated border-border-strong -rotate-[18deg] " + back} />
      <div className={card + " bg-surface-raised border-border-dashed"} />
      <div
        className={
          card +
          " flex items-center justify-center bg-[color-mix(in_srgb,var(--accent)_14%,var(--surface))] border-accent rotate-[18deg] font-display font-extrabold text-accent-text " +
          shift + (small ? " text-[12px] md:text-[15px]" : " text-[15px] md:text-[22px]")
        }
      >
        99
      </div>
    </div>
  );
}
