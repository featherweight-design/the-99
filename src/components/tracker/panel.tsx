"use client";

// One seat's panel (F03, F04, F10): the commander's art, the life number, a left and right half to tap, the turn ring
// and End turn on the active seat, and the flipped Out face. The panel is laid out in its own upright frame and turned
// to face its seat (`Cell.rot`), so every control lives where that player's hand is.

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from "react";
import { trackerCopy } from "../../lib/copy/tracker";
import { lifeSize, type Cell } from "../../lib/tracker/layouts";
import { commanderArt, commanderOf, TAX_PER_CAST, type PlaySeat } from "../../lib/tracker/seat";
import { COUNTER_KEYS, type CounterKey, type SeatState } from "../../lib/tracker/engine";
import { PersonName, PersonText, personAttrs, type PersonParts } from "../../lib/person-name";
import { FadingImg } from "../ui/hydrated-art";
import { CounterIcon, EndTurnIcon, InitiativeIcon, MonarchIcon, SheetChevronIcon, TaxUpIcon } from "./icons";
import { TurnRing } from "./turn-ring";

/** Picking who gets the crown or the initiative (F13): the seat's button over its panel, and what it says. */
export type SeatPick = { kind: "monarch" | "initiative"; now: boolean; label: string | PersonParts; onPick: () => void };

export type { PlaySeat } from "../../lib/tracker/seat";

/** Hold a half this long and it repeats by ten; the delta commits once nothing has been pressed for the window. */
const HOLD_MS = 480;
const REPEAT_MS = 380;
export const COMMIT_MS = 2000;
/**
 * End turn off the tablet's foot: its arrow alone in a 48px circle, and the label once the panel, at the size it is drawn on
 * this screen, runs 360px along its row. Under that the labelled pill reaches the middle of the row and covers the life number.
 * A sideways panel's row is its cell's height.
 */
const END_TURN_LABEL = {
  upright: { pill: "size-12 [@container_(min-width:360px)]:w-auto [@container_(min-width:360px)]:gap-2 [@container_(min-width:360px)]:px-[18px]", text: "hidden [@container_(min-width:360px)]:inline" },
  sideways: { pill: "size-12 [@container_(min-height:360px)]:w-auto [@container_(min-height:360px)]:gap-2 [@container_(min-height:360px)]:px-[18px]", text: "hidden [@container_(min-height:360px)]:inline" },
};

const copy = trackerCopy.panel;
/** Playtest addendum T1: End turn and the sheet button draw 48px on a phone (56px on the tablet's foot) and take presses 6px past
    their edge each way, so a thumb that lands near them still counts. */
const HIT = "relative after:absolute after:-inset-[6px] after:content-[''] ";
/** Playtest addendum T6: a badge chip's height, on the panel's box. A phone keeps 24px; a tablet or desktop seat scales with its
    panel's short side (12%), from 28px up to 46px, and the chip's type, icon, art and padding follow it. */
const chipVar = (tablet: boolean) => (tablet ? "clamp(28px, 12cqmin, 46px)" : "24px");
/** The pending life change of one panel: taps and holds add to it, and it commits as one entry after COMMIT_MS idle. */
function usePendingLife(commit: (delta: number) => void, disabled: boolean) {
  const [pending, setPending] = useState(0);
  /** The half under a finger now: its 10% wash draws only while pressed and nothing is held through the window (life-press addendum). */
  const [pressedHalf, setPressedHalf] = useState<1 | -1 | null>(null);
  /** Counts every step, taps and each hold repeat alike, with its direction: the number ticks and nudges on each one, and the commit changes neither. */
  const [step, setStep] = useState<{ n: number; dir: 1 | -1 }>({ n: 0, dir: 1 });
  /** The last pending change at its commit, kept so its fade-out can play after the live one unmounts; a new step replaces it at once. */
  const [ghost, setGhost] = useState<{ n: number; gain: number; loss: number } | null>(null);
  const total = useRef(0);
  /** R4: the gains and the losses of the pending change, kept apart so each shows on its own half (+3 by +, −2 by −); the
      commit is still their sum, one entry. */
  const parts = useRef({ gain: 0, loss: 0 });
  const [split, setSplit] = useState({ gain: 0, loss: 0 });
  const commitTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const holdTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const repeat = useRef<ReturnType<typeof setInterval> | null>(null);
  const held = useRef(false);
  /** The half currently pressed: a release only counts for the press that began it, and a second press replaces the first. */
  const pressed = useRef<1 | -1 | null>(null);
  const commitRef = useRef(commit);
  useEffect(() => {
    commitRef.current = commit;
  });

  const flush = useCallback(() => {
    if (commitTimer.current) clearTimeout(commitTimer.current);
    commitTimer.current = null;
    const delta = total.current;
    const { gain, loss } = parts.current;
    total.current = 0;
    parts.current = { gain: 0, loss: 0 };
    setPending(0);
    setSplit(parts.current);
    if (gain !== 0 || loss !== 0) setGhost({ n: Date.now(), gain, loss });
    if (delta !== 0) commitRef.current(delta);
  }, []);

  const add = useCallback(
    (delta: number) => {
      total.current += delta;
      parts.current = delta > 0 ? { ...parts.current, gain: parts.current.gain + delta } : { ...parts.current, loss: parts.current.loss + delta };
      setPending(total.current);
      setSplit(parts.current);
      setStep((st) => ({ n: st.n + 1, dir: delta > 0 ? 1 : -1 }));
      setGhost(null);
      if (commitTimer.current) clearTimeout(commitTimer.current);
      commitTimer.current = setTimeout(flush, COMMIT_MS);
    },
    [flush],
  );

  const stop = useCallback(() => {
    if (holdTimer.current) clearTimeout(holdTimer.current);
    if (repeat.current) clearInterval(repeat.current);
    holdTimer.current = null;
    repeat.current = null;
    pressed.current = null;
    setPressedHalf(null);
  }, []);

  const down = useCallback(
    (sign: 1 | -1) => {
      if (disabled) return;
      stop();
      pressed.current = sign;
      held.current = false;
      setPressedHalf(sign);
      holdTimer.current = setTimeout(() => {
        held.current = true;
        add(sign * 10);
        repeat.current = setInterval(() => add(sign * 10), REPEAT_MS);
      }, HOLD_MS);
    },
    [add, disabled, stop],
  );

  const up = useCallback(
    (sign: 1 | -1) => {
      if (disabled || pressed.current !== sign) return;
      const wasHold = held.current;
      stop();
      held.current = false;
      if (!wasHold) add(sign);
    },
    [add, disabled, stop],
  );

  // A pending change is lost with the panel only on unmount: leaving the screen commits it first.
  useEffect(() => () => {
    stop();
    if (commitTimer.current) {
      clearTimeout(commitTimer.current);
      if (total.current !== 0) commitRef.current(total.current);
    }
  }, [stop]);

  /** Hands over the pending change uncommitted, for a commit that ends the game to land it in the same entry. */
  const take = useCallback(() => {
    stop();
    if (commitTimer.current) clearTimeout(commitTimer.current);
    commitTimer.current = null;
    const delta = total.current;
    total.current = 0;
    parts.current = { gain: 0, loss: 0 };
    setPending(0);
    setSplit(parts.current);
    return delta;
  }, [stop]);

  /** A press that ends without a step (the finger slid off) just ends its wash; nothing is handed to the other half. */
  const cancel = stop;

  const clearGhost = useCallback(() => setGhost(null), []);

  return { pending, split, pressedHalf, step, ghost, clearGhost, down, up, cancel, take };
}

