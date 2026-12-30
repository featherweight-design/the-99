"use client";
// The Friends section's life tracker: the tracker's own `Panel` and `Spine` on its four-player tablet board, a few rounds in, drawn
// smaller to fit and inert. The game is the demo's, so the picture and the demo's last step show the same table.

import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { trackerCopy } from "../../lib/copy/tracker";
import { demoGame, demoSeats } from "../../lib/demo/tracker-game";
import { replay } from "../../lib/tracker/engine";
import { layoutsFor } from "../../lib/tracker/layouts";
import { Panel } from "../tracker/panel";
import { Spine } from "../tracker/spine";

const none = () => {};
const layout = layoutsFor("tablet", 4)[0];
const { w, h } = layout.canvas;

export function TrackerShot({ label, played }: { label: string; played: Parameters<typeof demoSeats>[0] }) {
  const seats = useMemo(() => demoSeats(played), [played]);
  const state = useMemo(() => replay(demoGame(seats, layout.id)), [seats]);
  const bySeat = new Map(seats.map((s) => [s.seat, s]));
  const nameOf = (seat: number | null) => (seat === null ? null : (bySeat.get(seat)?.name ?? null));
  const frame = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.45);
  useLayoutEffect(() => {
    const el = frame.current;
    if (!el) return;
    const read = () => setScale(el.clientWidth / w || 1);
    read();
    const watch = new ResizeObserver(read);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  const holder = (kind: "monarch" | "initiative") => ({ held: state[kind] !== null, art: state[kind] === null ? null : (bySeat.get(state[kind])?.art ?? null), label: "" });
  return (
    <div role="img" aria-label={label} className="overflow-hidden rounded-[14px] border border-solid border-[color:var(--border-strong)] bg-[color:var(--bg)] shadow-[0_14px_36px_rgba(0,0,0,0.3)]">
      <div ref={frame} inert aria-hidden="true" className="relative overflow-clip" style={{ aspectRatio: `${w} / ${h}` }}>
        <div className="absolute left-0 top-0 origin-top-left" style={{ width: w, height: h, transform: `scale(${scale})` }}>
          {layout.cells.map((cell, i) => {
            const seat = seats[i];
            return (
              <Panel
                key={seat.seat}
                cell={cell}
                canvas={layout.canvas}
                seat={seat}
                state={state.seats.find((x) => x.seat === seat.seat)!}
                active={state.active === seat.seat}
                round={state.round}
                seats={bySeat}
                monarch={state.monarch === seat.seat}
                initiative={state.initiative === seat.seat}
                disabled={false}
                onSheet={none}
                onLife={none}
                onEndTurn={none}
                onUndo={none}
                tablet
                foot={layout.foot === true}
              />
            );
          })}
          <Spine
            rect={layout.spine}
            canvas={layout.canvas}
            round={state.round}
            turns={state.turns}
            onTurns={none}
            roundLabel={trackerCopy.strip.roundAria(state.round, nameOf(state.active) ?? "")}
            monarch={holder("monarch")}
            initiative={holder("initiative")}
            day={state.day}
            pick={null}
            canUndo
            menu={false}
            back={null}
            onPick={none}
            onDay={none}
            onDice={none}
            onUndo={none}
            onMenu={none}
          />
        </div>
      </div>
    </div>
  );
}
