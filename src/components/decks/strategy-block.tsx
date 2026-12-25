"use client";

// The deck's strategy on the Tuning landing (handoff `design_handoff_the99_strategy_focus`, R2g): a ring of up to five strategies,
// the legend that counts them and is the press for a free FOCUS pick of one strategy or two, and one line under it. Drawn as a box above the tool tiles. No model call: the read is `loadDeckStrategy`, the pick is `setStrategyFocus`, held by the shell.
import { focusName, strategyFocusCopy as copy, strategyName } from "@/lib/copy/strategy-focus";
import { FOCUS_MAX, focusKeys, toFocus, type Focus } from "@/lib/strategy/focus-pick";
import type { StrategyRead } from "@/lib/strategy/load";
import { MIN_NONLAND, type StrategyKey } from "@/lib/strategy/score";
import { TOUCH_HIT_INLINE } from "../ui/touch-hit";
import { DeckBox, DeckBoxBand, DeckBoxFoot } from "./deck-box";
import { StrategyIcon } from "./strategy-icon";
import { RING, arcPath, legendCount, ringArcs, type RingRow, type RingSize } from "./strategy-ring";

/**
 * The neutral arcs by rank: the muted ink thinned toward the box, so every theme derives its own ramp. The shares are fitted
 * in oklab to the boards' Low Sun rank colours, each within 6 of 255 per channel (gap report).
 */
const RANK_MIX = [61, 48, 37, 28, 21];
const rankInk = (rank: number) => `color-mix(in oklab, var(--fg-muted) ${RANK_MIX[Math.min(rank, RANK_MIX.length - 1)]}%, var(--surface-rail))`;
/** The pending growth: the boards' Low Sun colour, fitted from the hover accent lifted toward white (gap report). */
const GROWTH_INK = "color-mix(in oklab, var(--accent-hover) 66%, white)";

type Row = { key: StrategyKey; copies: number; outside: boolean };

/** The box's heading id, fixed so the Tuning intro's `Choose ↓` can scroll to it. One block per page. */
export const STRATEGY_HEADING_ID = "deck-strategy-heading";

/** The ring's rows off a read: the top five, each with its pending growth. Empty unless the read is ok. */
export function strategyRingRows(read: StrategyRead): RingRow[] {
  if (read.strategy.state !== "ok") return [];
  return read.strategy.axes.map((a) => ({ key: a.key, copies: a.copies, added: read.pending?.[a.key]?.added ?? 0 }));
}

const FOOT_PRESS = `${TOUCH_HIT_INLINE} w-fit font-mono text-[11.5px] text-[color:var(--accent-text)] underline decoration-[color:var(--accent-shadow)] underline-offset-4`;

export function StrategyBlock({
  read,
  focus,
  refused,
  onPick,
  onOpenSuggested,
}: {
  read: StrategyRead;
  /** The shell's held focus (`useStrategyFocus`): drawn at once on a press. */
  focus: Focus | null;
  refused: boolean;
  onPick: (focus: Focus | null) => void;
  /** The hub's way to Suggested changes, for the foot's press while no focus is picked. */
  onOpenSuggested?: () => void;
}) {
  const { strategy, pending } = read;
  const picks = focusKeys(focus);
  const names = picks.map(strategyName);
  const headingId = STRATEGY_HEADING_ID;
  return (
    <DeckBox data-strategy-block aria-labelledby={headingId} className="!mt-0">
      <DeckBoxBand
        as="h3"
        id={headingId}
        tabIndex={-1}
        title={copy.heading}
        count={strategy.state === "ok" ? copy.themes(strategy.axes.length) : undefined}
        aside={strategy.state === "ok" ? (
          <span className="hidden font-mono text-[11.5px] font-normal text-[color:var(--fg-faint)] md:inline">{focus ? copy.focusClause(focusName(focus)) : copy.noFocusClause}</span>
        ) : undefined}
      />
      {strategy.state === "ok" ? (
        <>
          <p className="sr-only">{copy.sub}</p>
          <Reading read={read} picks={picks} refused={refused} onPick={onPick} pending={pending} />
          <DeckBoxFoot>
            <p className="m-0 text-[12.5px] leading-[1.5] text-[color:var(--fg-muted)]">{focus ? copy.footFocus(names) : copy.footNone}</p>
            {focus ? (
              <button type="button" onClick={() => onPick(null)} className={FOOT_PRESS}>{copy.clearFocus}</button>
            ) : onOpenSuggested ? (
              <button type="button" onClick={onOpenSuggested} className={FOOT_PRESS}>{copy.openSuggested}</button>
            ) : null}
          </DeckBoxFoot>
        </>
      ) : (
        <p data-strategy-empty={strategy.state} className="m-0 px-[14px] py-[14px] text-[13px] leading-[1.6] text-[color:var(--fg-body)] md:px-[16px]">
          <b className="font-semibold text-[color:var(--fg)]">{strategy.state === "none" ? copy.none.lead : copy.tooSmall.lead}</b>{" "}
          {strategy.state === "none" ? copy.none.body : copy.tooSmall.body(strategy.nonland, MIN_NONLAND)}
        </p>
      )}
    </DeckBox>
  );
}