export function Panel({
  cell,
  canvas,
  seat,
  state,
  active,
  round,
  seats,
  monarch,
  initiative,
  disabled,
  pick,
  onSheet,
  onCounter,
  onLife,
  onEndTurn,
  onUndo,
  pendingFrom,
  tablet = false,
  foot = false,
}: {
  cell: Cell;
  canvas: { w: number; h: number };
  seat: PlaySeat;
  state: SeatState;
  active: boolean;
  /** The round, or null for a game with turns off. */
  round: number | null;
  /** Every seat at the table, by seat number: whose commander dealt the damage this seat has taken. */
  seats: ReadonlyMap<number, PlaySeat>;
  monarch: boolean;
  initiative: boolean;
  disabled: boolean;
  pick?: SeatPick | null;
  /** Open this seat's sheet: on its tab, or on one counter. */
  onSheet: (tab?: "damage" | "tax" | "counters", focus?: CounterKey) => void;
  /** Step one counter from its chip's quick stepper (playtest addendum T3). */
  onCounter?: (key: CounterKey, delta: 1 | -1) => void;
  onLife: (delta: number) => void;
  onEndTurn: () => void;
  onUndo: () => void;
  /** Where the surface reaches every panel's pending change (`take`), keyed by seat. */
  pendingFrom?: RefObject<Map<number, () => number>>;
  /** The tablet's seat with no deck says "no deck picked"; the phone's narrower name row says "no deck" (S2). */
  tablet?: boolean;
  /** The tablet grid boards' anatomy (F12, F18, F19): the name on the outer edge, a foot (56px or more, scaled with the chips) toward the strip. */
  foot?: boolean;
}) {
  const out = state.out !== null;
  const { pending, split, pressedHalf, step, ghost, clearGhost, down, up, cancel, take } = usePendingLife(onLife, disabled || out);
  useEffect(() => {
    const map = pendingFrom?.current;
    if (!map) return;
    map.set(seat.seat, take);
    return () => void map.delete(seat.seat);
  }, [pendingFrom, seat.seat, take]);
  const sideways = cell.rot === 90 || cell.rot === -90;
  const lifeFont = `calc(${lifeSize(tablet ? "tablet" : "phone", cell)} * 100cqw / ${cell.w})`;
  // ±N is a quarter of the life number, never under 22px (T4).
  const pendFont = `max(22px, calc(${lifeFont} * .25))`;
  const label = seat.you ? copy.ariaYou : copy.aria(seat.name);
  const sheetLabel = seat.you ? trackerCopy.sheet.ariaYou : trackerCopy.sheet.aria(seat.name);
  // The badges (F10, F12, F14): commander damage taken (that commander's art and the count), the top tax, each counter
  // set, then the monarch and initiative marks in the accent. Each count opens the sheet where it is changed.
  const hits = Object.entries(state.damage)
    .filter(([, n]) => n > 0)
    .map(([key, n]) => {
      const [from, cmdr] = key.split(":").map(Number);
      return { key, n, cmdr, p: seats.get(from) };
    })
    .filter((h): h is typeof h & { p: PlaySeat } => h.p !== undefined)
    .sort((a, b) => b.n - a.n || a.key.localeCompare(b.key));
  const topTax = Math.max(...state.tax.slice(0, state.commanders)) * TAX_PER_CAST;
  const setCounters = COUNTER_KEYS.filter((k) => state.counters[k] > 0);
  // R2: a stepped counter this seat has held keeps its chip at 0, dimmed and last, so the next rad lands on the same chip. The two
  // toggles (City's blessing, dungeon) are on or off, so off is simply gone.
  const zeroed = (state.seen ?? []).filter((k) => state.counters[k] === 0 && k !== "blessing" && k !== "dungeon");
  // Every badge as a compact chip. Each is a compact chip (art or icon and a figure; its words live in its aria-label), and the row keeps as many as
  // fit, whole, with a "+N" chip that opens the sheet on the first one left out (fit addendum).
  // Damage and poison are the two that end a game, so they lead, the nearest to lethal first (21 damage from one
  // commander, 10 poison); then tax, the other counters, and the marks.
  const DAMAGE_LETHAL = 21;
  const POISON_LETHAL = 10;
  const lethal: (Chip & { near: number })[] = [
    ...hits.map((h) => {
      const art = commanderArt(h.p, h.cmdr);
      return {
        key: h.key,
        near: h.n / DAMAGE_LETHAL,
        short: shortName(commanderOf(h.p, h.cmdr) ?? trackerCopy.sheet.commanderFallback),
        of: DAMAGE_LETHAL,
        text: copy.badge(commanderOf(h.p, h.cmdr) ?? trackerCopy.sheet.commanderFallback, h.n),
        figure: copy.badgeFigure(h.n),
        lead: (art ? "img" : "none") as "img" | "none",
        // eslint-disable-next-line @next/next/no-img-element -- the seat's own art, already loaded by its panel
        icon: art ? <img src={art} alt="" className={"shrink-0 rounded-full object-cover object-top " + (foot ? "size-5" : "size-[18px]")} /> : null,
        tab: "damage" as const,
      };
    }),
    ...setCounters.filter((k) => k === "poison").map((k) => ({ ...counterChip(k), near: state.counters[k] / POISON_LETHAL, of: POISON_LETHAL })),
  ].sort((a, b) => b.near - a.near);
  const chips: Chip[] = [
    ...lethal,
    ...(topTax > 0 ? [{ key: "tax", short: copy.peekTax, text: copy.badgeTax(topTax), figure: copy.badgeTaxFigure(topTax), icon: <TaxUpIcon size={12} />, tab: "tax" as const }] : []),
    ...setCounters.filter((k) => k !== "poison").map((k) => counterChip(k)),
    ...(monarch ? [{ key: "monarch", short: copy.monarch, text: copy.monarch, icon: <MonarchIcon size={12} />, accent: true }] : []),
    ...(initiative ? [{ key: "initiative", short: copy.initiative, text: copy.initiative, icon: <InitiativeIcon size={12} />, accent: true }] : []),
    ...zeroed.map((k) => ({ ...counterChip(k), dim: true })),
  ];
  function counterChip(k: CounterKey): Chip {
    return { key: k, short: trackerCopy.counters[k].name, text: copy.badge(trackerCopy.counters[k].name, state.counters[k]), figure: copy.badgeFigure(state.counters[k]), icon: <CounterIcon kind={k} size={12} />, tab: "counters", focus: k === "blessing" || k === "dungeon" ? undefined : k };
  }
  const [peek, setPeek] = useState(false);
  // T3: a counter chip opens a quick stepper on the panel itself, so the player whose rad ticks down never opens the sheet.
  const [quick, setQuick] = useState<CounterKey | null>(null);
  const closeQuick = () => setQuick(null);
  if (quick && (out || disabled)) setQuick(null);
  const closePeek = () => setPeek(false);
  if (peek && (chips.length === 0 || out)) setPeek(false);
  const figures = (n: number) => String(Math.abs(n)).length + (n < 0 ? 1 : 0);
  const lifeWidth = Math.max(2, figures(state.life), figures(state.life + pending));
  const badges = chips.length > 0 ? (
    <BadgeRow
      chips={chips}
      foot={foot}
      onSheet={(tab, focus) => (focus && onCounter ? setQuick((q) => (q === focus ? null : focus)) : onSheet(tab, focus))}
      quick={quick}
      onQuickClose={closeQuick}
      peek={peek}
      onPeek={() => setPeek((v) => !v)}
    />
  ) : null;
  // End turn and the sheet button (F04, F12): in the name row on a phone and the tablet's ends, in the foot on the tablet's grids.
  // A short row has no room for the label, so End turn keeps only its arrow, named by its aria-label (addendum R2, decision 4).
  const endLabel = END_TURN_LABEL[sideways ? "sideways" : "upright"];
  const endTurn = active && !out ? (
    <button
      type="button"
      onClick={onEndTurn}
      disabled={disabled}
      data-testid="end-turn"
      aria-label={copy.endTurn}
      className={
        "flex shrink-0 items-center justify-center rounded-full bg-[color:var(--accent)] font-semibold text-[color:var(--bg)] motion-safe:animate-[end-turn-pop_.3s_cubic-bezier(.3,1.5,.5,1)] motion-safe:transition-transform motion-safe:active:scale-[.94] "
        + (foot ? "h-[max(56px,calc(var(--chip)*1.3))] gap-2 px-6 text-[length:max(17px,calc(var(--chip)*.42))] " + HIT : endLabel.pill + " text-[15px] " + HIT)
      }
    >
      {foot ? copy.endTurn : <span className={endLabel.text}>{copy.endTurn}</span>}
      <EndTurnIcon size={foot ? 20 : 18} />
    </button>
  ) : null;
  const sheetButton = (
    <button
      type="button"
      onClick={() => onSheet()}
      data-testid="panel-sheet"
      {...personAttrs(
        { "aria-label": sheetLabel },
        "ml-auto grid shrink-0 place-items-center rounded-full bg-[color:color-mix(in_srgb,var(--bg)_85%,transparent)] text-[color:var(--fg)] shadow-[inset_0_0_0_1px_var(--border-strong)] motion-safe:transition-transform motion-safe:duration-[80ms] motion-safe:active:scale-[.92] "
          + HIT + (foot ? "size-[max(56px,calc(var(--chip)*1.3))]" : "size-12"),
      )}
    >
      <SheetChevronIcon size={foot ? 24 : 22} />
    </button>
  );
  const name = (
    <b className={"min-w-[3ch] shrink-0 truncate font-semibold text-[color:var(--fg)] " + (foot ? "max-w-[150px] text-[18px]" : "max-w-[150px] text-[16px]")} data-testid="panel-name">
      {seat.you ? <>{seat.name as string}</> : <PersonName n={seat.name} />}
    </b>
  );
  // A guest has no deck by definition, so their panel says nothing about one (entry addendum).
  const deck = seat.guest ? null : seat.deck === null ? (
    <i className="min-w-0 shrink-[999] truncate font-mono text-[11px] not-italic text-[color:var(--fg-muted)]" data-testid="panel-no-deck">{tablet ? copy.noDeckTablet : copy.noDeck}</i>
  ) : (
    <i className={"min-w-0 shrink-[999] truncate font-mono not-italic text-[color:var(--fg-body)] " + (foot ? "text-[12.5px]" : "text-[12px]")} data-testid="panel-deck">
      {typeof seat.deck === "string" ? seat.deck : <PersonName n={seat.deck} />}
    </i>
  );
  // One anatomy on every board (fit addendum R2): the name and deck on the outer edge, the controls row (End turn, badges,
  // the sheet button) toward the strip. The tablet's grid boards scale the foot with the chip size (T1, T6); the rest draw it 48px.
  const whoRow = "relative z-10 flex shrink-0 items-baseline whitespace-nowrap " + (foot ? "h-6 gap-[10px]" : "h-5 gap-2");
  const pane = "relative flex h-full w-full flex-col-reverse " + (foot ? "px-[18px] py-4" : "pb-[8px] pl-[14px] pr-2 pt-[6px]");
  const controlsRow = "relative z-10 flex shrink-0 items-center " + (foot ? "h-[max(56px,calc(var(--chip)*1.3))] gap-2" : "h-12 gap-[6px]");
  const face = "absolute inset-0 overflow-hidden shadow-[inset_0_0_0_1px_var(--border)] [backface-visibility:hidden] [-webkit-backface-visibility:hidden] " + (foot ? "rounded-[18px] " : "rounded-[16px] ");
  // The commander art (F04), split in two halves with a 2px seam for a partner pair (F14).
  const art = (front: boolean) =>
    seat.art ? (
      <>
        <span
          aria-hidden
          className={"pointer-events-none absolute inset-0 flex " + (!front ? "opacity-[.22] [filter:grayscale(1)]" : foot ? "opacity-60" : active ? "opacity-[.72]" : "opacity-[.55]")}
          data-testid={front ? "panel-art" : "panel-out-art"}
        >
          <FadingImg src={seat.art} alt="" className={"h-full object-cover object-top " + (seat.partnerArt ? "w-1/2" : "w-full")} />
          {seat.partnerArt ? <FadingImg src={seat.partnerArt} alt="" className="h-full w-1/2 object-cover object-top" /> : null}
          {seat.partnerArt ? <span className="absolute inset-y-0 left-1/2 -ml-px w-[2px] bg-[color:var(--bg)] opacity-80" data-testid="panel-seam" /> : null}
        </span>
        <span
          aria-hidden
          className={"pointer-events-none absolute inset-0 " + (front ? "bg-[color:color-mix(in_srgb,var(--bg)_50%,transparent)]" : "bg-[color:color-mix(in_srgb,var(--bg)_78%,transparent)]")}
          data-testid={front ? "panel-wash" : "panel-out-wash"}
        />
      </>
    ) : null;
  // The out face stays mounted once a seat has gone out, so an Undo turns the panel back (the flip reversed).
  const [shownOut, setShownOut] = useState(state.out);
  if (state.out && state.out !== shownOut) setShownOut(state.out);
  const reason = shownOut?.reason;
  const cause = !shownOut || !reason
    ? null
    : reason.kind === "life"
      ? copy.outLife(round === null ? null : shownOut.round)
      : reason.kind === "poison"
        ? copy.outPoison(round === null ? null : shownOut.round)
        : copy.outCommander(
            (seats.get(reason.from) && commanderOf(seats.get(reason.from)!, reason.cmdr)) ?? trackerCopy.sheet.commanderFallback,
            round === null ? null : shownOut.round,
          );
  const ground = seat.art ? "bg-[color:var(--surface)] " : "bg-[radial-gradient(260px_180px_at_50%_45%,var(--elevated),var(--surface))] ";

  return (
    <div
      style={{
        position: "absolute",
        left: `${(cell.x / canvas.w) * 100}%`,
        top: `${(cell.y / canvas.h) * 100}%`,
        width: `${(cell.w / canvas.w) * 100}%`,
        height: `${(cell.h / canvas.h) * 100}%`,
        containerType: "size",
        zIndex: peek || quick ? 40 : undefined,
        ...({ "--chip": chipVar(tablet) } as CSSProperties),
      }}
    >
      {/* The seat's turn sits on this box, which is laid out unturned (a sideways seat's box is the cell's height wide).
          Turned only inside, the box itself spilled across the next seat, and a later seat's box swallowed the press on
          an earlier seat's End turn. */}
      <div
        className="absolute left-1/2 top-1/2"
        style={{ width: sideways ? "100cqh" : "100%", height: sideways ? "100cqw" : "100%", transform: `translate(-50%, -50%) rotate(${cell.rot}deg)` }}
      >
        <div
          role="group"
          data-testid="tracker-panel"
          data-seat={seat.seat}
          data-active={active ? "" : undefined}
          data-out={out ? "" : undefined}
          data-pane={foot ? "foot" : "who"}
          {...personAttrs({ "aria-label": label }, "relative h-full w-full [perspective:1200px]")}
        >
          {peek && chips.length > 0 ? (
            <BadgePeek
              chips={chips}
              foot={foot}
              onClose={closePeek}
              onPick={(c) => {
                // R2: a row does what its chip does. A counter swaps the quick look for its quick stepper; damage and tax open the sheet there.
                setPeek(false);
                if (c.focus && onCounter) setQuick(c.focus);
                else if (c.tab) onSheet(c.tab, c.focus);
              }}
            />
          ) : null}
          {quick && onCounter && !out && !disabled ? (
            <QuickStep
              kind={quick}
              count={state.counters[quick]}
              foot={foot}
              onStep={(d) => onCounter(quick, d)}
              onClose={closeQuick}
            />
          ) : null}
          {/* The flip (F10): the panel turns over to its out face in 0.45s, and back on Undo; under reduced motion it simply changes. */}
          <div
            className="relative h-full w-full [transform-style:preserve-3d] motion-safe:transition-transform motion-safe:duration-[450ms] motion-safe:ease-[cubic-bezier(.4,.1,.2,1)]"
            style={{ transform: out ? "rotateY(180deg)" : "rotateY(0deg)" }}
            data-testid="panel-flip"
          >
            <div className={face + ground} inert={out} data-testid="panel-front">
              {art(true)}
              {active && !out ? <TurnRing key={round + ":" + seat.seat} radius={foot ? 18 : 16} /> : null}

              <div className={pane}>
                <div className={whoRow} data-testid="panel-who">
                  {name}
                  {deck}
                </div>

                <div className="relative min-h-0 flex-1">
                  <div className="pointer-events-none absolute inset-0 flex items-center justify-center" aria-live="polite" aria-atomic="true" data-testid="panel-life">
                    <span className="sr-only">{copy.lifeLabel}</span>
                    <span
                      className="relative font-display font-bold tabular-nums text-[color:var(--fg)] [line-height:1]"
                      style={{ fontSize: lifeFont, textShadow: `0 2px ${foot ? 14 : 12}px rgba(0,0,0,.6)` }}
                      data-testid="life-number"
                    >
                      {/* Keyed on the step, not on the life: every tap and hold step ticks and nudges, and the commit replays nothing.
                          R3: the number sits centred in a box at least two figures wide (wider only past 99), so the figures hung off its
                          edges stay in one spot whatever the life reads, from 0 to 99 and through a change that crosses 10. */}
                      <span
                        key={step.n}
                        style={{ minWidth: `${lifeWidth}ch` }}
                        className={"inline-block text-center " + (step.n === 0 ? "" : step.dir === 1 ? "motion-safe:animate-[life-tick_.12s_ease-out,life-nudge-up_.18s_ease-out]" : "motion-safe:animate-[life-tick_.12s_ease-out,life-nudge-down_.18s_ease-out]")}
                      >
                        {state.life + pending}
                      </span>
                      {/* R4: gains hang off the number's right edge, by +, and losses off its left, by −, so a mix of taps shows a
                          count on each side (+3 and −2) while the life reads their sum. Each takes the life number's own ink and shadow
                          (R3: no halo, no green or red); its sign says which way. Both sit outside the keyed number, so a later step
                          changes their text in place instead of restarting their fade-in. */}
                      {([1, -1] as const).map((sign) => {
                        const n = sign === 1 ? split.gain : split.loss;
                        const was = ghost && pending === 0 && split.gain === 0 && split.loss === 0 ? (sign === 1 ? ghost.gain : ghost.loss) : 0;
                        const at = sign === 1 ? "left-full ml-[.22em] " : "right-full mr-[.22em] ";
                        return n !== 0 ? (
                          <span
                            key={sign}
                            style={{ fontSize: pendFont }}
                            className={"absolute top-[.12em] font-mono font-semibold tabular-nums text-[color:var(--fg)] motion-safe:animate-[life-pending-in_.15s_ease-out] " + at}
                            data-testid={sign === 1 ? "life-pending" : "life-pending-loss"}
                          >
                            {copy.pending(n)}
                          </span>
                        ) : was !== 0 && ghost ? (
                          // The committed change fades out over 250 ms (R5, was 400); screen readers already heard it, and reduced motion just clears it.
                          <span
                            key={ghost.n + ":" + sign}
                            aria-hidden
                            onAnimationEnd={clearGhost}
                            style={{ fontSize: pendFont }}
                            className={"absolute top-[.12em] hidden font-mono font-semibold tabular-nums text-[color:var(--fg)] motion-safe:block motion-safe:animate-[life-pending-out_.25s_ease-out_forwards] " + at}
                            data-testid={sign === 1 ? "life-pending-fade" : "life-pending-loss-fade"}
                          >
                            {copy.pending(was)}
                          </span>
                        ) : null;
                      })}
                    </span>
                  </div>
                  {([-1, 1] as const).map((sign) => {
                    // The press is a 10% accent wash over the half, only while a finger is down (in over 80 ms, out over 200 ms); the
                    // glyph stays muted and nothing is held through the commit window (life-press addendum, Nudge).
                    const pressed = pressedHalf === sign;
                    return (
                      <button
                        key={sign}
                        type="button"
                        data-testid={sign === 1 ? "half-plus" : "half-minus"}
                        data-pressed={pressed ? "" : undefined}
                        disabled={disabled}
                        onPointerDown={() => down(sign)}
                        onPointerUp={() => up(sign)}
                        onPointerLeave={cancel}
                        onPointerCancel={cancel}
                        onContextMenu={(e) => e.preventDefault()}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            if (!e.repeat) {
                              down(sign);
                              up(sign);
                            }
                          }
                        }}
                        {...personAttrs(
                          { "aria-label": seat.you ? (sign === 1 ? copy.gainYou : copy.loseYou) : sign === 1 ? copy.gain(seat.name) : copy.lose(seat.name) },
                          "absolute inset-y-0 flex w-1/2 touch-manipulation select-none items-center font-sans outline-none [-webkit-touch-callout:none] focus-visible:bg-[color:color-mix(in_srgb,var(--accent)_12%,transparent)] "
            + (sign === 1 ? "right-0 justify-end " : "left-0 justify-start ")
            + (foot ? "px-2 text-[36px] " : "px-1 text-[30px] ")
            + "text-[color:var(--fg-muted)]",
                        )}
                      >
                        <span
                          aria-hidden
                          data-testid="half-fill"
                          className={"pointer-events-none absolute inset-0 bg-[color:color-mix(in_srgb,var(--accent)_10%,transparent)] "
                            + (pressed ? "opacity-100 motion-safe:transition-opacity motion-safe:duration-[80ms]" : "opacity-0 motion-safe:transition-opacity motion-safe:duration-200")}
                        />
                        {step.n > 0 && step.dir === sign ? (
                          // T5: each step's flash, keyed so the next tap restarts it. Colour only, so it plays under reduced motion too.
                          <span key={step.n} aria-hidden data-testid="half-flash" className="pointer-events-none absolute inset-0 rounded-[12px] bg-[color:color-mix(in_srgb,var(--accent)_24%,transparent)] opacity-0 animate-[tap-flash_.36s_ease-out]" />
                        ) : null}
                        <span key={step.dir === sign ? step.n : 0} aria-hidden className={"relative inline-block " + (step.n > 0 && step.dir === sign ? "motion-safe:animate-[tap-glyph_.3s_ease-out]" : "")}>{sign === 1 ? "+" : "−"}</span>
                      </button>
                    );
                  })}
                </div>

                <div className={controlsRow} data-testid="panel-foot">
                  {endTurn}
                  {badges}
                  {sheetButton}
                </div>
              </div>
              {pick ? (
                <button
                  type="button"
                  onClick={pick.onPick}
                  data-testid="seat-pick"
                  {...personAttrs(
                    { "aria-label": pick.label },
                    "absolute inset-[50px_8px_8px_14px] z-30 flex items-center justify-center gap-2 rounded-[12px] px-3 text-center text-[16px] font-semibold "
                      + (pick.now
                        ? "bg-[color:var(--accent-dim)] text-[color:var(--fg)] shadow-[inset_0_0_0_2px_var(--accent)]"
                        : "bg-[color:color-mix(in_srgb,var(--bg)_86%,transparent)] text-[color:var(--accent-text)] shadow-[inset_0_0_0_1.5px_var(--accent)]"),
                  )}
                >
                  {pick.kind === "monarch" ? <MonarchIcon size={20} /> : <InitiativeIcon size={20} />}
                  <span aria-hidden><PersonText text={pick.label} /></span>
                </button>
              ) : null}
            </div>

            {shownOut ? (
              <div className={face + ground + "[transform:rotateY(180deg)]"} inert={!out} data-testid="panel-back">
                {art(false)}
                <div className={pane}>
                  <div className={whoRow}>
                    {name}
                  </div>
                  <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-1 px-3 text-center" data-testid="panel-out">
                    <strong className="font-display text-[26px] font-bold leading-[1.1] text-[color:var(--fg)]">{copy.out}</strong>
                    <span className="text-[12.5px] leading-tight text-[color:var(--fg-body)]" data-testid="panel-out-cause">{cause}</span>
                    <button
                      type="button"
                      onClick={onUndo}
                      className="mt-1 h-11 shrink-0 rounded-[10px] bg-[color:color-mix(in_srgb,var(--bg)_80%,transparent)] px-5 text-[14px] text-[color:var(--fg)] shadow-[inset_0_0_0_1px_var(--border-strong)]"
                      data-testid="panel-undo"
                    >
                      {copy.undo}
                    </button>
                  </div>
                  <div className={controlsRow}>{sheetButton}</div>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}

/** A commander's name up to its comma, for the peek: "Ghalta, Primal Hunger" reads "Ghalta". */
const shortName = (full: string) => full.split(",")[0];

type Chip = {
  key: string;
  /** The peek's words: the commander's short name, the counter's name, "Tax", "Monarch". */
  short: string;
  /** What ends the game at, for damage (21) and poison (10): the peek shows the figure over it. */
  of?: number;
  /** The full words ("Ghalta, Primal Hunger 8", "Poison 3"): the chip's aria-label, and the sheet's row. */
  text: string;
  /** The figure the chip shows; none for the monarch and initiative marks, which show their icon alone. */
  figure?: string;
  icon: ReactNode;
  lead?: "icon" | "img" | "none";
  accent?: boolean;
  /** A counter at 0 that this seat has held (R2): drawn faint, last in the row. */
  dim?: boolean;
  tab?: "damage" | "tax" | "counters";
  focus?: CounterKey;
};

/**
 * The badge row (fit addendum): compact chips, kept whole. It measures every chip once in an unseen copy, then shows the
 * longest run that fits beside a "+N" chip; with room for all, there is no "+N". Its flex basis is the full run, so the
 * deck name gives way before any chip does, and the name never does.
 */
function BadgeRow({ chips, foot, onSheet, quick, onQuickClose, peek, onPeek }: {
  chips: Chip[];
  foot: boolean;
  quick: CounterKey | null;
  onQuickClose: () => void;
  onSheet: (tab?: "damage" | "tax" | "counters", focus?: CounterKey) => void;
  peek: boolean;
  onPeek: () => void;
}) {
  const row = useRef<HTMLDivElement>(null);
  const ruler = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState(chips.length);
  const [full, setFull] = useState<number | undefined>(undefined);
  const sig = chips.map((c) => c.key + (c.figure ?? "")).join("|");
  useLayoutEffect(() => {
    const el = row.current;
    const r = ruler.current;
    if (!el || !r) return;
    const measure = () => {
      // Read per measure: a tablet seat's gap follows --chip, which follows the panel's box.
      const gap = parseFloat(getComputedStyle(el).columnGap) || (foot ? 6 : 5);
      const kids = [...r.children] as HTMLElement[];
      const widths = kids.slice(0, chips.length).map((k) => k.offsetWidth);
      const more = kids[chips.length]?.offsetWidth ?? 0;
      const total = widths.reduce((a, w) => a + w, 0) + gap * Math.max(0, widths.length - 1);
      setFull(total);
      // +1: clientWidth rounds down, and a scaled chip's gap is fractional (T6), so a run that fits exactly read as too long.
      const room = el.clientWidth + 1;
      if (total <= room) return setFit(chips.length);
      let used = more;
      let n = 0;
      for (const w of widths) {
        if (used + gap + w > room) break;
        used += gap + w;
        n += 1;
      }
      setFit(n);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    ro.observe(r); // the chips change width when the fonts land
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- re-measure when the chips change, by their keys and figures
  }, [sig, foot]);
  const shown = chips.slice(0, fit);
  const left = chips.slice(fit);
  // R3: a quick stepper opened from a folded chip's row has no chip on show to close it, so +N turns into its ✕, as it does for the quick look.
  const quickFolded = quick !== null && left.some((c) => c.focus === quick);
  const shut = peek || quickFolded;
  const chip = (c: Chip) => (
    <Badge key={c.key} text={c.text} figure={c.figure} accent={c.accent} dim={c.dim} lead={c.lead} open={c.focus !== undefined && c.focus === quick} quickToggle={c.focus !== undefined} onPress={c.tab ? () => onSheet(c.tab, c.focus) : undefined}>
      {c.icon}
    </Badge>
  );
  return (
    <div
      ref={row}
      className={"relative -my-[10px] flex min-w-0 items-center py-[10px] " + (foot ? "gap-[calc(var(--chip)*.22)]" : "gap-[5px]")}
      style={{ flex: `0 1 ${full ?? 0}px` }}
      data-testid="panel-badges"
      data-fit={fit}
      data-total={chips.length}
    >
      {shown.map(chip)}
      {left.length > 0 ? (
        <button
          type="button"
          onClick={quickFolded ? onQuickClose : onPeek}
          aria-expanded={shut}
          aria-label={shut ? copy.peekClose : copy.badgeMoreAria(left.length)}
          className={"relative inline-flex shrink-0 items-center justify-center rounded-full bg-[color:var(--elevated)] font-mono font-semibold tabular-nums text-[color:var(--fg)] shadow-[inset_0_0_0_1px_var(--border-strong)] after:absolute after:inset-[-10px_-3px] after:content-[''] "
            + "h-[var(--chip)] px-[calc(var(--chip)*.34)] text-[length:calc(var(--chip)*.47)] [&_svg]:size-[calc(var(--chip)*.46)]"}
          data-peek-toggle=""
          data-quick-toggle={quickFolded ? "" : undefined}
          data-testid="panel-badge-more"
        >
          {shut ? <CloseIcon size={foot ? 13 : 12} /> : copy.badgeMore(left.length)}
        </button>
      ) : null}
      {/* The ruler: every chip and a "+N" at their own widths, unseen and out of the flow, for the fit above. */}
      <div ref={ruler} aria-hidden inert className="pointer-events-none invisible absolute left-0 top-0 flex w-max" data-testid="panel-badges-ruler">
        {chips.map(chip)}
        <span className="inline-flex h-[var(--chip)] shrink-0 items-center rounded-full px-[calc(var(--chip)*.34)] font-mono text-[length:calc(var(--chip)*.47)] font-semibold tabular-nums">
          {copy.badgeMore(chips.length)}
        </span>
      </div>
    </div>
  );
}

function CloseIcon({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 12 12" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
      <path d="M2.5 2.5l7 7M9.5 2.5l-7 7" />
    </svg>
  );
}

/**
 * Playtest R3: a tap off an open card (the quick look, the quick stepper) only closes it. The press is stopped before the table
 * sees it, and so is the click it makes, so a tap on a life half, a chip or the strip never also counts. The card's own toggle
 * (its chip, or +N) is left to toggle it; Escape closes it too.
 */
function useTapOff(box: React.RefObject<HTMLDivElement | null>, toggle: string, onClose: () => void) {
  // The listeners read the latest onClose, so a new function each render never re-registers them.
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  });
  useEffect(() => {
    let swallow: ((e: Event) => void) | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const off = (e: PointerEvent) => {
      const t = e.target as Element | null;
      // Its own toggle in this seat toggles it; any other seat's is a tap off this one, so only one card is ever open.
      const seat = box.current?.closest('[data-testid="tracker-panel"]');
      const own = t?.closest(toggle);
      if (box.current?.contains(t) || (own && seat?.contains(own))) return;
      e.stopPropagation();
      e.preventDefault();
      swallow = (c: Event) => {
        c.stopPropagation();
        c.preventDefault();
      };
      document.addEventListener("click", swallow, { capture: true, once: true });
      // A press that never makes a click (a drag off) must not eat the next real tap.
      const s = swallow;
      timer = setTimeout(() => document.removeEventListener("click", s, true), 700);
      closeRef.current();
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && closeRef.current();
    document.addEventListener("pointerdown", off, true);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", off, true);
      document.removeEventListener("keydown", esc);
      if (swallow) document.removeEventListener("click", swallow, true);
      clearTimeout(timer);
    };
  }, [box, toggle]);
}

