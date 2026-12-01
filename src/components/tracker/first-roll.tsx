"use client";

// Random's d20 for who goes first (README: "Random rolls the d20 on screen for each seat"). The game has already started
// on the winner; this only shows how. One die per seat is thrown across the screen, and once they land each seat's
// number rings up on its own panel, turned to face that player. A tie for the highest throws again for the tied seats
// only, and the winner's ring gains "Goes first". A tap anywhere clears it, at any point. The rounds are decided before
// anything is thrown (`rollForFirst`), so the physics never chooses a number.

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { trackerCopy } from "../../lib/copy/tracker";
import { PersonText } from "../../lib/person-name";
import type { FirstRoll as Rolls } from "../../lib/tracker/first-roll";
import type { Layout } from "../../lib/tracker/layouts";
import type { PlaySeat } from "../../lib/tracker/seat";
import { type Aim, dieShare, hideDice, throwDice } from "./dice";
import { DiceResult } from "./dice-roll";

const copy = trackerCopy.firstRoll;
/** README: the dice land and rest 0.5 s before they clear for the numbers. */
const LAND_MS = 500;
/** How long a tied round's numbers stay up before the tied seats throw again. */
const TIE_MS = 1200;

/** The board stands as dealt this long before the first throw, so the throw is seen starting (not already in the air). */
export const PRE_ROLL_MS = 1000;

/** How far outward of its cell, past the board's middle line, a die starts: the throw comes in from the thrower's side, as a share of the cell's offset from the middle. */
const THROW_BACK = 1;

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function FirstRoll({ rolls, layout, seats, onSettled, onDone }: { rolls: Rolls; layout: Layout; seats: readonly PlaySeat[]; onSettled: () => void; onDone: () => void }) {
  // The last round whose numbers are on the panels; -1 while the first throw is in the air.
  const [shown, setShown] = useState(-1);
  // Each round's die size relative to the phone's: the settled ring, its number and its mark are drawn at the same share.
  const [shares, setShares] = useState<number[]>([]);
  const settled = useEffectEvent(onSettled);
  const root = useRef<HTMLDivElement>(null);
  // One die per seat, thrown from where that seat sits toward the middle of the board (#3569). The seats' cells are laid
  // over the board, so their centres are read off it and the dice are thrown in viewport pixels.
  const aims = useEffectEvent((round: Rolls["rounds"][number]): Aim[] => {
    const board = (root.current?.offsetParent ?? document.documentElement).getBoundingClientRect();
    const mid = { x: board.left + board.width / 2, y: board.top + board.height / 2 };
    return round.map((r) => {
      const cell = layout.cells[seats.findIndex((s) => s.seat === r.seat)];
      const centre = { x: board.left + ((cell.x + cell.w / 2) / layout.canvas.w) * board.width, y: board.top + ((cell.y + cell.h / 2) / layout.canvas.h) * board.height };
      // Thrown in from the thrower's side of the board, toward the middle of its own cell, and kept inside it.
      const from = {
        x: Math.min(board.right, Math.max(board.left, centre.x + (centre.x - mid.x) * THROW_BACK)),
        y: Math.min(board.bottom, Math.max(board.top, centre.y + (centre.y - mid.y) * THROW_BACK)),
      };
      const cellBox = {
        l: board.left + (cell.x / layout.canvas.w) * board.width,
        t: board.top + (cell.y / layout.canvas.h) * board.height,
        r: board.left + ((cell.x + cell.w) / layout.canvas.w) * board.width,
        b: board.top + ((cell.y + cell.h) / layout.canvas.h) * board.height,
      };
      return { from, to: centre, cell: cellBox };
    });
  });
  useEffect(() => {
    let live = true;
    void (async () => {
      // Reduced motion throws nothing, so there is nothing to see begin: no hold.
      if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) await wait(PRE_ROLL_MS);
      for (let i = 0; i < rolls.rounds.length && live; i++) {
        if (i > 0) await wait(TIE_MS);
        if (!live) return;
        const aim = aims(rolls.rounds[i]);
        const thrown = await throwDice("d20", rolls.rounds[i].map((r) => r.value), aim);
        if (thrown) await wait(LAND_MS);
        if (!live) return;
        hideDice();
        const share = dieShare(aim);
        setShares((s) => Object.assign([...s], { [i]: share }));
        setShown(i);
        // The last round's dice have stopped and its numbers are up: only now may the board show who goes first.
        if (i === rolls.rounds.length - 1) settled();
      }
    })();
    return () => {
      live = false;
      hideDice();
    };
  }, [rolls]);

  // Each seat's latest number up to the round on screen, and whether it is still in the running there.
  const latest = new Map<number, { value: number; live: boolean; share: number }>();
  for (let i = 0; i <= shown; i++) {
    for (const r of rolls.rounds[i]) latest.set(r.seat, { value: r.value, live: true, share: shares[i] ?? 1 });
    if (i > 0) for (const r of rolls.rounds[i - 1]) if (!rolls.rounds[i].some((x) => x.seat === r.seat)) latest.get(r.seat)!.live = false;
  }
  const last = shown === rolls.rounds.length - 1;
  const top = shown < 0 ? 0 : Math.max(...rolls.rounds[shown].map((r) => r.value));
  const winner = seats.find((s) => s.seat === rolls.first);

  return (
    <div ref={root} data-testid="first-roll" data-round={shown} data-done={last ? "" : undefined}>
      <button type="button" aria-label={copy.play} onClick={onDone} className="fixed inset-0 z-50 cursor-default bg-[rgba(0,0,0,.55)]" />
      {layout.cells.map((cell, i) => {
        const seat = seats[i];
        const got = seat && latest.get(seat.seat);
        if (!got) return null;
        const tied = !last && got.live && got.value === top;
        const first = last && seat.seat === rolls.first;
        // Once the winner is known every other seat dims; before that, only the seats a tie left out.
        const dim = last ? !first : !got.live;
        return (
          <div
            key={seat.seat}
            aria-hidden
            className="pointer-events-none absolute z-[70] grid place-items-center"
            style={{ left: `${(cell.x / layout.canvas.w) * 100}%`, top: `${(cell.y / layout.canvas.h) * 100}%`, width: `${(cell.w / layout.canvas.w) * 100}%`, height: `${(cell.h / layout.canvas.h) * 100}%` }}
            data-first-roll-seat={seat.seat}
            data-value={got.value}
            data-first={first ? "" : undefined}
            data-dim={dim ? "" : undefined}
          >
            <div
              // A seat out of the running dims by brightness, not opacity, so its life number never shows through the ring.
              className={"flex flex-col items-center motion-safe:transition-[filter] motion-safe:duration-300 " + (dim ? "[filter:brightness(.45)]" : "")}
              style={{ gap: 6 * got.share, ...(cell.rot === 0 ? null : { transform: `rotate(${cell.rot}deg)` }) }}
            >
              <DiceResult value={String(got.value)} scale={got.share} />
              {first ? <em className="font-mono not-italic text-[color:var(--accent-text)]" style={{ fontSize: 11 * got.share }}>{copy.goesFirst}</em> : null}
              {tied ? <em className="font-mono not-italic text-[color:var(--fg-muted)]" style={{ fontSize: 11 * got.share }}>{copy.tie}</em> : null}
            </div>
          </div>
        );
      })}
      <p className="sr-only" aria-live="polite" role="status">
        {shown < 0 ? null : last && winner ? (
          winner.you ? copy.youFirst : <PersonText text={copy.first(winner.name)} />
        ) : (
          copy.tie
        )}
      </p>
    </div>
  );
}
