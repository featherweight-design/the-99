"use client";
// ConsiderPanel — discovery is a room, per design table §2 and §3.
//
// A peer tab of the decklist rather than an overlay, so the coverage strip above
// stays on screen and a shelf can say what the strip already claimed. Shelves
// are ordered by what the deck is most short of, which is the whole argument for
// showing them as shelves and not one flat list.

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { GhostButton } from "../ui/button";
import type { DeckDetailCard } from "../../lib/decks/grouping";
import { shelfRoleOf, type DeckSuggestion, type DeckSuggestionWithFacts } from "../../lib/decks/suggest";
import { addPanelCopy } from "../../lib/copy/decks-builder";
import { synergyCopy } from "../../lib/copy/synergy-discovery";
import { type MixRole, type RecommendedMix } from "../../lib/decks/mix";
import { useRoleCounter } from "./label-rows-context";
import { preferByTypeGap, tallyTypes, typeDeficits } from "../../lib/decks/fill-shape";
import type { ProvenanceForm } from "../../lib/decks/price";
import { SuggestionTile } from "./suggestion-tile";
import { AddSurfaceMarkKey } from "./add-surface-mark-key";
import { KEY_BOX } from "./mark-key";
import type { Bracket } from "../../lib/bracket/types";
import type { NoteCounts } from "../../lib/bracket/card-note";
import { ConsiderToolbar, type SortKey } from "./consider-toolbar";
import { SHELF_CAP } from "../../lib/decks/shelf-cap";
import { useFoldedShelves, useStoredKeys } from "./use-folded-shelves";
import { shelfOpenedKey } from "../../lib/decks/shelf-fold";
import { Chevron, ArrowLabel } from "../ui/chevron";
import { useMinWidth } from "../ui/use-min-width";
import { BAND_GROUND, BAND_HEIGHT, BAND_RULE, DeckBox, DeckBoxFoot } from "./deck-box";
import { TOUCH_HIT } from "../ui/touch-hit";
import { tuningHubCopy } from "../../lib/copy/tuning-hub";
import { newInDaysLeft } from "../../lib/decks/new-in-days";

// Named once, in its own module, so the cap, the `Show all N` count, the server's
// unowned append and the tests cannot drift apart (#391).
export { SHELF_CAP } from "../../lib/decks/shelf-cap";

// The shelf heading's meta text, which the unowned shelf prints in two colours.
const META = "font-mono text-[10.5px] md:text-[11px]";

type ShelfRole = MixRole | "other";
const SHELF_ROLES: ShelfRole[] = ["ramp", "draw", "removal", "wipes", "land", "other"];

/** The card roles, plus the synergy shelf and the unowned append. */
type ShelfKey = ShelfRole | "synergy" | "unowned" | "newset";

export type Shelf = {
  key: ShelfKey;
  suggestions: DeckSuggestionWithFacts[];
  /** Null on the "Threats & synergy" shelf, which has no target to be short of. */
  coverage: { have: number; target: number } | null;
};

function buildShelves(suggestions: DeckSuggestionWithFacts[], counts: Record<MixRole, number>, mix: RecommendedMix): Shelf[] {
  // A coverage shelf says "you have 2 of 10", which is a claim about cards you
  // can play tonight — so the unowned staples never mix into one.
  // New cards for your decks: a set's new cards EDHREC lists for this commander, owned or not, take a shelf of their
  // own, first, and leave the others (a card sits on one shelf).
  // Past its last day (a payload cached across midnight) the shelf is gone and its cards go home, at the next draw: a
  // tab left open over midnight keeps it until the panel next rebuilds its shelves.
  const today = new Date().toISOString().slice(0, 10);
  const isNew = (s: DeckSuggestion) => !!s.newIn && newInDaysLeft(s.newIn.lastDay, today) > 0;
  const newIn = suggestions.filter(isNew);
  suggestions = suggestions.filter((s) => !isNew(s));
  const owned = suggestions.filter((s) => s.owned);
  const shelves = SHELF_ROLES.map((role): Shelf => ({
    key: role,
    suggestions: owned.filter((s) => shelfRoleOf(s) === role),
    coverage: role === "other"
      ? null
      : { have: counts[role], target: mix.cells[role].target },
  })).filter((shelf) => shelf.suggestions.length > 0);

  // Synergy shelf: owned EDHREC picks sorted by synergyFigure descending,
  // figureless ones last. Role suggestions are excluded because they carry no
  // EDHREC figure at all — including them would duplicate the coverage shelves
  // above and bury the ranking under "no synergy figure" rows. An EDHREC pick
  // EDHREC reported no synergy for does stay, and keeping it is what makes that
  // line reachable.
  // Placed by `orderShelves` below. It has no gap score to sort by.
  //
  // The shelf as a whole still needs one figure to exist. A figureless card sits
  // inside a ranking and reads as an exception to it; a shelf where nothing has
  // a figure is not a ranking at all, only the coverage shelves repeated under a
  // heading that promises "ranked by synergy". Surface A draws the same line —
  // with no synergy data the commander's panel is not rendered either.
  const synergySorted = owned
    .filter((s) => s.reasonType === "edhrec")
    .sort((a, b) => (b.synergyFigure ?? -Infinity) - (a.synergyFigure ?? -Infinity));
  if (synergySorted.some((s) => s.synergyFigure != null)) {
    shelves.push({ key: "synergy" as const, suggestions: synergySorted, coverage: null });
  }

  // Unowned append — below the synergy shelf, and nothing sorts below -Infinity.
  // loadDeckSuggestions trims the append to SHELF_CAP, so this shelf fills to the
  // same cap as every other one and never overflows it.
  const unowned = suggestions.filter((s) => !s.owned);
  if (unowned.length > 0) shelves.push({ key: "unowned" as const, suggestions: unowned, coverage: null });
  if (newIn.length > 0) shelves.push({ key: "newset" as const, suggestions: newIn, coverage: null });
  return orderShelves(shelves);
}

