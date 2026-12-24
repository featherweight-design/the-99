// Who's playing while its players are read (Hugh, 2026-12-24: the sheet opens at the press): the member tiles as shapes, at
// `MemberTile`'s own art height and lines, in the same grid. A read that failed says so here, with the way to try again.
import { ruleZeroCopy } from "../../lib/copy/rule-zero";
import { GhostButton } from "../ui/button";
import { LineShape, LoadingShapes } from "../ui/loading-shapes";
import { MutationError } from "../ui/mutation-error";

const copy = ruleZeroCopy.setup;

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
    </LoadingShapes>
  );
}
