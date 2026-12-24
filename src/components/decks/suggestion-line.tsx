"use client";

import { useState } from "react";

import { cardFactName } from "../../lib/copy/card-mark";
import { availabilityState } from "../../lib/decks/availability";
import { CardFactMark } from "../cards/card-fact-mark";
import { FactTooltip } from "../cards/fact-tooltip";
import { suggestionNeedsBuy } from "../../lib/decks/shopping";
import { recommendationsCopy } from "../../lib/copy/recommendations";
import { deckTuningCopy } from "../../lib/copy/deck-tuning";
import { lockedCardsCopy } from "../../lib/copy/locked-cards";
import type { Bracket } from "../../lib/profile/types";
import { bracketShift } from "../../lib/tuning/bracket-shift";
import { heldInOtherDecks } from "../../lib/tuning/limits";
import type { LineItem } from "../../lib/tuning/state";
import { useCardDetailActions, useCardIntent } from "../cards/card-detail-context";
import { RulesLine } from "../cards/oracle-text";
import { AvailabilityMarker } from "../ui/availability-marker";
import { OwnershipDot } from "../ui/ownership-dot";
import { BracketChip } from "./bracket-chip";
import { BuyTag } from "./buy-tag";
import { usePreviewRow } from "./hover-preview";
import { MutationError } from "../ui/mutation-error";
import type { CardActions } from "./suggestion-card";
import { useOptimisticVerdict } from "./use-optimistic-verdict";
import { ArtLayer } from "../ui/art-layer";
import { SteadyLabel } from "../ui/steady-label";

const TARGET = { apply: "accepted", reject: "dismissed", undo: "pending", restore: "pending" } as const;

/**
 * One line of the two lists (sub-project 8; Design's B10/B10b): a card to ADD or a card to CUT,
 * with its own reason and its own citations. Renders the item and does no lookups of its own.
 *
 * An answered line collapses in its own slot, so nothing reorders under the reader, and nothing
 * unmounts while a verdict is in flight. The actions sit under the reason on a phone (two 44px
 * halves) and at the row's end on desktop (32 tall), as the specimen draws them.
 */
const copy = deckTuningCopy.lists;
const cardCopy = deckTuningCopy.card;