/** Where a coverage shelf stands against its target. Null on a shelf with no target to stand against. */
export function shelfStanding(shelf: Shelf): "short" | "at" | "over" | null {
  if (!shelf.coverage) return null;
  const { have, target } = shelf.coverage;
  return have < target ? "short" : have === target ? "at" : "over";
}

const metOrOver = (shelf: Shelf): boolean => {
  const standing = shelfStanding(shelf);
  return standing === "at" || standing === "over";
};

/**
 * The Consider order (small items 11, item 2): the New in {set} shelf while there is one (new cards for your
 * decks C1: a set's new cards lead for 30 days); then shelves short of target first, most short first; then
 * the synergy shelf; then the targetless "Threats & synergy" shelf; then roles at target, then roles
 * over it, least over first; the unowned append last. A deck with nothing short therefore leads with
 * synergy, and a met role can never sit above a short one ("you have 5 of 3" first). Stable, so equal
 * standings keep their `SHELF_ROLES` order.
 */
export function orderShelves(shelves: Shelf[]): Shelf[] {
  const rank = (s: Shelf): number => {
    switch (shelfStanding(s)) {
      case "short": return 0;
      case "at": case "over": return 3;
      default: return s.key === "newset" ? -1 : s.key === "synergy" ? 1 : s.key === "unowned" ? 4 : 2;
    }
  };
  const within = (s: Shelf): number => {
    if (!s.coverage) return 0;
    // have - target: a short shelf's larger gap is the more negative figure and leads; a met or over
    // shelf with the smaller figure (nearest the target) leads.
    return s.coverage.have - s.coverage.target;
  };
  return shelves
    .map((s, i) => ({ s, i }))
    .sort((a, b) => rank(a.s) - rank(b.s) || within(a.s) - within(b.s) || a.i - b.i)
    .map(({ s }) => s);
}

/**
 * The roles that actually have a shelf on Consider, which is not every short
 * role: a shelf is built from owned suggestions only and dropped when it would
 * be empty, so a deck short of wipes with nothing owned to offer has no
 * `#shelf-wipes` to scroll to. The coverage strip gates its cells on this, or
 * a short cell becomes a control whose only effect is to switch tabs.
 */
export function rolesWithShelves(suggestions: DeckSuggestion[]): ReadonlySet<MixRole> {
  const roles = new Set<MixRole>();
  const today = new Date().toISOString().slice(0, 10);
  for (const s of suggestions) {
    // A new card sits on the New in shelf, never its role's (`buildShelves`), while the shelf lasts.
    if (!s.owned || (s.newIn && newInDaysLeft(s.newIn.lastDay, today) > 0)) continue;
    const role = shelfRoleOf(s);
    if (role !== "other") roles.add(role);
  }
  return roles;
}

/**
 * The order WITHIN one shelf.
 *
 * `gaps` was the pass-through, so the player saw whatever the pool happened to produce. Role
 * floors and type targets are different axes that collide through the cards satisfying both —
 * of two cards closing the same role, the one closing the larger TYPE gap is the better slot,
 * and this is where that belongs.
 *
 * THE OTHER BRANCHES KEEP THEIR MEANING. `cheapest` is a promise about mana value and synergy
 * is a promise about EDHREC's figure; neither is "the deck's shape", and re-ordering them by
 * type would quietly break a control the player is using to ask a different question.
 *
 * AND THREE SHELVES ARE EXEMPT FROM `gaps` ENTIRELY, because their order is their claim (the New in shelf is
 * EDHREC's newcards order, below). The
 * synergy shelf is built by sorting on `synergyFigure` and says so on its face (`ranked by
 * synergy` in the band's clause) — and the unowned append is EDHREC's own top picks. `gaps` is
 * the DEFAULT sort (`builder-shell.tsx`), so re-ordering them here would have shipped a
 * synergy shelf ordered by type under a heading claiming otherwise, to every reader, before
 * they touched the control. Before this change `gaps` was a pass-through and both were safe
 * by accident; now they are safe on purpose.
 */