/**
 * The peek (fit addendum R2): +N turns into a ✕ and a card opens from the seat's inner edge toward the middle of the table,
 * turned to face the seat like its panel, listing every badge with its words and, for damage and poison, how far it is from lethal. Each row does what its chip does (R2):
 * a counter swaps the card for its quick stepper, damage and tax open the sheet there; the marks only show. The ✕, a tap anywhere off it, or Escape closes it.
 */
function BadgePeek({ chips, foot, onClose, onPick }: { chips: Chip[]; foot: boolean; onClose: () => void; onPick: (c: Chip) => void }) {
  const box = useRef<HTMLDivElement>(null);
  useTapOff(box, "[data-peek-toggle]", onClose);
  return (
    <div
      ref={box}
      role="region"
      aria-label={copy.peekLabel}
      className={"absolute bottom-[calc(100%+8px)] left-0 z-50 w-full min-w-[268px] max-w-[420px] rounded-[14px] bg-[color:var(--surface)] shadow-[inset_0_0_0_1px_var(--border-strong),0_10px_30px_rgba(0,0,0,.55)] motion-safe:animate-[life-pending-in_.15s_ease-out] "
        + (foot ? "p-3" : "px-[10px] py-2")}
      data-testid="panel-peek"
    >
      <ul className={"grid content-start gap-x-4 " + (foot ? "grid-cols-[repeat(auto-fill,minmax(170px,1fr))] gap-y-1" : "grid-cols-[repeat(auto-fill,minmax(130px,1fr))] gap-y-[2px]")}>
        {chips.map((c) => {
          const body = (
            <>
              <span className={"grid shrink-0 place-items-center " + (c.accent ? "text-[color:var(--accent-text)] " : "text-[color:var(--fg-body)] ") + (foot ? "size-5" : "size-[18px]")}>{c.icon}</span>
              <span className={"min-w-0 flex-1 truncate text-left " + (c.accent ? "text-[color:var(--accent-text)]" : c.dim ? "text-[color:var(--fg-muted)]" : "text-[color:var(--fg-body)]")}>{c.short}</span>
              {c.figure === undefined ? null : (
                <span className={"shrink-0 font-semibold " + (c.dim ? "text-[color:var(--fg-muted)]" : "text-[color:var(--fg)]")}>
                  {c.figure}
                  {c.of ? <span className="font-normal text-[color:var(--fg-muted)]">{copy.peekOf(c.of)}</span> : null}
                </span>
              )}
            </>
          );
          const row = "flex w-full min-w-0 items-center gap-2 font-mono tabular-nums " + (foot ? "h-10 text-[13px]" : "h-9 text-[12px]");
          return (
            <li key={c.key} data-testid="peek-row">
              {c.tab ? (
                // R2: each row with a chip that acts is a button: a counter opens its quick stepper, damage and tax the sheet.
                <button type="button" onClick={() => onPick(c)} aria-label={c.focus ? trackerCopy.strip.stepAria(c.short) : copy.badgeAria(c.text)} className={row + " -mx-2 rounded-[8px] px-2 hover:bg-[color:var(--elevated)] active:bg-[color:var(--elevated)]"}>
                  {body}
                  <span aria-hidden className="shrink-0 text-[color:var(--fg-muted)]">›</span>
                </button>
              ) : (
                <span className={row}>{body}</span>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/**
 * A panel badge (F10 `.bd`, F12 on the tablet): a pill with its icon or the commander's art, then its words. A counter
 * chip opens its quick stepper (damage and tax open the sheet), over a hit area 10px taller each way; the monarch and initiative marks only show.
 */
function Badge({ text, figure, accent = false, dim = false, lead = "icon", open = false, quickToggle = false, onPress, children }: {
  text: string;
  dim?: boolean;
  /** Its quick stepper is open (T3): the chip takes the accent ring. */
  open?: boolean;
  /** A tap on it opens or closes the quick stepper, so a tap-off leaves it to toggle. */
  quickToggle?: boolean;
  /** The compact chip's figure; with none, the chip is its icon alone in a circle. */
  figure?: string;
  accent?: boolean;
  lead?: "icon" | "img" | "none";
  onPress?: () => void;
  children: React.ReactNode;
}) {
  const cls =
    "relative inline-flex shrink-0 items-center whitespace-nowrap rounded-full bg-[color:color-mix(in_srgb,var(--bg)_82%,transparent)] font-mono tabular-nums "
    + "[&_img]:size-[calc(var(--chip)*.76)] [&_svg]:size-[calc(var(--chip)*.48)] [&_[data-official]]:size-[calc(var(--chip)*.48)]! "
    + (figure === undefined
      ? "size-[var(--chip)] justify-center "
      : "h-[var(--chip)] gap-[calc(var(--chip)*.17)] pr-[calc(var(--chip)*.34)] text-[length:calc(var(--chip)*.47)] "
        + (lead === "none" ? "pl-[calc(var(--chip)*.34)] " : lead === "img" ? "pl-[calc(var(--chip)*.12)] " : "pl-[calc(var(--chip)*.3)] "))
    + (dim && !open ? "opacity-60 [&_svg]:opacity-80 " : "")
    + (open ? "bg-[color:var(--accent-dim)] text-[color:var(--fg)] shadow-[inset_0_0_0_1.5px_var(--accent)]" : accent ? "text-[color:var(--accent-text)] shadow-[inset_0_0_0_1px_var(--accent)]" : "text-[color:var(--fg-body)] shadow-[inset_0_0_0_1px_var(--border-strong)]");
  return onPress ? (
    <button type="button" onClick={onPress} aria-expanded={open || undefined} data-quick-toggle={quickToggle ? "" : undefined} aria-label={copy.badgeAria(text)} title={text} className={cls + " after:absolute after:inset-[-10px_-3px] after:content-['']"} data-testid="panel-badge">
      {children}
      {figure === undefined ? null : <span aria-hidden>{figure}</span>}
    </button>
  ) : (
    <span role="img" aria-label={text} title={text} className={cls} data-testid="panel-badge">
      {children}
      {figure === undefined ? null : <span aria-hidden>{figure}</span>}
    </span>
  );
}

/**
 * The quick stepper (playtest addendum T3): a counter chip opens this card just under the panel's controls row, turned with the
 * panel, so the seat that holds the counter steps it where they sit. Each tap commits at once, like the sheet's steppers. Its chip
 * again (or +N turned ✕, when the chip is folded), a tap anywhere off the card, or Escape closes it (R3: no › to the sheet, which
 * read as a close; the sheet button is right there).
 */
function QuickStep({ kind, count, foot, onStep, onClose }: {
  kind: CounterKey;
  count: number;
  foot: boolean;
  onStep: (d: 1 | -1) => void;
  onClose: () => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  useTapOff(box, "[data-quick-toggle]", onClose);
  const more = useRef<HTMLButtonElement>(null);
  // Keyboard: the stepper renders ahead of the chip in tab order, so land on its + when it opens.
  useEffect(() => more.current?.focus({ preventScroll: true }), []);
  const name = trackerCopy.counters[kind].name;
  const hint = kind === "ring" ? trackerCopy.counters.ring.hint(count) : (trackerCopy.counters[kind] as { hint: string }).hint;
  const btn = "grid shrink-0 touch-manipulation place-items-center rounded-[10px] bg-[color:var(--elevated)] leading-none text-[color:var(--fg)] shadow-[inset_0_0_0_1px_var(--border-strong)] disabled:opacity-50 motion-safe:active:scale-[.94] "
    + (foot ? "size-[52px] text-[26px]" : "size-11 text-[22px]");
  return (
    <div
      ref={box}
      role="group"
      aria-label={trackerCopy.strip.stepAria(name)}
      className={"absolute z-50 flex max-w-[calc(100%-16px)] items-center gap-2 rounded-[14px] bg-[color:var(--surface)] shadow-[inset_0_0_0_1px_var(--border-strong),0_10px_30px_rgba(0,0,0,.55)] motion-safe:animate-[life-pending-in_.15s_ease-out] "
        + (foot ? "left-[18px] top-[76px] p-2 pl-3" : "left-[10px] top-[58px] p-1.5 pl-2.5")}
      data-testid="panel-quick-step"
    >
      <span className={"grid shrink-0 place-items-center text-[color:var(--fg-body)] " + (foot ? "[&_svg]:size-6" : "")}><CounterIcon kind={kind} size={22} /></span>
      <span className={"min-w-0 " + (foot ? "max-w-[220px]" : "max-w-[120px]")}>
        <b className={"block truncate font-semibold text-[color:var(--fg)] " + (foot ? "text-[15px]" : "text-[13.5px]")}>{name}</b>
        <small className={"block truncate text-[color:var(--fg-muted)] " + (foot ? "text-[13px]" : "text-[12px]")}>{hint}</small>
      </span>
      <span className="ml-1 flex items-center gap-1.5">
        <button type="button" className={btn} aria-label={trackerCopy.sheet.fewer(name)} disabled={count <= 0} onClick={() => onStep(-1)}>−</button>
        <span className={"text-center font-display font-bold leading-none tabular-nums text-[color:var(--accent-text)] " + (foot ? "min-w-[44px] text-[30px]" : "min-w-[30px] text-[24px]")} aria-live="polite" data-testid="quick-count">{count}</span>
        <button ref={more} type="button" className={btn} aria-label={trackerCopy.sheet.more(name)} disabled={kind === "speed" && count >= 4} onClick={() => onStep(1)}>+</button>
      </span>
    </div>
  );
}