function Reading({
  read,
  picks,
  refused,
  onPick,
  pending,
}: {
  read: StrategyRead;
  picks: readonly StrategyKey[];
  refused: boolean;
  onPick: (focus: Focus | null) => void;
  pending: StrategyRead["pending"];
}) {
  if (read.strategy.state !== "ok") return null;
  const top: Row[] = read.strategy.axes.map((a) => ({ key: a.key, copies: a.copies, outside: false }));
  // A pick the top five no longer hold stays the player's, drawn as a row after them, marked. Only a stored pick can be
  // outside: a press picks a row that is drawn.
  const outside = read.picks.filter((p) => !p.inTop && picks.includes(p.key));
  const rows: Row[] = [...top, ...outside.map((p) => ({ key: p.key, copies: p.axis.copies, outside: true }))];
  const ring = strategyRingRows(read);

  return (
    <>
      <div className="grid grid-cols-1 justify-items-center gap-[14px] px-[14px] py-[14px] md:grid-cols-[auto_minmax(0,380px)] md:items-center md:justify-center md:gap-[40px] md:px-[16px] md:py-[18px]">
        <figure className="m-0" aria-label={copy.ringLabel(top.map((r) => strategyName(r.key)))}>
          <div className="md:hidden"><StrategyRing size={RING.phone} rows={ring} picks={picks} /></div>
          <div className="hidden md:block"><StrategyRing size={RING.desktop} rows={ring} picks={picks} /></div>
        </figure>
        <Legend rows={rows} picks={picks} pending={pending} onPick={onPick} />
      </div>
      {refused ? <p role="status" className="m-0 px-[14px] pb-[12px] text-[12px] text-[color:var(--fg-muted)] md:px-[16px] md:text-center">{copy.refused}</p> : null}
    </>
  );
}

export function StrategyRing({ size, rows, picks }: { size: RingSize; rows: readonly RingRow[]; picks: readonly StrategyKey[] }) {
  const arcs = ringArcs(rows, picks);
  const inset = (size.box - size.centre) / 2;
  return (
    <div className="relative" style={{ width: size.box, height: size.box }}>
      {/* The pulled-out focus arc reaches 2px past the box (radius + half its stroke), which the boards clip flat; let
          it draw. */}
      <svg width={size.box} height={size.box} viewBox={`0 0 ${size.box} ${size.box}`} aria-hidden fill="none" overflow="visible">
        {arcs.map((a) => {
          const pulled = a.kind !== "rank";
          return (
            <path
              key={`${a.key}-${a.kind}`}
              data-arc={a.kind}
              d={arcPath(size.box, pulled ? size.focusRadius : size.radius, a.from, a.to)}
              stroke={a.kind === "rank" ? rankInk(a.rank) : a.kind === "focus" ? "var(--accent)" : GROWTH_INK}
              strokeWidth={pulled ? size.focusStroke : size.stroke}
              strokeLinecap="butt"
            />
          );
        })}
      </svg>
      <div className="absolute flex items-center justify-center" style={{ inset }}>
        {picks.length > 0 ? <Medallion size={size} picks={picks} /> : (
          <span data-centre="empty" className="block rounded-full border-[1.5px] border-dashed border-[color:var(--border-strong)]" style={{ width: size.centre * 0.52, height: size.centre * 0.52 }} />
        )}
      </div>
    </div>
  );
}

