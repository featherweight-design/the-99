"use client";
// The table in turn order (stack guide R4): whose turn it is stands first, arrows point to who acts next, and the line above
// goes from the last player back to the first. The ring is priority. It slides to the next player, and comes in fresh when it
// goes back to the start, so it never slides backwards over players it has already been to.
import { useState, type ReactNode } from "react";

export type TurnSeat = { id: number; name: ReactNode; face: ReactNode };

const Tick = () => <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>;
const Next = () => <svg width="7" height="12" viewBox="0 0 7 12" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M1 1l5 5-5 5" /></svg>;

/** `size` is the face's, in px. `acts` is null for the moment when everyone has passed. */
export function TurnOrder({ seats, acts, passed, size, label, aria, note }: { seats: readonly TurnSeat[]; acts: number | null; passed: readonly number[]; size: number; label: ReactNode; aria?: string; note?: { acts: string; passed: string } }) {
  const n = seats.length;
  const at = acts === null ? -1 : seats.findIndex((s) => s.id === acts);
  // The last player it was on, so the ring fades where it is, and how often it has been round.
  const [ring, setRing] = useState({ at: Math.max(at, 0), lap: 0 });
  if (at >= 0 && at !== ring.at) setRing({ at, lap: at < ring.at ? ring.lap + 1 : ring.lap });
  const line = "h-[9px] flex-1 border-0 border-t border-solid border-[color:var(--border-strong)] ";
  return (
    <div>
      <div aria-hidden className="flex items-start gap-[8px] pt-[6px]" style={{ paddingInline: `${50 / n}%` }}>
        <span className={line + "relative rounded-tl-[8px] [border-left-width:1px]"}>
          <svg width="9" height="6" viewBox="0 0 9 6" fill="none" stroke="var(--fg-muted)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="absolute -bottom-[2px] -left-[5px]"><path d="M1 1l3.5 3.5L8 1" /></svg>
        </span>
        <span className="-mt-[7px] whitespace-nowrap text-[12px] leading-[14px] text-[color:var(--fg-muted)]">{label}</span>
        <span className={line + "rounded-tr-[8px] [border-right-width:1px]"} />
      </div>
      <ol aria-label={aria} className="relative m-0 mt-[8px] flex list-none p-0">
        <span key={ring.lap} aria-hidden data-turn-ring={ring.at} className={"pointer-events-none absolute top-[-4px] rounded-full shadow-[inset_0_0_0_2px_var(--accent)] motion-safe:animate-[turn-ring-in_.3s_ease-out] motion-safe:transition-[left,opacity] motion-safe:duration-[420ms] motion-safe:ease-[cubic-bezier(.3,.7,.2,1)] " + (at < 0 ? "opacity-0" : "")}
          style={{ width: size + 8, height: size + 8, marginLeft: -(size + 8) / 2, left: `${((ring.at + 0.5) * 100) / n}%` }} />
        {seats.map((s, i) => {
          const on = i === at, done = passed.includes(s.id);
          return (
            <li key={s.id} className="relative flex min-w-0 flex-1 flex-col items-center gap-[4px] text-center">
              {i ? <span aria-hidden className={"absolute left-[-3px] grid place-items-center " + (on && ring.lap === 0 ? "text-[color:var(--accent-text)]" : "text-[color:var(--fg-muted)]")} style={{ height: size }}><Next /></span> : null}
              <span className="relative block rounded-full" style={{ width: size, height: size }}>
                {s.face}
                {done ? <span className="absolute -bottom-0.5 -right-0.5 grid size-[18px] place-items-center rounded-full bg-[color:var(--fg)] text-[color:var(--bg)] motion-safe:animate-[turn-tick_.26s_cubic-bezier(.3,1.5,.5,1)]"><Tick /></span> : null}
              </span>
              <span className="mt-[2px] max-w-full truncate px-[3px] text-[12.5px] font-semibold text-[color:var(--fg)]">{s.name}</span>
              {note ? <span className={"h-[14px] font-mono text-[10.5px] leading-[14px] " + (on ? "text-[color:var(--accent-text)]" : "text-[color:var(--fg-muted)]")}>{on ? note.acts : done ? note.passed : null}</span> : null}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
