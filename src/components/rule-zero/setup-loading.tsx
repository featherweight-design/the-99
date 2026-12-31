// Who's playing while its players are read (Hugh, 2026-12-24: the sheet opens at the press): the member tiles as shapes, at
// `MemberTile`'s own art height and lines, in the same grid. A read that failed says so here, with the way to try again.
import { ruleZeroCopy } from "../../lib/copy/rule-zero";
import { GhostButton } from "../ui/button";
import { LineShape, LoadingShapes } from "../ui/loading-shapes";
import { MutationError } from "../ui/mutation-error";

const copy = ruleZeroCopy.setup;

/** The decks step while the table is read: one seat row's shape for each player, at `SeatRow`'s own art, lines and box. */
export function SeatRowsLoading({ rows }: { rows: number }) {
  return (
    <LoadingShapes label={copy.loading} className="flex flex-col gap-[8px]">
      {Array.from({ length: rows }, (_, i) => (
        <span key={i} data-testid="seat-row-loading" className="flex min-h-[64px] items-center gap-[12px] rounded-[10px] bg-[color:var(--surface-rail)] py-[8px] pl-[8px] pr-[6px] [border:1px_solid_var(--border)]">
          <span className="h-[46px] w-[64px] flex-none rounded-[7px] bg-[color:var(--elevated)]" />
          <span className="flex min-w-0 flex-1 flex-col gap-[3px]">
            <LineShape w={44} h={8} line={18} />
            <LineShape w={`${[52, 44, 60, 48][i % 4]}%`} h={10} line={21} />
            <LineShape w={`${[40, 50, 36, 46][i % 4]}%`} h={7} line={16} />
          </span>
        </span>
      ))}
    </LoadingShapes>
  );
}

export function PlayersLoading({ onRetry }: { onRetry?: () => void }) {
  if (onRetry) {
    return (
      <div className="flex flex-col items-start gap-[12px]">
        <MutationError message={copy.loadFailed} />
        <GhostButton type="button" onClick={onRetry} className="min-h-[36px] rounded-[8px] px-[13px] text-[13px] font-semibold">{copy.retry}</GhostButton>
      </div>
    );
  }
  return (
    <LoadingShapes label={copy.loading}>
      <div data-testid="players-loading" className="grid grid-cols-3 gap-x-[10px] gap-y-[12px] md:grid-cols-5">
        {[62, 48, 70, 54, 66].map((w, i) => (
          <span key={i} className="min-w-0">
            <span className="block h-[74px] w-full rounded-[10px] bg-[color:var(--elevated)] md:h-[84px]" />
            <LineShape w={`${w}%`} h={9} line={20} className="mt-[6px]" />
            <LineShape w="40%" h={7} line={15} className="mt-[6px]" />
          </span>
        ))}
      </div>
      {/* The row under the tiles, for someone not here yet. */}
      <span className="mt-[12px] flex min-h-[56px] items-center gap-[12px] rounded-[10px] px-[12px] py-[8px] [border:1.5px_dashed_var(--border-dashed)]">
        <span className="h-[30px] w-[30px] flex-none rounded-[9px] [border:1px_solid_var(--border-strong)]" />
        <span className="flex min-w-0 flex-1 flex-col">
          <LineShape w={208} h={9} line={20} />
          <LineShape w={132} h={8} line={20} />
        </span>
      </span>
    </LoadingShapes>
  );
}
