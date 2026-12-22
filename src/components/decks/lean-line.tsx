"use client";

import { useState } from "react";

import { SPELLBOOK_SOURCE } from "../../lib/bracket/sources";
import type { BracketLean } from "../../lib/bracket/types";
import { deckAnalysisCopy } from "../../lib/copy/deck-analysis";
import type { CardRef } from "../../lib/profile/types";
import { ComboGlyph } from "../cards/combo-glyph";
import { CardDetailTrigger, comboOpenOpts, useCardDetailActionsIfAny } from "../cards/card-detail-context";
import { ModalChrome, type FindingArt } from "./receipt-modal";
import { ArtLayer } from "../ui/art-layer";
import { ArrivalOrder } from "../ui/arrival-queue";
import { LinkOutLabel } from "../ui/link-out-icon";
import { ARROW_CLASS } from "../ui/chevron";

const copy = deckAnalysisCopy;

/**
 * The lean: "How we determined this bracket", one sentence, and the reasoning behind it.
 *
 * DRAWN ONLY WHERE A COMBO DECIDED A SINGLE BRACKET. `leanFor` returns null on a range and on a
 * deck already past Upgraded for another reason, so this line and the declaration ask never
 * share the block — frames 1e/1f of the declaration canvas draw them together, and that is a
 * state the code cannot produce.
 *
 * THE PAIR NAMED, AND WHAT THE SENTENCE SAYS ABOUT IT, come from `leanReading` below. The two
 * names open their cards; the control opens the reasoning.
 */
