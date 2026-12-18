// The release page's skeleton (C10): the hero's box at its size and a block of tile placeholders, in the page's own
// column, with no busy edge (a skeleton is not a press).
import { TileSkeleton } from "../ui/tile-skeleton";
import { CARD_GRID_TRACKS } from "../ui/card-grid";

export function ReleaseLoading() {
  return (
    <main aria-busy="true" className="mx-auto flex w-full max-w-[1180px] flex-col gap-[36px] px-[16px] pt-[16px] pb-[48px] md:gap-[44px] md:px-[34px] md:pt-[28px]">
      <div data-release-loading="" className="h-[420px] rounded-[14px] [border:1px_solid_var(--border)] bg-[color:var(--surface-rail)] md:h-[330px]" />
      <div className={`grid ${CARD_GRID_TRACKS} gap-x-[8px] gap-y-[18px] md:gap-x-[20px]`}>
        {[0, 1, 2, 3, 4, 5].map((i) => <TileSkeleton key={i} index={i} />)}
      </div>
    </main>
  );
}