export function SuggestionLine({
  item,
  permits,
  newestPriceAsOf,
  actions,
  onSettled,
  readOnly = false,
  siblings,
}: {
  item: LineItem;
  /** The list this line sits in, in drawn order: card details pages through it. */
  siblings?: readonly LineItem[];
  permits: readonly Bracket[];
  newestPriceAsOf: Date | null;
  actions: CardActions;
  /** Resolves false when the panel's re-read failed: the row then keeps its answer drawn. */
  onSettled: (announce: string) => void | boolean | Promise<void | boolean>;
  /** A v10 run once Suggested changes v2 is on (spec §10, the cutover): drawn as it stands, with no Add, Reject, Undo or
   *  Show again. */
  readOnly?: boolean;
}) {
  const [busy, setBusy] = useState<keyof CardActions | null>(null);
  const [refused, setRefused] = useState<string | null>(null);
  const isAdd = item.side === "add";
  // The line flips the moment it is pressed; a refusal rolls it back (`useOptimisticVerdict`).
  const optimistic = useOptimisticVerdict(item.verdict, item.id);
  const verdict = optimistic.verdict;

  async function answer(kind: keyof CardActions) {
    setBusy(kind);
    setRefused(null);
    const refusal = kind === "apply" ? copy.applyRefused : kind === "undo" ? copy.undoRefused : cardCopy.verdictRefused;
    const result = (await optimistic.press(TARGET[kind], () => actions[kind](item.id), refusal)) ?? { ok: false as const, message: refusal };
    if (!result.ok) {
      setBusy(null);
      setRefused(result.message);
      return;
    }
    const announce = deckTuningCopy.announce;
    // The row stays busy through the panel's re-read: until it lands the item still reads as it did,
    // and a second press would submit the same verdict again.
    const read = await onSettled(
      kind === "apply" ? (isAdd ? announce.addedCard(item.cardName) : announce.cutCard(item.cardName))
        : kind === "undo" ? (isAdd ? announce.undoneAdd(item.cardName) : announce.undoneCut(item.cardName))
          : kind === "reject" ? announce.rejected
            : announce.restored,
    );
    // The re-read has landed: the line is now the server's. A failed re-read leaves the answer drawn.
    if (read !== false) optimistic.release();
    setBusy(null);
  }

  if (verdict === "accepted") {
    return (
      <Answered
        tone="applied"
        label={isAdd ? copy.added : copy.cutDone}
        name={item.cardName}
        struck={!isAdd}
        action={readOnly ? undefined : { label: copy.undo, onPress: () => answer("undo"), busy: busy !== null }}
        refused={refused}
      />
    );
  }
  if (verdict === "dismissed") {
    return (
      <Answered
        tone="rejected"
        label={copy.rejected}
        name={item.cardName}
        action={readOnly ? undefined : { label: copy.showAgain, onPress: () => answer("restore"), busy: busy !== null }}
        refused={refused}
      />
    );
  }
  if (!item.applies) {
    return <Answered tone="broken" label={copy.noLongerApplies} name={brokenLine(item)} refused={refused} plain />;
  }

  const shift = bracketShift(permits, item.bracketAfter);
  const addMark = addMarkOf(item, newestPriceAsOf);

  const yes = (
    <button
      type="button"
      onClick={() => answer("apply")}
      aria-disabled={busy !== null || undefined}
      disabled={busy !== null}
      className="h-[44px] flex-1 rounded-[8px] text-[13px] font-semibold md:h-[32px] md:flex-none md:rounded-[7px] md:px-[13px] md:text-[12.5px] text-[color:var(--accent-text)] [border:1px_solid_var(--accent)] hover:bg-[color:color-mix(in_oklab,var(--accent)_10%,transparent)] transition-colors"
    >
      <SteadyLabel hold={[copy.working, isAdd ? copy.add : copy.cut]}>{busy === "apply" ? copy.working : isAdd ? copy.add : copy.cut}</SteadyLabel>
    </button>
  );
  const no = (
    <button
      type="button"
      onClick={() => answer("reject")}
      disabled={busy !== null}
      className="h-[44px] flex-1 rounded-[8px] text-[13px] font-medium md:h-[32px] md:flex-none md:rounded-[7px] md:px-[12px] md:text-[12.5px] text-[color:var(--fg-muted)] [border:1px_solid_var(--border-strong)] hover:text-[color:var(--fg)] transition-colors"
    >
      {copy.reject}
    </button>
  );

  return (
    <article
      aria-label={isAdd ? `${copy.add} ${item.cardName}` : `${copy.cut} ${item.cardName}`}
      className="flex flex-col gap-[10px] rounded-[10px] p-[12px] md:gap-[7px] md:rounded-[9px] md:px-[12px] md:py-[10px]"
      style={{ background: "var(--surface)", border: "1px solid var(--border)" }}
    >
      <div className="flex flex-wrap items-center gap-[9px]">
        <span
          aria-hidden
          className="w-[12px] flex-none text-center font-mono text-[14px] font-semibold"
          style={{ color: isAdd ? "var(--accent-text)" : "var(--fg-faint)" }}
        >
          {isAdd ? "+" : "−"}
        </span>
        <Thumb item={item} siblings={siblings} />
        {isAdd ? <OwnershipDot owned={item.owned} size={7} /> : null}
        <Name item={item} siblings={siblings} />
        {addMark ? <span className="hidden md:inline-flex">{addMark}</span> : null}
        {readOnly ? null : <span className="ml-auto hidden gap-[7px] md:flex">{yes}{no}</span>}
      </div>
      {addMark ? <div className="flex items-center gap-[8px] md:hidden">{addMark}</div> : null}
      <p className="max-w-[980px] text-[12.5px] leading-[1.55]" style={{ color: "var(--fg-body)" }}>
        <RulesLine text={item.rationale} />
      </p>
      {shift && item.bracketAfter ? (
        <div data-testid="bracket-flag" className="flex flex-wrap items-center gap-[8px]">
          <span className="text-[12.5px]" style={{ color: "var(--fg-body)" }}>
            {shift === "raises" ? cardCopy.bracketRaises : shift === "lowers" ? cardCopy.bracketLowers : cardCopy.bracketChanges}
          </span>
          <BracketChip permits={item.bracketAfter as Bracket[]} />
        </div>
      ) : null}
      <CiteChips item={item} />
      {readOnly ? null : <div className="flex gap-[8px] md:hidden">{yes}{no}</div>}
      {refused ? <MutationError message={refused} /> : null}
    </article>
  );
}

/**
 * An addition's collection mark: the claim marker when its copies are spoken for, the buy tag when it must be bought, or
 * both. Null for a cut, and for a free owned addition. Shared with Suggested changes v2's pick row.
 */
