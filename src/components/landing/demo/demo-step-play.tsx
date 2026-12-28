"use client";
// The last step, the life tracker: a real table to press, a few rounds in. The signed-in tracker's own drawing parts (`Panel`,
// `Spine`, `Sheet`, `DiceRoll`, `Result`) over the game engine, with the game held in this step's state alone: nothing is saved to
// the device or sent. `PlaySurface` itself is not used, because it carries the server's saves and the reader's own held game.
// Left out for the same reason: What's what and Back in the Menu, and Log this game on the result.

import { useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState } from "react";

import { DiceResult, DiceRoll, type Roll } from "../../tracker/dice-roll";
import { rollFair, SIDES, type DieKind } from "../../tracker/dice";
import { Panel, type SeatPick } from "../../tracker/panel";
import { Result } from "../../tracker/result";
import { Sheet, type SheetView } from "../../tracker/sheet";
import { Spine } from "../../tracker/spine";
import { useMinWidth } from "../../ui/use-min-width";
import { trackerCopy } from "../../../lib/copy/tracker";
import { demoGame, demoSeats } from "../../../lib/demo/tracker-game";
import type { Projected } from "../../../lib/demo/projected";
import { endingLine } from "../../../lib/tracker/ending";
import { commit as commitAction, isOver, replay, undo as undoAction, type Action } from "../../../lib/tracker/engine";
import { layoutsFor } from "../../../lib/tracker/layouts";
import { landLife } from "../../../lib/tracker/result";

const copy = trackerCopy;
/** The size a phone's table is laid out at: the window a phone's browser leaves the tracker. End turn is its arrow alone there, as a
 *  seat that short has no room for the words (`END_TURN_LABEL`); a tablet's is the layout's own canvas, words and all. */
const PHONE_TABLE = { w: 307, h: 664 };
/** The drawn height from which the table holds the tablet's coin with its result under it; a shorter one takes the phone's coin. */
const BIG_COIN_FROM = 460;
/** What the strip and the seats hold open in their own state: the dice menu, a seat's +N card and its quick stepper. */
const HELD_BY_PARTS = "[data-testid=dice-menu], [data-testid=panel-peek], [data-testid=panel-quick-step]";

