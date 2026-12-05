// A guest at the setter's own table (D10 addendum, G4): drawn after the table's seats, on this device only. A guest
// is not on The 99, so the seat carries the shipped `guest` tag and `No deck`, and its sub line says it is not in the
// read. Same shell, art box and grid as `TableSeat`, so the two sit as one list at both widths. The name is the
// setter's own typing on this device, never another reader's, so it is plain text.

import { ruleZeroCopy } from "../../lib/copy/rule-zero";
import { trackerCopy } from "../../lib/copy/tracker";

const entry = trackerCopy.entry;

export function GuestSeat({ name }: { name: string }) {
  const initials = name.trim().slice(0, 2).toUpperCase();
  return (
    <article
      aria-label={name}
      data-testid="table-guest"
      className="relative overflow-hidden rounded-[12px] border border-[color:var(--border-strong)] bg-[color:var(--surface-rail)]"
    >
      <div className="relative grid grid-cols-[84px_minmax(0,1fr)] gap-x-[12px] p-[12px] xl:grid-cols-[132px_minmax(0,1fr)] xl:items-center xl:gap-x-[18px] xl:pl-[12px] xl:pr-[16px]">
        <span
          aria-hidden
          className="flex h-[60px] w-[84px] items-center justify-center overflow-hidden rounded-[9px] bg-[radial-gradient(120px_80px_at_50%_40%,var(--elevated),var(--surface))] [border:1px_solid_rgba(255,255,255,.08)] xl:h-[92px] xl:w-[132px] xl:rounded-[10px]"
        >
          <span data-testid="guest-initials" className="font-display text-[22px] font-bold text-[color:var(--fg-muted)] xl:text-[26px]">
            {initials}
          </span>
        </span>
        <span className="flex min-w-0 flex-col gap-[3px] xl:gap-[4px]">
          <span className="flex min-w-0 items-baseline gap-[7px] text-[15px] font-semibold text-[color:var(--fg)] xl:gap-[8px] xl:text-[16px]">
            <span data-testid="guest-name" className="min-w-0 truncate">{name}</span>
            <small className="flex-none whitespace-nowrap font-mono text-[10px] font-normal text-[color:var(--fg-muted)]">{entry.guestTag}</small>
          </span>
          <span className="truncate text-[13.5px] text-[color:var(--fg-muted)] xl:text-[14px]">{entry.noDeck}</span>
          <span className="truncate font-mono text-[10.5px] text-[color:var(--fg-faint)]">{ruleZeroCopy.seat.guestSub}</span>
        </span>
      </div>
    </article>
  );
}