export function LeanLine({
  lean,
  bracket,
  art,
  commanderOracleIds,
}: {
  lean: BracketLean;
  /** The single bracket the verdict permits: 4 when reachable, 3 when not. */
  bracket: 3 | 4;
  art: FindingArt;
  commanderOracleIds: readonly string[];
}) {
  const [open, setOpen] = useState(false);
  const read = leanReading(lean, commanderOracleIds);
  if (!read) return null;
  const { receipt, reading } = read;
  const [a, b] = receipt.combo.cards;
  const nameOf = (c: CardRef) => art.get(c.oracleId)?.name ?? c.name;
  const parts = {
    reachable: copy.lean.reachableParts,
    reachableCommander: copy.lean.reachableCommanderParts,
    reachableZone: copy.lean.reachableZoneParts,
    oneHalf: copy.lean.oneHalfParts,
    neither: copy.lean.drawOnlyParts,
  }[reading](nameOf(a), nameOf(b));
  const siblings = receipt.combo.cards.map((c) => ({ oracleId: c.oracleId, name: nameOf(c), imageUri: art.get(c.oracleId)?.imageUri ?? null }));

  return (
    <div
      className="mt-[13px] flex flex-col gap-[5px] border-t border-[color:var(--border)] pt-[11px]"
      data-testid="lean-line"
      data-reason={lean.reason}
      data-reading={reading}
    >
      <span
        className="font-mono text-[9px] uppercase tracking-[0.14em]"
        // 8.5: raised from --fg-disabled so the label reads as a heading, not a watermark.
        style={{ color: "var(--fg-muted)" }}
      >
        {copy.lean.label}
      </span>
      <p className="m-0 text-[12.5px] leading-[1.6] [text-wrap:pretty]" style={{ color: "var(--fg-muted)" }}>
        {parts.map((part, i) =>
          i === 1 || i === 3 ? (
            <CardDetailTrigger
              key={i}
              oracleId={(i === 1 ? a : b).oracleId}
              name={part}
              siblings={siblings}
              imageUri={art.get((i === 1 ? a : b).oracleId)?.imageUri ?? null}
              preview
              className="inline border-b border-b-[color:var(--accent)] border-dotted border-[color:var(--accent)] text-[color:var(--fg)] text-[length:inherit] leading-[inherit]"
            >
              {part}
            </CardDetailTrigger>
          ) : (
            <span key={i}>{part}</span>
          ),
        )}
      </p>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        className="self-start mt-[2px] inline-flex min-h-[44px] md:min-h-0 items-center gap-[6px] bg-transparent border-0 p-0 font-mono text-[10px] cursor-pointer text-[color:var(--accent-text)]"
      >
        {/* The arrow because it opens a sheet: every opener on the tab carries one (§2). */}
        <span className="border-b border-b-[color:var(--accent)] border-dotted border-[color:var(--accent)]">{copy.lean.open}</span>
        <span aria-hidden className={ARROW_CLASS}>→</span>
      </button>
      {open ? (
        <ReasoningModal
          reading={reading}
          receipt={receipt}
          bracket={bracket}
          art={art}
          commanderOracleIds={commanderOracleIds}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </div>
  );
}

export type LeanReading = "reachable" | "reachableCommander" | "reachableZone" | "oneHalf" | "neither";

/**
 * Which pair the lean names, and which of three things is true of it.
 *
 * `leanFor` reads `drawOnly` whenever the tutors fall short of EVERY piece, which covers a pair
 * with one half found as well as a pair with none — and the handoff's draw-only sentence ("nothing
 * in it searches for either half") is only true of the second. So coverage is counted here per
 * piece, a commander half counting as covered because the format puts it in the zone every game,
 * exactly as `comboLandsEarly` counts it.
 *
 * On a reachable lean the pair is `decidedBy`. On a draw-only one nothing decided anything and
 * the combos are NOT alike, so the one named is the best covered — the pair nearest to being
 * assembled, which is what a reader deciding what to cut or add wants to see first — with the
 * join's order breaking a tie.
 */
export function leanReading(
  lean: BracketLean,
  commanderOracleIds: readonly string[],
): { receipt: BracketLean["receipts"][number]; reading: LeanReading } | null {
  const covered = (r: BracketLean["receipts"][number]) =>
    r.pieces.filter((p) => p.tutors.length > 0 || commanderOracleIds.includes(p.piece.oracleId)).length;
  if (lean.reason === "reachable") {
    const receipt =
      lean.receipts.find((r) => r.combo.variantId === lean.decidedBy?.variantId) ?? lean.receipts[0];
    if (!receipt) return null;
    // "This deck can find both halves" is false of a commander half, which the command zone
    // covers with no tutor — so the reachable sentence counts them, as coverage does.
    const inZone = receipt.pieces.filter((p) => commanderOracleIds.includes(p.piece.oracleId)).length;
    return {
      receipt,
      reading: inZone >= 2 ? "reachableZone" : inZone === 1 ? "reachableCommander" : "reachable",
    };
  }
  let best: BracketLean["receipts"][number] | null = null;
  for (const r of lean.receipts) if (!best || covered(r) > covered(best)) best = r;
  if (!best) return null;
  return { receipt: best, reading: covered(best) > 0 ? "oneHalf" : "neither" };
}

/**
 * The receipt modal's third body: the deciding combo, one plate per half, and what finds each.
 *
 * TUTORS ARE GROUPED BY THE HALF THEY FIND — never a flat list, never a total, never `n of n` in
 * the header. A commander half is covered with no tutor at all, because the format puts it in
 * the zone every game, and it says so rather than reading as unfound.
 */
function ReasoningModal({
  reading,
  receipt,
  bracket,
  art,
  commanderOracleIds,
  onClose,
}: {
  reading: LeanReading;
  receipt: BracketLean["receipts"][number];
  bracket: 3 | 4;
  art: FindingArt;
  commanderOracleIds: readonly string[];
  onClose: () => void;
}) {
  const title = copy.reasoning.title(bracket);
  // "Both halves findable" is true of all three reachable readings: a commander half is found
  // by the command zone, which is what the body's `found by` says of it.
  const qualifier =
    reading === "oneHalf" ? copy.reasoning.qualifierOneHalf(bracket)
    : reading === "neither" ? copy.reasoning.qualifierDrawOnly(bracket)
    : copy.reasoning.qualifierReachable(bracket);
  const siblingCards = new Map<string, CardRef>();
  for (const p of receipt.pieces) {
    siblingCards.set(p.piece.oracleId, p.piece);
    for (const t of p.tutors) siblingCards.set(t.oracleId, t);
  }
  const siblings = [...siblingCards.values()].map((c) => ({
    oracleId: c.oracleId,
    name: art.get(c.oracleId)?.name ?? c.name,
    imageUri: art.get(c.oracleId)?.imageUri ?? null,
  }));

  return (
    <ModalChrome
      mark={<ComboGlyph />}
      title={title}
      // DESKTOP ONLY in the header. At 390 the heading and the qualifier cannot share the one
      // 43px line the stacked card sheet leaves visible — the contact sheet drew both truncated —
      // so on the phone the qualifier opens the body instead, whole.
      aside={<span className="hidden md:inline">{qualifier}</span>}
      closeLabel={copy.receipt.closeAria(title)}
      onClose={onClose}
      width={700}
      ground="var(--elevated)"
    >
      <div className="flex flex-col gap-[15px] px-[16px] pt-[14px] pb-[16px] md:px-[18px] md:pt-[16px] md:pb-[18px]">
        <span className="md:hidden font-mono text-[11px]" style={{ color: "var(--fg-faint)" }} data-testid="reasoning-qualifier">
          {qualifier}
        </span>
        <p className="m-0 text-[12.5px] leading-[1.65]" style={{ color: "var(--fg-muted)" }}>
          {copy.reasoning.threshold(4)}
          {receipt.pieces.some((p) => commanderOracleIds.includes(p.piece.oracleId))
            ? ` ${copy.reasoning.thresholdCommander}`
            : null}
        </p>
        <ul className="m-0 p-0 list-none grid grid-cols-1 md:grid-cols-2 gap-[14px]" data-testid="reasoning-pieces">
          <ArrivalOrder>{receipt.pieces.map(({ piece, tutors }, i) => {
            const commander = commanderOracleIds.includes(piece.oracleId);
            return (
              <li
                key={piece.oracleId}
                className="flex gap-[13px] rounded-[10px] border border-[color:var(--border)] p-[13px]"
                style={{ background: "var(--surface)" }}
                data-testid="reasoning-piece"
              >
                <CardDetailTrigger
                  oracleId={piece.oracleId}
                  name={art.get(piece.oracleId)?.name ?? piece.name}
                  imageUri={art.get(piece.oracleId)?.imageUri ?? null}
                  preview
                  siblings={siblings}
                  className="flex-none"
                >
                  <span
                    className="relative block w-[100px] h-[140px] overflow-hidden rounded-[6px] border border-[color:var(--border-strong)]"
                    style={{ backgroundColor: "var(--surface-raised)" }}
                  >
                    {art.get(piece.oracleId)?.imageUri ? <ArtLayer src={art.get(piece.oracleId)!.imageUri!} /> : null}
                  </span>
                </CardDetailTrigger>
                <span className="flex min-w-0 flex-col gap-[8px]">
                  <span className="flex flex-col gap-[3px]">
                    <span className="text-[13px] font-semibold leading-[1.3]" style={{ color: "var(--fg)" }}>
                      {art.get(piece.oracleId)?.name ?? piece.name}
                    </span>
                    <span className="font-mono text-[10px]" style={{ color: "var(--fg-faint)" }}>
                      {commander ? copy.reasoning.pieceCommander(i + 1) : copy.reasoning.piece(i + 1)}
                    </span>
                  </span>
                  <span className="flex flex-col gap-[5px] border-t border-[color:var(--border)] pt-[8px]">
                    <span
                      className="font-mono text-[9px] uppercase tracking-[0.12em]"
                      style={{ color: "var(--fg-disabled)" }}
                    >
                      {copy.reasoning.foundBy}
                    </span>
                    {commander ? (
                      <span className="text-[11.5px]" style={{ color: "var(--fg-body)" }} data-found="command-zone">
                        {copy.reasoning.foundByCommandZone}
                      </span>
                    ) : tutors.length === 0 ? (
                      <span className="text-[11.5px]" style={{ color: "var(--fg-faint)" }} data-found="none">
                        {copy.reasoning.foundByNone}
                      </span>
                    ) : (
                      <span className="flex flex-col items-start gap-[4px]" data-found="tutors">
                        {tutors.map((t) => (
                          <CardDetailTrigger
                            key={t.oracleId}
                            oracleId={t.oracleId}
                            name={art.get(t.oracleId)?.name ?? t.name}
                            imageUri={art.get(t.oracleId)?.imageUri ?? null}
                            preview
                            siblings={siblings}
                            className="text-left text-[11.5px] border-b border-b-[color:var(--accent)] border-dotted border-[color:var(--accent)] text-[color:var(--fg-body)]"
                          >
                            {art.get(t.oracleId)?.name ?? t.name}
                          </CardDetailTrigger>
                        ))}
                      </span>
                    )}
                  </span>
                </span>
              </li>
            );
          })}</ArrivalOrder>
        </ul>
        {/* 8.5 R2: the combo itself, in the app, as a full-width press under the pieces it joins, not a mono link in the
            foot (Hugh, 2026-12-02: easily missed). It opens the combo's sheet the findings' see the combo opens. */}
        <SeeCombo variantId={receipt.combo.variantId} pieces={receipt.pieces.map((p) => p.piece)} art={art} />
        <div className="flex flex-col gap-[6px] border-t border-[color:var(--border)] pt-[12px]">
          <p className="m-0 text-[12px] leading-[1.6]" style={{ color: "var(--fg-faint)" }}>
            {copy.reasoning.tutorsAreNotALimit}
          </p>
          <span className="flex flex-wrap items-center gap-[14px]">
            <span className="font-mono text-[10.5px]" style={{ color: "var(--fg-faint)" }}>
              {copy.receipt.assembled}
            </span>
            <a
              href={SPELLBOOK_SOURCE.variantUrl(receipt.combo.variantId)}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-[44px] md:min-h-0 items-center font-mono text-[10.5px] no-underline text-[color:var(--accent-text)]"
            >
              <span className="border-b border-b-[color:var(--accent)] border-[color:var(--accent)]"><LinkOutLabel>{copy.receipt.spellbook}</LinkOutLabel></span>
            </a>
          </span>
        </div>
      </div>
    </ModalChrome>
  );
}

/** 8.5: `see the combo →` in the reasoning's foot: the combo's own sheet, the one the findings' Two-card infinites opens. */
function SeeCombo({ variantId, pieces, art }: { variantId: string; pieces: CardRef[]; art: FindingArt }) {
  const detail = useCardDetailActionsIfAny();
  const piece = pieces[0];
  // No card-detail provider (a surface that mounts the line outside the deck page) means no sheet to open: draw no dead press.
  if (!piece || !detail) return null;
  return (
    <button
      type="button"
      onClick={() => detail.open(piece.oracleId, undefined, undefined, { ...comboOpenOpts(variantId), comboOnly: {} })}
      className="flex min-h-[56px] w-full cursor-pointer items-center gap-[14px] rounded-[10px] border border-solid border-[color:var(--accent)] bg-[color:var(--surface)] px-[14px] py-[8px] text-left hover:bg-[color:var(--elevated)] transition-colors"
    >
      <span aria-hidden className="flex flex-none items-center">
        {pieces.slice(0, 2).map((p, i) => (
          <span key={p.oracleId} className={`relative block h-[42px] w-[30px] overflow-hidden rounded-[3px] [border:1px_solid_var(--border-strong)] ${i > 0 ? "-ml-[8px] rotate-[6deg]" : "-rotate-[4deg]"}`} style={{ background: "var(--surface-raised)" }}>
            {art.get(p.oracleId)?.imageUri ? <ArtLayer src={art.get(p.oracleId)!.imageUri!} /> : null}
          </span>
        ))}
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-[2px]">
        <span className="text-[14px] font-semibold text-[color:var(--accent-text)] first-letter:uppercase">{copy.findings.openCombo(1)}</span>
        <span className="truncate font-mono text-[10.5px] text-[color:var(--fg-muted)]">{pieces.map((p) => art.get(p.oracleId)?.name ?? p.name).join(" + ")}</span>
      </span>
      <span aria-hidden className="flex-none text-[16px] text-[color:var(--accent-text)]">→</span>
    </button>
  );
}