function sortWithin<T extends DeckSuggestion>(
  suggestions: T[],
  sort: SortKey,
  mix: RecommendedMix,
  deckCards: DeckDetailCard[],
  shelfKey: ShelfKey,
): T[] {
  if (sort === "gaps") {
    if (shelfKey === "synergy" || shelfKey === "unowned" || shelfKey === "newset") return suggestions;
    // `preferByTypeGap` from `fill-shape.ts`, never a second copy — one definition of "which
    // of these two cards closes more of the deck's shape".
    //
    // THAT IS NOT THE SAME AS AGREEING WITH THE FILL, and an earlier comment here claimed it
    // was. `planFill` uses this only as a TIE-BREAK: it orders by `closes()` first, so a
    // dual-role card covering two open floors outranks a bigger type gap; it stays inside an
    // ownership tier; it scans a bounded window; and it recomputes deficits after every
    // placement. Ramp shelf with a creature that is ramp alone against an artifact that is
    // ramp and draw with both floors open — the panel offers the creature, the fill takes the
    // artifact. Both are right about their own question. The panel ranks what is worth
    // considering NOW, against the deck as it stands; the fill builds a sequence.
    //
    // What sharing the function buys is that the two never disagree about the COMPARISON.
    // Task 20 asks for exactly that and no more.
    const deficits = typeDeficits(
      mix.types,
      // Defaulted, and honestly: `typeLine` and `quantity` are both REQUIRED on
      // `DeckDetailCard` (`grouping.ts`), so no production row can arrive without them and
      // this is unreachable there. What reaches it is this file's own `deckCard()` helper,
      // which casts `{ role, quantity }` through `as DeckDetailCard`. The default stays
      // because a crash inside an ORDERING is a page the reader cannot open over a
      // preference they cannot see — but it is belt-and-braces on a required field, not
      // cover for a payload shape that exists.
      tallyTypes(deckCards.map((c) => ({
        typeLine: c.typeLine ?? "", quantity: c.quantity ?? 1,
      }))),
    );
    // No composition is no opinion — the shelf keeps the pool's own order rather than being
    // re-sorted by a tie-break over zeroes.
    if (deficits.size === 0) return suggestions;
    return [...suggestions].sort((a, b) => preferByTypeGap(a, b, deficits));
  }
  const sorted = [...suggestions];
  if (sort === "cheapest") return sorted.sort((a, b) => a.manaValue - b.manaValue);
  // A card with no EDHREC figure sorts below every card that has one, rather
  // than tying with the least-played card at 0%.
  return sorted.sort((a, b) => (b.inclusionPct ?? -1) - (a.inclusionPct ?? -1));
}

/**
 * Three diamonds standing in for a fan of cards. Decorative and hidden from
 * assistive tech: the heading below already says the deck is out of ideas, and
 * a screen reader has nothing to gain from three rotated squares.
 */
function CardFan() {
  return (
    <div className="flex gap-[8px] mb-[20px]" aria-hidden>
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          className="w-[11px] h-[11px] rotate-45 border border-[color:var(--border-strong)]"
          style={{ background: "var(--border-strong)" }}
        />
      ))}
    </div>
  );
}