export function addMarkOf(item: LineItem, newestPriceAsOf: Date | null, opts: { ownedFromOtherDecks?: boolean } = {}): React.ReactNode {
  if (item.side !== "add") return null;
  const selfExcluded = item.inDeck;
  // A run that offered copies held in other decks marks exactly what Apply's confirmation offers to pull
  // (`heldInOtherDecks`): a soft claim with a spare copy is free on both sides. Every other run marks as it always has.
  const marked = opts.ownedFromOtherDecks
    ? heldInOtherDecks(item, true)
    : item.owned && item.availability !== null && availabilityState(item.availability, { selfExcluded }) !== "free";
  // Owned but with no copy free for it, or already overcommitted: the marker says why, and the buy
  // tag beside it says what the copy costs, the pair a Shopping row draws for a spoken-for card.
  // A run that offered copies held in other decks (Small items 4, item 2) never tags an owned one to buy: the player
  // asked for cards they own, and which deck the copy leaves is Apply's question.
  const needsBuy = !(opts.ownedFromOtherDecks && item.owned)
    && suggestionNeedsBuy({ owned: item.owned, availability: item.availability, selfExcluded, typeLine: item.cardTypeLine });
  const marker = marked ? (
    <AvailabilityMarker bareOne
      availability={item.availability!}
      nameless
      selfExcluded={selfExcluded}
      spoken={false}
      seam="var(--surface)"
      className="flex-none font-mono text-[10.5px]"
    />
  ) : null;
  return !needsBuy ? marker : !item.owned ? (
    <BuyTag variant="row" price={item.price} newestAsOf={newestPriceAsOf} />
  ) : (
    <span className="inline-flex flex-none items-center gap-[8px]">
      {marker}
      <BuyTag variant="row" label={recommendationsCopy.shopping.rowSecondCopyTagAria} price={item.price} newestAsOf={newestPriceAsOf} />
    </span>
  );
}

/** The line's citation chips, the strategy focus's dashed. Shared with Suggested changes v2's pick row. */
export function CiteChips({ item }: { item: LineItem }) {
  return (
    <ul className="flex flex-wrap gap-[5px]">
      {item.evidence.map((c, i) => (
        <li
          key={i}
          className="flex items-baseline gap-[5px] rounded-[5px] px-[7px] py-[3px] font-mono text-[9.5px]"
          data-cite={c.kind}
          // The strategy focus's chip (handoff Call 3): dashed accent, its label in accent.
          style={{ background: "var(--surface-sunken)", border: c.kind === "focus" ? "1px dashed var(--accent)" : "1px solid var(--border)" }}
        >
          <span className="uppercase tracking-[0.1em]" style={{ color: c.kind === "focus" ? "var(--accent-text)" : "var(--fg-locked)" }}>{cardCopy.cite[c.kind]}</span>
          <span style={{ color: c.kind === "focus" ? "var(--fg)" : "var(--fg-muted)" }}><RulesLine text={c.value} /></span>
        </li>
      ))}
    </ul>
  );
}

function brokenLine(item: LineItem): string {
  if (item.side === "cut" && item.locked) return lockedCardsCopy.tuning.cutLocked(item.cardName);
  return item.side === "add" ? copy.addAlreadyIn(item.cardName) : copy.cutGone(item.cardName);
}

/** A list's cards in the shape card details pages through: Prev/Next and the phone swipe walk the list in its drawn order. */
function lineSiblings(items: readonly LineItem[]) {
  return items.map((i) => ({ oracleId: i.cardOracleId, name: i.cardName, imageUri: i.cardImageUri }));
}

/** The card's Game Changer mark, the bolt every card list draws after the name; nothing on any other card. */
export function LineMark({ item }: { item: LineItem }) {
  return item.gameChanger ? (
    <span className="flex-none">
      <FactTooltip fact="gameChanger"><CardFactMark fact="gameChanger" /></FactTooltip>
    </span>
  ) : null;
}

/** `siblings`: the list this line sits in. Absent, the card opens alone. */
function useOpen(item: LineItem, siblings?: readonly LineItem[]) {
  const { open } = useCardDetailActions();
  const preview = usePreviewRow(item.cardImageUri);
  const intent = useCardIntent(item.cardOracleId);
  return {
    onClick: (event: React.MouseEvent<HTMLElement>) => open(
      item.cardOracleId,
      siblings ? lineSiblings(siblings) : lineSiblings([item]),
      undefined,
      { opener: event.currentTarget },
    ),
    ...preview,
    ...intent,
  };
}