export function StepPlay({ data }: { data: Projected }) {
  // The board a tablet lays flat where there is room for it, and a phone's own where there is not.
  const wide = useMinWidth("(min-width: 768px)");
  const layout = layoutsFor(wide ? "tablet" : "phone", 4)[0];
  const table = wide ? layout.canvas : PHONE_TABLE;
  const seats = useMemo(() => demoSeats(data.decks.played), [data]);
  const opening = useMemo(() => demoGame(seats, layout.id), [seats, layout.id]);
  const [game, setGame] = useState(opening);
  const [menu, setMenu] = useState(false);
  const [sheet, setSheet] = useState<SheetView | null>(null);
  const [pick, setPick] = useState<"monarch" | "initiative" | null>(null);
  const [roll, setRoll] = useState<Roll | null>(null);
  // The table is laid out at a real device's size and drawn smaller to fit the step, as a picture of the device would be. Laid out at
  // the step's own size, the buttons kept their size while the seats shrank: End turn filled its seat, or lost its words on a phone.
  const frame = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  useLayoutEffect(() => {
    const el = frame.current;
    if (!el) return;
    const read = () => setScale(el.clientWidth / table.w || 1);
    read();
    const watch = new ResizeObserver(read);
    watch.observe(el);
    return () => watch.disconnect();
  }, [table.w]);
  const pendingFrom = useRef(new Map<number, () => number>());

  const state = useMemo(() => replay(game), [game]);
  const over = isOver(state);
  if (over && (sheet || menu || pick)) {
    setSheet(null);
    setMenu(false);
    setPick(null);
  }
  const bySeat = new Map(seats.map((s) => [s.seat, s]));
  const nameOf = (seat: number | null) => (seat === null ? null : (bySeat.get(seat)?.name ?? null));
  const commit = (a: Action) => setGame((g) => commitAction(g, a));
  const undo = () => setGame((g) => undoAction(g));
  const rollDie = (kind: DieKind) => setRoll((r) => ({ kind, values: [rollFair(SIDES[kind])], k: (r?.k ?? 0) + 1 }));
  // Escape closes what is open over the table; only with nothing open does it reach the demo's own dialog, whose listener is on the
  // window. What is open is read on the way down, before any part closes itself, and the key is stopped at the document, so it works
  // wherever focus is (a die chosen from its menu leaves focus on the page). The Menu, the dice menu and a seat's cards close themselves.
  const anyOpen = useEffectEvent(() => Boolean(sheet || menu || pick || roll) || Boolean(frame.current?.querySelector(HELD_BY_PARTS)));
  useEffect(() => {
    let open = false;
    const down = (e: KeyboardEvent) => {
      if (e.key === "Escape") open = anyOpen();
    };
    const up = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || !open) return;
      open = false;
      e.stopPropagation();
      setSheet(null);
      setPick(null);
      setRoll(null);
    };
    document.addEventListener("keydown", down, true);
    document.addEventListener("keydown", up);
    return () => {
      document.removeEventListener("keydown", down, true);
      document.removeEventListener("keydown", up);
    };
  }, []);
  const holder = (kind: "monarch" | "initiative") => ({
    held: state[kind] !== null,
    art: state[kind] === null ? null : (bySeat.get(state[kind])?.art ?? null),
    label: kind === "monarch" ? copy.strip.monarchAria(nameOf(state.monarch)) : copy.strip.initiativeAria(nameOf(state.initiative)),
  });
  const seatPick = (seat: number, out: boolean): SeatPick | null => {
    if (!pick || out) return null;
    const now = state[pick] === seat;
    const name = nameOf(seat) ?? "";
    return {
      kind: pick,
      now,
      label: pick === "monarch" ? (now ? copy.pick.monarchNow : copy.pick.crown(name)) : now ? copy.pick.initiativeNow : copy.pick.giveInitiative(name),
      onPick: () => {
        setPick(null);
        if (!now) commit({ t: pick, seat });
      },
    };
  };
  const ending = over ? endingLine(game, seats) : null;
  const again = roll ? (roll.kind === "coin" ? copy.dice.flipAgain(roll.values[0] === 1 ? copy.dice.heads : copy.dice.tails) : copy.dice.rollAgain(copy.dice.rolled(roll.values[0]))) : "";

  return (
    // The board keeps its own shape: as wide as the step, or as tall as the window leaves under the frame's bars, whichever is less.
    <div ref={frame} data-testid="demo-play" className="relative mx-auto mt-[14px]" style={{ aspectRatio: `${layout.canvas.w} / ${layout.canvas.h}`, width: `min(100%, calc((100dvh - ${wide ? 150 : 170}px) * ${layout.canvas.w} / ${layout.canvas.h}))` }}>
      <div className="absolute inset-0 overflow-clip" style={{ borderRadius: 18 * scale }}>
      <div className="absolute left-0 top-0 origin-top-left" style={{ width: table.w, height: table.h, transform: `scale(${scale})` }}>
      {layout.cells.map((cell, i) => {
        const seat = seats[i];
        const s = state.seats.find((x) => x.seat === seat.seat)!;
        return (
          <Panel
            key={seat.seat}
            cell={cell}
            canvas={layout.canvas}
            seat={seat}
            state={s}
            active={state.turns && state.active === seat.seat}
            round={state.turns ? state.round : null}
            seats={bySeat}
            monarch={state.monarch === seat.seat}
            initiative={state.initiative === seat.seat}
            onSheet={(tab, focus) => setSheet({ seat: seat.seat, tab: tab ?? "damage", focus })}
            onCounter={(key, delta) => commit({ t: "counter", seat: seat.seat, key, delta })}
            disabled={over}
            pick={seatPick(seat.seat, s.out !== null)}
            onLife={(delta) => commit(landLife(state, seat.seat, delta, () => [...pendingFrom.current].filter(([n]) => n !== seat.seat).map(([n, take]) => ({ seat: n, delta: take() }))))}
            pendingFrom={pendingFrom}
            tablet={wide}
            foot={layout.foot === true}
            onEndTurn={() => commit({ t: "endTurn" })}
            onUndo={undo}
          />
        );
      })}
      <div aria-hidden className={"pointer-events-none absolute inset-0 z-10 bg-[rgba(14,20,40,.22)] motion-safe:transition-opacity motion-safe:duration-[.6s] " + (state.day === "night" ? "opacity-100" : "opacity-0")} />
      <Spine
        rect={layout.spine}
        canvas={layout.canvas}
        round={state.round}
        turns={state.turns}
        onTurns={() => commit({ t: "turns", on: !state.turns })}
        roundLabel={copy.strip.roundAria(state.round, nameOf(state.active) ?? "")}
        monarch={holder("monarch")}
        initiative={holder("initiative")}
        day={state.day}
        pick={pick}
        canUndo={state.entries > 0}
        menu={menu}
        back={null}
        onPick={(kind) => setPick((p) => (p === kind ? null : kind))}
        onDay={() => commit({ t: "day", value: state.day === "day" ? "night" : "day" })}
        onDice={rollDie}
        onUndo={undo}
        onMenu={() => {
          setMenu((m) => !m);
          setPick(null);
          setSheet(null);
        }}
      />
      {sheet && !over ? (
        <Sheet view={sheet} seats={seats} state={state} game={game} rot={layout.cells[seats.findIndex((s) => s.seat === sheet.seat)].rot} tablet={wide} onView={setSheet} onClose={() => setSheet(null)} onCommit={commit} onUndo={undo} />
      ) : null}
      {over ? (
        <Result
          state={state}
          seats={seats}
          podName={null}
          startedAt={undefined}
          endedAt={undefined}
          saved={null}
          logHref={null}
          backHref={null}
          tablet={wide}
          closed={null}
          closesAt={null}
          undo={ending ? { line: ending, busy: false, onUndo: undo, error: null } : null}
          logged={null}
          onRematch={() => setGame(opening)}
        />
      ) : null}
      </div>
      </div>
      {/* Outside the scaled table, so the button on a landed die is placed in the page's own pixels, and outside its clip, so a short table never cuts the result. The dice are thrown over the table alone (`within`). */}
      {roll ? (
        <DiceRoll roll={roll} label={again} onAgain={() => rollDie(roll.kind)} onClose={() => setRoll(null)} tablet={wide && table.h * scale >= BIG_COIN_FROM} within={frame}>
          <DiceResult value={roll.kind === "coin" ? (roll.values[0] === 1 ? copy.dice.heads : copy.dice.tails) : String(roll.values[0])} />
          <button type="button" onClick={() => rollDie(roll.kind)} className="min-h-[48px] whitespace-nowrap rounded-full bg-[color:var(--elevated)] px-5 text-[15px] font-semibold text-[color:var(--fg)]" data-testid="dice-again">
            {again}
          </button>
        </DiceRoll>
      ) : null}
    </div>
  );
}