function Medallion({ size, picks }: { size: RingSize; picks: readonly StrategyKey[] }) {
  const icon = Math.round(size.centre * (picks.length > 1 ? 0.29 : 0.56));
  return (
    <span
      data-centre="medallion"
      className="relative flex items-center justify-center rounded-full text-[color:var(--accent-text)]"
      style={{
        width: size.medallion,
        height: size.medallion,
        background: "radial-gradient(circle, color-mix(in oklab, var(--accent) 22%, transparent) 0%, color-mix(in oklab, var(--accent) 6%, transparent) 62%, transparent 72%)",
        border: "1.5px solid color-mix(in oklab, var(--accent) 55%, transparent)",
        boxShadow: "inset 0 0 0 5px var(--surface), inset 0 0 0 6px color-mix(in oklab, var(--accent) 30%, transparent)",
      }}
    >
      {[0, 1, 2, 3].map((k) => (
        <span
          key={k}
          aria-hidden
          className="absolute left-1/2 top-1/2 block h-[7px] w-[7px] bg-[color:var(--accent)]"
          style={{ transform: `translate(-50%, -50%) rotate(${k * 90}deg) translateY(${-size.medallion / 2}px) rotate(45deg)` }}
        />
      ))}
      <span className="flex items-center gap-[5px]">
        {picks.map((key) => (
          <StrategyIcon key={key} strategy={key} size={icon} className="[filter:drop-shadow(0_0_6px_color-mix(in_oklab,var(--accent)_45%,transparent))]" />
        ))}
      </span>
    </span>
  );
}

function Legend({
  rows,
  picks,
  pending,
  onPick,
}: {
  rows: readonly Row[];
  picks: readonly StrategyKey[];
  pending: StrategyRead["pending"];
  onPick: (focus: Focus | null) => void;
}) {
  // With both picked, the other rows are unavailable, so a press never replaces a pick silently.
  const full = picks.length >= FOCUS_MAX;
  return (
    <div className="flex w-full max-w-[440px] flex-col gap-[6px]">
      <span id="strategy-kicker" className="px-[6px] font-mono text-[9.5px] uppercase tracking-[0.14em] text-[color:var(--fg-faint)]">
        {full ? copy.kickerFull : copy.kicker}
      </span>
      <div role="group" aria-labelledby="strategy-kicker" className="flex flex-col">
        {rows.map((r, i) => {
          const picked = picks.includes(r.key);
          const after = i > 0 && picks.includes(rows[i - 1].key);
          const off = full && !picked;
          // An unavailable row takes its coloured ink to the row's own before it dims (pending-pattern K5).
          const moved = off ? "not-italic" : "not-italic text-[color:var(--accent-text)]";
          const n = legendCount(r.copies, pending?.[r.key]);
          return (
            <button
              key={r.key}
              type="button"
              role="checkbox"
              aria-checked={picked}
              disabled={off}
              data-strategy={r.key}
              onClick={() => onPick(toFocus(picked ? picks.filter((key) => key !== r.key) : [...picks, r.key]))}
              className={`flex min-h-[44px] items-center gap-[10px] px-[6px] text-left text-[13px] disabled:cursor-default disabled:opacity-50 md:min-h-[40px] ${
                i === 0 ? "" : !picked && !after ? "border-t border-[color:var(--border)]" : "border-t border-transparent"
              } ${picked ? "rounded-[7px] bg-[color:color-mix(in_oklab,var(--accent)_9%,transparent)] font-semibold text-[color:var(--accent-text)]" : "text-[color:var(--fg)]"}`}
            >
              <StrategyIcon strategy={r.key} size={16} className={picked ? "shrink-0 text-[color:var(--accent-text)]" : "shrink-0 text-[color:var(--fg-muted)]"} />
              <span className="min-w-0 truncate">
                {strategyName(r.key)}
                {r.outside ? <span className="ml-[6px] font-mono text-[10px] text-[color:var(--fg-faint)]">{copy.outsideTop}</span> : null}
              </span>
              <span className="ml-auto shrink-0 font-mono text-[11px] font-normal text-[color:var(--fg-muted)]">
                {n.base}
                {n.added ? <em className={moved}> +{n.added}</em> : null}
                {n.removed ? <em className={moved}> −{n.removed}</em> : null} {copy.cards(n.base)}
              </span>
              <span
                aria-hidden
                className={`ml-[12px] flex h-[16px] w-[16px] shrink-0 items-center justify-center rounded-[4px] border-[1.5px] ${
                  picked ? "border-[color:var(--accent)] bg-[color:var(--accent)] text-[color:var(--bg)]" : "border-[color:var(--border-strong)]"
                }`}
              >
                {picked ? <span className="text-[11px] font-bold leading-none">✓</span> : null}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