/** `strike={false}`: a cut not yet made reads plain (Suggested changes v2's pending rows); every other caller strikes. */
/** `describedBy`: text that qualifies the card in its row (the confirmation's held row: why no Pull is offered). */
/** `mark`: a Game Changer's bolt follows the last word, wrapping with it (a pick line). A truncated name draws `LineMark` beside itself. */
export function Name({ item, strike = true, describedBy, siblings, mark = false }: { item: LineItem; strike?: boolean; describedBy?: string; siblings?: readonly LineItem[]; mark?: boolean }) {
  const trigger = useOpen(item, siblings);
  const add = item.side === "add";
  const lastWord = item.cardName.lastIndexOf(" ") + 1;
  return (
    <button
      type="button"
      {...trigger}
      aria-label={mark && item.gameChanger ? `${copy.open(item.cardName)}, ${cardFactName("gameChanger")}` : copy.open(item.cardName)}
      aria-describedby={describedBy}
      className={`min-w-0 text-left text-[13px] [border-bottom:1px_dotted_var(--accent)] hover:[border-bottom-style:solid] focus-visible:[border-bottom-style:solid] ${add ? "font-semibold text-[color:var(--fg)]" : `font-normal text-[color:var(--fg-body)]${strike ? " line-through [text-decoration-color:var(--fg-locked)]" : ""}`}`}
    >
      {mark && item.gameChanger ? (
        // The last word and the bolt stay together, so a name that wraps never leaves the bolt on a line of its own.
        <>
          {item.cardName.slice(0, lastWord)}
          <span className="whitespace-nowrap">
            {item.cardName.slice(lastWord)}
            <span className="ml-[4px] inline-block align-[-3px]">
              <FactTooltip fact="gameChanger"><CardFactMark fact="gameChanger" silent /></FactTooltip>
            </span>
          </span>
        </>
      ) : item.cardName}
    </button>
  );
}

/** `small`: the 20×28 thumbnail of a confirmation's name list (Apply's `.cr2 img`); the default is the line's 22×31. */
export function Thumb({ item, small = false, siblings }: { item: LineItem; small?: boolean; siblings?: readonly LineItem[] }) {
  const trigger = useOpen(item, siblings);
  // Dashed only for a card that is NOT in the deck (the table's "not in deck" row): an addition
  // already made, or a cut, is a card the deck holds.
  const add = item.side === "add" && !item.inDeck;
  const src = item.cardImageUri;
  return (
    <button
      type="button"
      {...trigger}
      tabIndex={-1}
      aria-hidden
      className={`relative ${small ? "h-[28px] w-[20px] rounded-[2px]" : "h-[31px] w-[22px] rounded-[3px]"} flex-none overflow-hidden bg-cover bg-center hover:[border-color:var(--accent)] transition-colors ${add ? "[border:1px_dashed_var(--border-dashed)]" : "[border:1px_solid_var(--border-strong)]"} ${src ? "" : add ? "bg-[image:repeating-linear-gradient(135deg,var(--elevated),var(--elevated)_3px,var(--border)_3px,var(--border)_6px)]" : "bg-[image:repeating-linear-gradient(135deg,var(--border),var(--border)_3px,var(--surface-raised)_3px,var(--surface-raised)_6px)]"}`}
      title={item.cardName}
    >
      {src ? <ArtLayer src={src} /> : null}
    </button>
  );
}

function Answered({
  tone, label, name, struck, plain, action, refused,
}: {
  tone: "applied" | "rejected" | "broken";
  label: string;
  name: string;
  struck?: boolean;
  /** The name is a sentence, not a card: drawn as it is. */
  plain?: boolean;
  action?: { label: string; onPress: () => void; busy: boolean };
  refused: string | null;
}) {
  const applied = tone === "applied";
  return (
    <div>
      <div
        data-testid={`answered-${tone}`}
        className="flex flex-wrap items-center gap-[9px] rounded-[9px] px-[12px] py-[9px]"
        style={{
          background: applied ? "var(--surface)" : "var(--surface-sunken)",
          border: `1px solid ${applied ? "var(--success)" : "var(--border)"}`,
        }}
      >
        <span className="flex flex-none items-center gap-[6px]">
          {applied ? (
            <span
              aria-hidden
              className="flex size-[15px] items-center justify-center rounded-[4px] text-[9px]"
              style={{ border: "1px solid var(--success)", color: "var(--success)" }}
            >
              {"✓"}
            </span>
          ) : null}
          <span
            className="font-mono text-[9.5px] uppercase tracking-[0.1em]"
            style={{ color: applied ? "var(--success)" : "var(--fg-locked)" }}
          >
            {label}
          </span>
        </span>
        <span
          className={`min-w-0 text-[12.5px] ${struck && !plain ? "line-through [text-decoration-color:var(--fg-locked)]" : ""}`}
          style={{ color: applied ? "var(--fg-body)" : "var(--fg-faint)" }}
        >
          {name}
        </span>
        {action ? (
          <button
            type="button"
            onClick={action.onPress}
            disabled={action.busy}
            className="ml-auto min-h-[32px] rounded-[7px] px-[11px] py-[6px] text-[12px] font-medium text-[color:var(--fg-muted)] [border:1px_solid_var(--border-strong)] hover:text-[color:var(--fg)] transition-colors"
          >
            {action.label}
          </button>
        ) : null}
      </div>
      {refused ? <MutationError message={refused} /> : null}
    </div>
  );
}
