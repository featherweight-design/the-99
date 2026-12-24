"use client";

// Mana Balance's two folded sections (Tuning hub handoff R3b, design table `ManaSection`,
// `PatternRows`, `LandFacts`): the hardest costs per color, and the lands. The header is the
// Consider panel's shelf header; a section's body is mounted only while it is open.

import type { Sibling } from "../cards/card-detail-context";
import { useId, useState, type ReactNode } from "react";

import { manaBalanceCopy as copy } from "../../lib/copy/mana-balance";
import type { BalanceColor, ColorEvidence, LandEvidence, PatternEvidence } from "../../lib/tuning/mana-balance";
import { colorName, colorWord } from "../../lib/tuning/mana-view";
import { HoverPreviewProvider } from "./hover-preview";
import { PIP_STYLE } from "./mana-color-parts";
import { Chevron } from "../ui/chevron";
import { BAND_GROUND, BAND_HEIGHT, BAND_RULE, BandTitle, DeckBox } from "./deck-box";
import { SegmentedSwitch } from "../ui/segmented-switch";

/** Names a pattern row shows before `+N more`. */
const NAMES_SHOWN = 3;

export function ManaSection({ id, label, count, clause, open, onToggle, children }: {
  id: string;
  label: string;
  /** The mono count in the band (cost patterns in Hardest costs, lands in Lands). */
  count: number;
  clause: string;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  const bodyId = useId();
  // The body's arrival plays when the reader opens it, not when a stored-open section mounts: that
  // mount is the tool panel's own arrival, which already plays around it.
  const [pressed, setPressed] = useState(false);
  return (
    <DeckBox data-mana-section={id} aria-label={label} className="!mt-[14px] md:!mt-[18px]">
      <h3 className="m-0">
        <button
          type="button"
          aria-expanded={open}
          // The body is unmounted while folded, so the reference would dangle.
          aria-controls={open ? bodyId : undefined}
          onClick={() => { setPressed(true); onToggle(); }}
          className={`flex ${BAND_HEIGHT} w-full cursor-pointer items-center justify-between gap-[12px] border-none py-[8px] pl-[14px] pr-[10px] text-left md:pl-[16px] md:pr-[14px] ${BAND_GROUND} ${open ? BAND_RULE : ""}`}
        >
          <span className="min-w-0">
            <BandTitle title={label} count={count} />
            <span className="block font-mono text-[10.5px] font-normal text-[color:var(--fg-faint)] md:ml-[12px] md:inline md:text-[11.5px]">{clause}</span>
          </span>
          <Chevron kind="disclosure" open={open} className="flex-none text-[color:var(--fg-muted)]" />
        </button>
      </h3>
      {open ? <div id={bodyId} className={`${pressed ? "anim-gentle-in " : ""}px-[14px] py-[12px] md:px-[16px]`}>{children}</div> : null}
    </DeckBox>
  );
}

/** The single-select color chips: a radiogroup (segmented switch 3b), so the arrow keys move the selection. It
 *  scrolls sideways where five colors overrun a card (any width), at the default size's 44px floor. */
function ColorChips({ colors, picked, onPick }: { colors: BalanceColor[]; picked: BalanceColor; onPick: (c: BalanceColor) => void }) {
  return (
    <div>
      <SegmentedSwitch<BalanceColor>
        kind="radio"
        scroll
        ariaLabel={copy.patterns.chips}
        segments={colors.map((c) => ({
          value: c,
          label: (
            <span className="inline-flex items-center gap-[7px]">
              <span aria-hidden className="size-[12px] flex-none rounded-full" style={{ background: PIP_STYLE[c].bg }} />
              {colorName(c)}
            </span>
          ),
          data: { "data-mana-chip": c },
        }))}
        value={picked}
        onChange={onPick}
      />
    </div>
  );
}

/** What a card name in Hardest costs is drawn through: the signed-in panel passes the card-detail trigger, so a press opens the
 *  card; the landing demo passes none (or its own), and `mana-sections` stays free of the card-detail provider. */
export type CardNameRender = (card: { oracleId: string; name: string; siblings: readonly Sibling[]; imageUri: string | null; className: string }) => ReactNode;

function CardNames({ pattern, ids, art, renderCard }: { pattern: PatternEvidence; ids: Readonly<Record<string, string>>; art: Readonly<Record<string, string>>; renderCard?: CardNameRender }) {
  const [all, setAll] = useState(false);
  const siblings: Sibling[] = pattern.cards.flatMap((c) => (ids[c.name] ? [{ oracleId: ids[c.name], name: c.name, imageUri: art[ids[c.name]] ?? null }] : []));
  const shown = all ? pattern.cards : pattern.cards.slice(0, NAMES_SHOWN);
  const hidden = pattern.cards.length - NAMES_SHOWN;
  return (
    <span className="text-[12.5px] leading-[1.55] text-[color:var(--fg-body)]">
      {shown.map((c, i) => {
        const id = ids[c.name];
        return (
          <span key={c.name}>
            {id && renderCard ? renderCard({
              oracleId: id,
              name: c.name,
              siblings,
              imageUri: art[id] ?? null,
              className: "cursor-pointer border-b border-dotted border-b-[color:var(--accent)] text-left",
            }) : c.name}
            {c.copies > 1 ? <span className="font-mono text-[10px] text-[color:var(--fg-faint)]"> {copy.patterns.copies(c.copies)}</span> : null}
            {c.commander ? " " : null}
            {c.commander ? (
              <span className="rounded-[4px] border border-[color:var(--border-strong)] px-[4px] align-[1px] font-mono text-[9px] uppercase tracking-[0.1em] text-[color:var(--fg-muted)]">
                {copy.patterns.commander}
              </span>
            ) : null}
            {i < shown.length - 1 ? ", " : null}
          </span>
        );
      })}
      {hidden > 0 ? (
        <>
          {" "}
          <button
            type="button"
            aria-expanded={all}
            onClick={() => setAll((v) => !v)}
            className="inline-flex min-h-[44px] cursor-pointer items-center font-mono text-[11px] text-[color:var(--accent-text)] md:min-h-0"
          >
            {all ? copy.patterns.fewer : copy.patterns.more(hidden)}
          </button>
        </>
      ) : null}
    </span>
  );
}

/** A `You have N · Needs M` figure that may wrap only at its ` · `, the dot kept on the first line, so the
 *  longest (`Needs at most`) stays inside its column instead of running past it. */
function SeparatedFigure({ text }: { text: string }) {
  const parts = text.split(" · ");
  return parts.map((part, i) => (
    <span key={i}>
      {i > 0 ? " " : null}
      <span className="whitespace-nowrap">{i < parts.length - 1 ? `${part} ·` : part}</span>
    </span>
  ));
}

function haveNeeds(p: PatternEvidence, have: number): { text: string; known: boolean } {
  if (p.karsten.kind === "known") return { text: copy.patterns.haveNeeds(have, p.karsten.sources), known: true };
  if (p.karsten.kind === "atMost") return { text: copy.patterns.haveNeedsAtMost(have, p.karsten.sources), known: true };
  return { text: copy.patterns.none, known: false };
}

/** Hardest costs' body: a chip per pipped color (none for a one-color deck), then that color's
 *  costs, hardest first, each beside Karsten's figure for it. */
export function PatternRows({ colors, initial, ids, art, renderCard }: { colors: readonly ColorEvidence[]; initial: BalanceColor; ids: Readonly<Record<string, string>>; art: Readonly<Record<string, string>>; renderCard?: CardNameRender }) {
  const pipped = colors.filter((c) => c.pips.withCommander > 0 && c.patterns.length > 0);
  const [picked, setPicked] = useState<BalanceColor>(initial);
  const current = pipped.find((c) => c.color === picked) ?? pipped[0];
  if (!current) return null;
  return (
    <HoverPreviewProvider className="flex flex-col gap-[10px]">
      {pipped.length > 1 ? <ColorChips colors={pipped.map((c) => c.color)} picked={current.color} onPick={setPicked} /> : null}
      <div>
        <div aria-hidden="true" className="hidden grid-cols-[72px_minmax(0,1fr)_200px] gap-[14px] border-b border-b-[color:var(--border)] px-[2px] py-[8px] font-mono text-[9.5px] uppercase tracking-[0.12em] text-[color:var(--fg-locked)] md:grid">
          <span>{copy.patterns.head.cost}</span>
          <span>{copy.patterns.head.cards}</span>
          <span className="text-right">{copy.patterns.head.needed}</span>
        </div>
        <ul data-mana-patterns={current.color}>
          {current.patterns.map((p) => {
            const figure = haveNeeds(p, current.sources.total);
            return (
              <li
                key={p.pattern}
                data-mana-pattern={p.pattern}
                className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-baseline gap-x-[14px] gap-y-[5px] border-b border-b-[color:var(--border)] px-[2px] py-[10px] md:grid-cols-[72px_minmax(0,1fr)_200px]"
              >
                <span className="flex items-baseline gap-[6px] whitespace-nowrap">
                  <span className="font-mono text-[13px] font-semibold text-[color:var(--fg)]">{p.pattern}</span>
                  <span className="font-mono text-[10px] text-[color:var(--fg-faint)]">{copy.patterns.copies(p.copies)}</span>
                </span>
                <span className="col-span-3 row-start-2 md:col-span-1 md:row-start-auto"><CardNames pattern={p} ids={ids} art={art} renderCard={renderCard} /></span>
                <span className={`col-start-3 row-start-1 min-w-0 text-right font-mono text-[12px] md:col-start-auto md:row-start-auto ${figure.known ? "text-[color:var(--fg)]" : "text-[color:var(--fg-muted)]"}`}>
                  <SeparatedFigure text={figure.text} />
                </span>
              </li>
            );
          })}
        </ul>
      </div>
      <p className="font-mono text-[10.5px] leading-[1.55] text-[color:var(--fg-faint)]">{copy.patterns.foot(colorName(current.color))}</p>
    </HoverPreviewProvider>
  );
}

type TappedKey = "always" | "unless" | "fetch";

function FactRow({ label, figure, note, names }: { label: string; figure: string; note: string; names?: readonly { name: string; copies: number }[] }) {
  const [open, setOpen] = useState(false);
  const listId = useId();
  const discloses = !!names && names.length > 0;
  const face = (
    <>
      <span className="text-[13px] leading-[1.4] text-[color:var(--fg-body)]">{label}</span>
      <span className="text-right font-mono text-[13px] font-medium text-[color:var(--fg)]">{figure}</span>
      <span className="col-span-3 font-mono text-[11px] leading-[1.5] text-[color:var(--fg-muted)] md:col-span-1">{note}</span>
      <span aria-hidden className="col-start-3 row-start-1 text-right font-mono md:col-start-auto md:row-start-auto">
        {discloses ? <Chevron kind="disclosure" open={open} className="text-[color:var(--fg-muted)]" /> : null}
      </span>
    </>
  );
  const grid = "grid min-h-[44px] w-full border-b border-b-[color:var(--border)] grid-cols-[minmax(0,1fr)_auto_16px] items-baseline gap-x-[12px] gap-y-[2px] px-[2px] py-[9px] text-left md:min-h-0 md:grid-cols-[minmax(0,1fr)_64px_minmax(0,1.3fr)_16px]";
  return (
    <li data-land-fact>
      {discloses ? (
        <button type="button" aria-expanded={open} aria-controls={open ? listId : undefined} onClick={() => setOpen((v) => !v)} className={`${grid} cursor-pointer`}>
          {face}
        </button>
      ) : (
        <div className={grid}>{face}</div>
      )}
      {discloses && open ? (
        <p id={listId} className="border-b border-b-[color:var(--border)] px-[2px] py-[10px] text-[12px] leading-[1.5] text-[color:var(--fg-muted)]">
          {names.map((n) => (n.copies > 1 ? `${n.name} ${copy.patterns.copies(n.copies)}` : n.name)).join(", ")}
        </p>
      ) : null}
    </li>
  );
}

/** Lands' body: six facts, the three tapped ones disclosing which lands, and the formula's caveat. */
export function LandFacts({ lands, cards, commander, commanders }: { lands: LandEvidence; cards: number; commander: string; commanders: number }) {
  const t = lands.tapped;
  const tapped: { key: TappedKey; label: string; note: string }[] = [
    { key: "always", label: copy.lands.always, note: copy.lands.alwaysNote },
    { key: "unless", label: copy.lands.unless, note: copy.lands.unlessNote },
    { key: "fetch", label: copy.lands.fetch, note: copy.lands.fetchNote },
  ];
  const avg = lands.averageManaValue.toFixed(2);
  return (
    <div className="flex flex-col gap-[8px]">
      <ul>
        <FactRow label={copy.lands.count} figure={String(lands.count)} note={copy.lands.countOf(cards)} />
        {tapped.map((r) => (
          // A row reading 0 says nothing about which kind of land: no note and nothing to open.
          <FactRow key={r.key} label={r.label} figure={String(t[r.key])} note={t[r.key] > 0 ? r.note : ""} names={t[r.key] > 0 ? t.names[r.key] : undefined} />
        ))}
        <FactRow label={copy.lands.average} figure={avg} note={copy.lands.averageNote(commander, commanders)} />
        <FactRow label={copy.lands.formulaLabel} figure={lands.karstenLands.toFixed(1)} note={copy.lands.formula(avg, lands.cheapRamp)} />
      </ul>
      <p className="max-w-[660px] text-[12px] leading-[1.55] text-[color:var(--fg-muted)]">{copy.lands.caveat(lands.cheapRamp)}</p>
    </div>
  );
}

/** Hardest costs' clause: the colors it lists, in prose. */
export const hardestClause = (colors: readonly BalanceColor[]) => copy.sections.hardest.clause(colors.map(colorWord).join(", "));