function ShelfSection({
  shelf, deckId, declaredBracket, noteCounts, inDeckIds, selfClaimedIds, commanderShortName,
  first, newestAsOf, provenance, folded, onToggleFold, onSeeCards, onAskNewSet,
}: {
  shelf: Shelf;
  deckId: string;
  /** Straight through to each tile's card note. See `ConsiderPanelProps`. */
  declaredBracket: Bracket | null;
  noteCounts: NoteCounts;
  /** A set rather than the array: every tile asks, and a deck runs to 99. */
  inDeckIds: Set<string>;
  /** `inDeckIds` plus the commander. See ConsiderPanel. */
  selfClaimedIds: Set<string>;
  commanderShortName: string;
  /** The 16px mobile gap sits between shelves, so the first one does not take it. */
  first: boolean;
  newestAsOf: Date | null;
  provenance: ProvenanceForm | null;
  /** Whether this shelf is folded shut — owned by `ConsiderPanel`, since the one
   *  localStorage key holds every shelf's state for this deck. */
  folded: boolean;
  onToggleFold: () => void;
  /** Item 1's list for a role; absent where no sheet is mounted. */
  onSeeCards?: (role: MixRole) => void;
  /** The New in shelf's foot (handoff C2): Suggested changes with the New in chip applied. Absent draws no foot. */
  onAskNewSet?: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  // The tiles' arrival plays when the reader unfolds the shelf, not on every visit to Consider, where
  // every shelf mounts open.
  const [pressed, setPressed] = useState(false);
  // Folding CLEARS the expansion (handoff s4) — adjusted DURING RENDER, the
  // pattern React's own docs give for "reset state when a prop changes",
  // rather than a `useEffect` whose synchronous `setState` this codebase's
  // lint rule rejects as a cascading-render risk. `prevFolded` is the only
  // state this needs: when it disagrees with the live `folded` prop, this is
  // the first render to see that transition, so clearing `expanded` now lands
  // in the SAME commit rather than one render late.
  //
  // On EVERY transition into folded, not only one this tab's own click
  // initiated — `useFoldedShelves` also subscribes to another tab's write
  // (`subscribeToKey`'s `storage` listener), so a shelf expanded here and
  // folded from a second tab must still reopen capped, not resuming an
  // expansion that external write knows nothing about (Copilot round 1,
  // medium).
  const [prevFolded, setPrevFolded] = useState(folded);
  if (folded !== prevFolded) {
    setPrevFolded(folded);
    if (folded && expanded) setExpanded(false);
  }
  const headingId = `shelf-${shelf.key}`;
  const bodyId = `${headingId}-body`;
  // The SECTION's accessible name stays the bare label (`aria-labelledby`
  // targets this id, not the h3's own) — the disclosure button's name is
  // richer, carrying the count clause too, but "Ramp, 2 of 5, 3 to
  // consider" is not a useful region name and every coverage-cell focus
  // target and test keys off the plain label.
  const labelId = `${headingId}-label`;
  const isSynergyShelf = shelf.key === "synergy";
  const label = shelf.key === "newset"
    ? addPanelCopy.shelf.labels.newIn(shelf.suggestions[0]?.newIn?.name ?? "")
    : shelf.key === "unowned"
    ? addPanelCopy.shelf.labels.edhrec(commanderShortName)
    : isSynergyShelf
      ? synergyCopy.shelf.label(commanderShortName)
      : addPanelCopy.shelf.labels[shelf.key as ShelfRole];
  const standing = shelfStanding(shelf);
  // `your N →` opens item 1's list of the role's cards: only where the shelf is met or over (a short
  // shelf's job is to add), and not on an empty count. The land shelf carries it too (the board's D3 draws
  // `your 37 →`); the Lands tile keeps its own Balance mana press.
  const showYours = !!onSeeCards && (standing === "at" || standing === "over") && shelf.coverage!.have > 0;
  const overflowing = shelf.suggestions.length > SHELF_CAP;
  const shown = expanded ? shelf.suggestions : shelf.suggestions.slice(0, SHELF_CAP);
  // The modal pages the whole shelf, not just the tiles currently drawn — a
  // collapsed shelf is a display choice, not a shorter role group.
  const siblings = useMemo(
    () => shelf.suggestions.map((s) => ({ oracleId: s.oracleId, name: s.printedName ?? s.name, imageUri: s.imageUri })),
    [shelf.suggestions],
  );

  // The coverage clause; the band carries the count ("N to consider") on its own.
  const clauseText = shelf.key === "newset"
    ? addPanelCopy.shelf.newInClause(commanderShortName, newInDaysLeft(shelf.suggestions[0]?.newIn?.lastDay ?? "", new Date().toISOString().slice(0, 10)))
    : shelf.key === "unowned"
    ? addPanelCopy.unowned.shelfCoverage
    : isSynergyShelf
      ? synergyCopy.shelf.clause
      : shelf.coverage
        ? standing === "over"
          ? addPanelCopy.shelf.coverageOver(shelf.coverage.have, shelf.coverage.have - shelf.coverage.target)
          : addPanelCopy.shelf.coverage(shelf.coverage.have, shelf.coverage.target)
        : addPanelCopy.shelf.noTarget;
  const clause = (
    <span className={META} style={{ color: shelf.key === "unowned" ? "var(--warning)" : "var(--fg-faint)" }}>
      {clauseText}
    </span>
  );
  const desktop = useMinWidth("(min-width: 768px)");
  const showAllButton = !folded && overflowing ? (
    <button
      type="button"
      onClick={() => setExpanded((v) => !v)}
      aria-label={
        expanded
          ? addPanelCopy.consider.collapse
          : addPanelCopy.consider.showAllAria(label.toLowerCase(), shelf.suggestions.length)
      }
      className="flex-none p-0 px-[2px] font-mono text-[11.5px] font-medium text-accent-text cursor-pointer border-none bg-transparent min-h-[44px] inline-flex items-center whitespace-nowrap"
    >
      {expanded ? addPanelCopy.consider.collapse : `${addPanelCopy.consider.showAll(shelf.suggestions.length)} ›`}
    </button>
  ) : null;

  return (
    <DeckBox
      data-testid="consider-shelf"
      data-shelf-key={shelf.key}
      aria-labelledby={labelId}
      className={first ? "!mt-0" : "!mt-[16px] md:!mt-[20px]"}
    >
      <div className={`flex ${BAND_HEIGHT} items-center gap-[12px] py-[4px] pl-[14px] pr-[6px] md:pl-[16px] md:pr-[10px] ${BAND_GROUND} ${folded ? "" : BAND_RULE}`}>
        {/* tabIndex -1: the coverage cell that sends the user here moves focus
            onto this heading, not just the scroll position. Never in the tab
            order — a programmatic focus target only. The disclosure button
            lives INSIDE it and carries the normal tab stop. */}
        <h3 id={headingId} tabIndex={-1} className="m-0 min-w-0 flex-1 font-[inherit] text-[length:inherit] leading-[inherit]">
          <button
            type="button"
            aria-expanded={!folded}
            // `undefined` when folded: the `<ul id={bodyId}>` below is UNMOUNTED, not
            // hidden, so a bare `aria-controls={bodyId}` would name an id no element in
            // the document carries — the same dangling-reference guard `builder-tabs.tsx`,
            // `unresolved-row.tsx`, `combo-partners-detail.tsx` and `issue-inspector.tsx`
            // already apply to their own disclosures (pre-open review).
            aria-controls={folded ? undefined : bodyId}
            onClick={() => { setPressed(true); onToggleFold(); }}
            className="flex min-h-[44px] w-full min-w-0 items-center gap-x-[10px] p-0 border-none bg-transparent cursor-pointer text-left font-[inherit] text-[length:inherit] text-[color:inherit]"
          >
            <span className="min-w-0">
              <span aria-hidden className="mr-[8px] text-[color:var(--accent-text)]">◆</span>
              <span id={labelId} data-testid="shelf-label">{label}</span>
              <span className="ml-[10px] font-mono text-[11px] font-medium tracking-[.08em] text-[color:var(--accent-text)]">
                {addPanelCopy.shelf.count(shelf.suggestions.length)}
              </span>
            </span>
            {desktop ? clause : null}
          </button>
        </h3>
        {showYours && (
          // A sibling of the fold button, so pressing it never toggles the fold.
          <button
            type="button"
            onClick={() => onSeeCards!(shelf.key as MixRole)}
            aria-label={addPanelCopy.shelf.yoursAria(shelf.coverage!.have, label.toLowerCase())}
            className="flex-none p-0 px-[2px] font-mono text-[11.5px] font-medium text-accent-text cursor-pointer border-none bg-transparent min-h-[44px] inline-flex items-center whitespace-nowrap"
          >
            <ArrowLabel>{addPanelCopy.shelf.yours(shelf.coverage!.have)}</ArrowLabel>
          </button>
        )}
        {desktop ? showAllButton : null}
        {/* The chevron at the band's far end is a second, mouse-only target for the same fold: the named
            disclosure button above stays the one tab stop. */}
        <span
          aria-hidden
          onClick={() => { setPressed(true); onToggleFold(); }}
          className="flex-none inline-flex min-h-[44px] min-w-[32px] items-center justify-center cursor-pointer"
        >
          <Chevron kind="disclosure" open={!folded} style={{ color: "var(--fg-muted)" }} />
        </span>
      </div>
      {!desktop && !folded ? (
        <p className="m-0 px-[14px] pt-[8px] md:px-[16px]">{clause}</p>
      ) : null}
      {folded ? null : (
      <ul id={bodyId} className={`${pressed ? "anim-gentle-in " : ""}grid grid-cols-2 gap-[12px] p-[12px] md:grid-cols-3 lg:grid-cols-6 md:gap-[14px] md:p-[14px]`}>
        {shown.map((s) => (
          <SuggestionTile
            key={s.oracleId}
            suggestion={s}
            deckId={deckId}
            declaredBracket={declaredBracket}
            noteCounts={noteCounts}
            inDeck={inDeckIds.has(s.oracleId)}
            selfClaimed={selfClaimedIds.has(s.oracleId)}
            siblings={siblings}
            commanderShortName={commanderShortName}
            showNoSynergy={isSynergyShelf}
            newestAsOf={newestAsOf}
            provenance={provenance}
          />
        ))}
      </ul>
      )}
      {!folded && onAskNewSet ? (
        // C2: a client view switch, nothing spent until Suggest changes; the cost beside it is the run's own.
        <DeckBoxFoot className="!min-h-[44px] !flex-row !flex-wrap !items-center !gap-x-[10px] !py-0 bg-[color:var(--surface-rail)]">
          <button
            type="button"
            onClick={onAskNewSet}
            // The 44px hit is drawn past the words (TOUCH_HIT), so a keyboard ring sits on the words (focus rule F4).
            className={`inline-flex cursor-pointer items-center border-none bg-transparent p-0 font-sans text-[13.5px] font-medium text-accent-text ${TOUCH_HIT}`}
          >
            {`${addPanelCopy.shelf.askNewSet} ›`}
          </button>
          <span className="font-mono text-[11px]" style={{ color: "var(--fg-muted)" }}>{addPanelCopy.shelf.askNewSetCost}</span>
          {!desktop && showAllButton ? <span className="ml-auto">{showAllButton}</span> : null}
        </DeckBoxFoot>
      ) : !desktop && showAllButton ? (
        <DeckBoxFoot className="!min-h-[44px] !flex-row !items-center !py-0 bg-[color:var(--surface-rail)]">{showAllButton}</DeckBoxFoot>
      ) : null}
    </DeckBox>
  );
}

interface ConsiderPanelProps {
  /** What this deck is compared to, resolved once per request by the route. A PROP rather than
   *  an import: the targets are per-commander now, and a component reaching for a module
   *  constant would draw one deck's recommendation on every deck. */
  mix: RecommendedMix;
  deckId: string;
  /**
   * The deck's live declaration and what its list already holds of each note-bearing kind —
   * the card note's two deck-level inputs, threaded to every tile.
   *
   * REQUIRED here for the reason `newestAsOf` below is required here: the tile requires them,
   * so leaving the boundary optional at the panel would put the hole one level up, where a
   * caller compiles and every tile draws its ordinals from zero. A wrong figure rather than a
   * missing prop, and silent.
   */
  declaredBracket: Bracket | null;
  noteCounts: NoteCounts;
  suggestions: DeckSuggestionWithFacts[];
  /**
   * The optimistic decklist, so the coverage figures move the moment a card is
   * added. Membership is not read from here: `deckOracleIds` is the committed
   * truth behind each tile's inDeck, and a tile that flipped optimistically
   * would un-flip if the server rejected the add.
   */
  deckCards: DeckDetailCard[];
  deckOracleIds: string[];
  /**
   * The commander is not a `deck_cards` row (availability-query.ts:25), so it
   * is absent from `deckOracleIds` while the availability query still counted
   * its claim. Without it, a suggested commander reads as another deck's claim.
   */
  commanderOracleId: string;
  commanderShortName: string;
  degraded: boolean;
  /** Owned by the shell: the desktop toolbar rides the tab row, outside this panel. */
  sort: SortKey;
  onSortChange: (sort: SortKey) => void;
  /**
   * The newest `as_of` in `printing_prices`; the tags' liveness comparison.
   *
   * REQUIRED, with no default. This is the BOUNDARY: `SuggestionTile` below it is
   * required, so making only the tile required left the hole one level up — a
   * caller could omit it here, compile, and render every live suggestion price as
   * `absent`. That is the same silent bare-buy failure this sweep exists to
   * prevent, reached through the parent instead of the child.
   */
  newestAsOf: Date | null;
  /** Server-built provenance, spoken in each priced tile's accessible name. */
  provenance?: ProvenanceForm | null;
  /** Opens item 1's list of a role's cards; the shell passes the setter the strip's `onSeeCards` uses. */
  onSeeCards?: (role: MixRole) => void;
  /** The New in shelf's foot (handoff C2): Suggested changes with the New in chip applied. Absent (Suggested changes v2
   *  off) draws no foot. */
  onAskNewSet?: () => void;
}

/** A suggestion the refresh dropped because it is now in the deck, with the place it held on each shelf. */
type KeptSuggestion = { suggestion: DeckSuggestionWithFacts; places: Map<ShelfKey, number> };

export function ConsiderPanel({
  mix,
  deckId, declaredBracket, noteCounts, suggestions, deckCards, deckOracleIds,
  commanderOracleId, commanderShortName, degraded,
  sort, onSortChange, newestAsOf, provenance = null, onSeeCards, onAskNewSet,
}: ConsiderPanelProps) {
  const router = useRouter();
  const inDeckIds = useMemo(() => new Set(deckOracleIds), [deckOracleIds]);
  // Distinct from `inDeckIds`, which drives each tile's "In deck" state: this
  // answers "did the excluded query drop a claim of ours", which is the only
  // thing `selfExcluded` is allowed to mean.
  const selfClaimedIds = useMemo(
    () => new Set([...deckOracleIds, commanderOracleId]),
    [deckOracleIds, commanderOracleId],
  );
  const countRoles = useRoleCounter();
  // A card the reader adds stays on its shelf, in its place, for the visit (walkthrough 8.3b). The
  // server's list leaves out every card already in the deck, so the refresh that follows an add
  // returns a list without it: the card read "added" and then vanished, and the shelf backfilled
  // from behind. A card the previous payload drew, that is in the deck now and gone from the new
  // payload, is kept with the place it held on each shelf and drawn with its "In deck" badge. It is
  // derived while rendering, from the payloads, so there is no effect; a card taken back out of the
  // deck is released, and a different deck starts clean.
  const [seen, setSeen] = useState({ deckId, suggestions });
  const [kept, setKept] = useState<KeptSuggestion[]>([]);
  if (seen.suggestions !== suggestions || seen.deckId !== deckId) {
    const sameDeck = seen.deckId === deckId;
    const now = new Set(suggestions.map((s) => s.oracleId));
    const next: KeptSuggestion[] = [];
    if (sameDeck) {
      // Where the previous payload drew each card, under the sort and deck as they stand.
      const before = new Map<string, Map<ShelfKey, number>>();
      for (const shelf of buildShelves(seen.suggestions, countRoles(deckCards), mix)) {
        sortWithin(shelf.suggestions, sort, mix, deckCards, shelf.key).forEach((s, i) => {
          const at = before.get(s.oracleId) ?? new Map<ShelfKey, number>();
          at.set(shelf.key, i);
          before.set(s.oracleId, at);
        });
      }
      for (const k of kept) {
        if (inDeckIds.has(k.suggestion.oracleId) && !now.has(k.suggestion.oracleId)) next.push(k);
      }
      for (const s of seen.suggestions) {
        if (inDeckIds.has(s.oracleId) && !now.has(s.oracleId) && !next.some((k) => k.suggestion.oracleId === s.oracleId)) {
          next.push({ suggestion: s, places: before.get(s.oracleId) ?? new Map() });
        }
      }
    }
    setSeen({ deckId, suggestions });
    setKept(next);
  }
  const keptIds = useMemo(() => new Set(kept.map((k) => k.suggestion.oracleId)), [kept]);
  const drawn = useMemo(
    () => (kept.length > 0 ? [...suggestions, ...kept.map((k) => k.suggestion)] : suggestions),
    [suggestions, kept],
  );
  const shelves = useMemo(
    () => buildShelves(drawn, countRoles(deckCards), mix).map((shelf) => {
      const live = sortWithin(shelf.suggestions.filter((s) => !keptIds.has(s.oracleId)), sort, mix, deckCards, shelf.key);
      const held = kept
        .filter((k) => shelf.suggestions.includes(k.suggestion))
        .sort((x, y) => (x.places.get(shelf.key) ?? 0) - (y.places.get(shelf.key) ?? 0));
      for (const k of held) live.splice(Math.min(k.places.get(shelf.key) ?? 0, live.length), 0, k.suggestion);
      return { ...shelf, suggestions: live };
    }),
    // `mix` is a dependency: `buildShelves` counts coverage against its targets, so a
    // refreshed mix with the same suggestions and cards would otherwise leave every shelf
    // reading against the previous commander's figures.
    [drawn, kept, keptIds, deckCards, sort, mix, countRoles],
  );
  const { isFolded, toggleFold } = useFoldedShelves(deckId);
  // A shelf at or over target starts FOLDED, the inverse of every other shelf's default, so the
  // fold store (which records folds, default open) cannot hold it: the reader's opens of met and
  // over shelves live in a second per-deck key. A role that goes over during the session therefore
  // folds on the next render only if the reader has not opened it.
  const { has: isOpened, toggle: toggleOpened } = useStoredKeys(shelfOpenedKey(deckId));

  return (
    <section
      id="panel-consider"
      aria-labelledby="consider-heading"
      // Inside the Tuning hub's tool panel (tool discovery B2), which owns the tabpanel role and the page padding. The
      // heading is the one the hub moves focus to on opening; the hub's tab row and tile already name it on screen.
      className="pt-[4px]"
    >
      <h2 id="consider-heading" tabIndex={-1} className="sr-only">
        {tuningHubCopy.tools.consider.name}
      </h2>
      {degraded && (
        <div
          className="flex items-start gap-[11px] mb-[16px] rounded-[9px] px-[15px] py-[11px] bg-[color:var(--surface-sunken)] border border-[color:var(--border)] border-l-[3px] border-l-[color:var(--warning)]"
        >
          <span
            aria-hidden
            className="text-[13px] leading-[1.3] text-[color:var(--warning)]"
          >
            ⚠
          </span>
          <p className="text-[12.5px] leading-[1.55] text-[color:var(--fg-body)]">
            <span className="font-semibold text-[color:var(--fg)]">
              {addPanelCopy.degraded.heading}
            </span>{" "}
            {addPanelCopy.degraded.body(commanderShortName)}{" "}
            {/* Inline at the end of the body, not a block button: the outage is a
                sentence, and the way out of it belongs in that sentence. */}
            <button
              type="button"
              onClick={() => router.refresh()}
              className="p-0 text-[12.5px] underline border-none bg-transparent cursor-pointer text-accent-text hover:text-accent-hover transition-colors"
            >
              {addPanelCopy.degraded.retry}
            </button>
          </p>
        </div>
      )}

      {shelves.length === 0 ? (
        <div
          className="flex flex-col items-center justify-center text-center px-[30px] py-[28px]"
          style={{
            background:
              "radial-gradient(320px 180px at 50% 70%, color-mix(in oklab, var(--accent) 6%, transparent), transparent 70%)",
          }}
        >
          <CardFan />
          <h3
            className="font-display font-semibold text-[18px] mb-[10px]"
            style={{ color: "var(--fg)" }}
          >
            {addPanelCopy.considerEmpty.heading}
          </h3>
          <p
            className="mx-auto max-w-[420px] text-[13.5px] leading-[1.6]"
            style={{ color: "var(--fg-body)" }}
          >
            {addPanelCopy.considerEmpty.body(commanderShortName)}
          </p>
          {/* Secondary, per the §404 CTA contract: running out of suggestions is
              a compliment, not a task the deck is waiting on. */}
          <GhostButton
            href="/collection"
            className="mt-[22px] rounded-[8px] px-[20px] py-[11px] text-[14px]"
          >
            {addPanelCopy.considerEmpty.cta}
          </GhostButton>
        </div>
      ) : (
        <>
          {/* Phone only: at desktop width the same toolbar rides the Tuning hub's
              tab row, at its right end (tool discovery READINESS G5). */}
          <div className="flex md:hidden items-center justify-between gap-[12px] mb-[14px]">
            <ConsiderToolbar
              sort={sort}
              onSortChange={onSortChange}
              ownedCount={suggestions.filter((s) => s.owned).length}
              unownedCount={suggestions.filter((s) => !s.owned).length}
              degraded={degraded}
            />
          </div>

          {/* THE KEY, once for the panel rather than once per shelf: the marks are one vocabulary and a
              reader learns it once. A box ABOVE the shelves (Hugh 2026-11-27): met before the first glyph, on a page too long to scroll to a foot.

              Unconditional, unlike the decklist's: a shelf is a WINDOW capped at `SHELF_CAP`
              behind a `Show all`, so "no Game Changer on this screen" is not "none among the
              candidates". See `AddSurfaceMarkKey`. */}
          <div className={`${KEY_BOX} mb-[14px]`}>
            <AddSurfaceMarkKey />
            <p className="m-0 font-mono text-[11px] text-[color:var(--fg-faint)]">{addPanelCopy.consider.keyAdd}</p>
            <p className="m-0 font-mono text-[11px] text-[color:var(--fg-faint)]">{addPanelCopy.consider.keyFolded}</p>
          </div>

          {shelves.map((shelf, i) => (
            <ShelfSection
              // Keyed on deckId too, not just the shelf key: `BuilderShell` is
              // retained across a deck-to-deck navigation (the same component
              // instance re-renders with a new `deck` prop rather than
              // unmounting), so a `ShelfSection` for the same role would
              // otherwise carry deck A's `expanded` state — a local "Show
              // all" that is never persisted — straight into deck B's shelf
              // of the same key (Copilot round 3, medium "previously
              // missed"). The deckId in the key forces a fresh mount, which
              // resets every bit of this component's local state at once
              // rather than tracking one more "did this prop change" case.
              key={`${deckId}-${shelf.key}`}
              first={i === 0}
              shelf={shelf}
              deckId={deckId}
              declaredBracket={declaredBracket}
              noteCounts={noteCounts}
              inDeckIds={inDeckIds}
              selfClaimedIds={selfClaimedIds}
              commanderShortName={commanderShortName}
              newestAsOf={newestAsOf}
              provenance={provenance}
              folded={metOrOver(shelf) ? !isOpened(shelf.key) : isFolded(shelf.key)}
              onToggleFold={() => {
                // The two stores answer for one shelf at different times (a role can go short, met, short), so a toggle
                // writes both: the newest press governs whichever store is read next.
                const opening = metOrOver(shelf) ? !isOpened(shelf.key) : isFolded(shelf.key);
                if (opening) {
                  if (isFolded(shelf.key)) toggleFold(shelf.key);
                  if (!isOpened(shelf.key)) toggleOpened(shelf.key);
                } else {
                  if (!isFolded(shelf.key)) toggleFold(shelf.key);
                  if (isOpened(shelf.key)) toggleOpened(shelf.key);
                }
              }}
              onSeeCards={onSeeCards}
              onAskNewSet={shelf.key === "newset" ? onAskNewSet : undefined}
            />
          ))}
        </>
      )}
    </section>
  );
}
