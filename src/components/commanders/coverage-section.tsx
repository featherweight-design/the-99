"use client";
// CoverageSection — Role Coverage panel for the commander detail page (#131).
// Composes CoverageChip, CoverageRow, CoverageDisclosure from Task 6.
// One section owns the heading, sub-caption, note, retry, and all four role panels.

import { captureClientError } from "../../lib/sentry/capture-client";
import type { RoleBasis } from "../../lib/profile/build";
import { useState, useTransition, useId, type JSX } from "react";
import { useDiscardedScroll } from "../ui/scroll-reset";
import { useRouter } from "next/navigation";
import { CoverageChip, CoverageRow, CoverageDisclosure, COVERAGE_CAP, COVERAGE_EXPANDED_CAP } from "./coverage-chip";
import { explainedCopy, ROLE_SUBJECTS } from "../../lib/copy/commander-explained";
import { OwnershipDot } from "../ui/ownership-dot";
import { KEY_BOX, MarkKey } from "../decks/mark-key";
import { DeckBox, DeckBoxBand } from "../decks/deck-box";
import { OrderMenu } from "../decks/deck-sort-menu";
import { refreshCopy } from "../../lib/copy/refresh";
import { drawsMarker } from "../../lib/decks/availability";
import {
  COVERAGE_SORT_LABELS,
  sortRoleCards,
  type CoverageSortKey,
} from "./coverage-sort";
import { recommendationsCopy } from "../../lib/copy/recommendations";
import type { ProfileRoleTargets } from "../../lib/profile/types";
import { HoverPreviewProvider } from "../decks/hover-preview";
import { roleAnchorId, ROLE_ANCHOR_SCROLL_MARGIN } from "./role-anchor";
import { wholeTarget, type RoleCard, type RoleName } from "../../lib/recs/score";

type RoleOrder = readonly RoleName[];
const ROLE_ORDER: RoleOrder = ["ramp", "draw", "removal", "wipes"] as const;

// ── The dot key ────────────────────────────────────────────────────────────────

/**
 * The chips a panel draws: the capped slice, or the expanded slice once its role is open. The section's key reads
 * the same slice, so a dash drawn by an expanded chip is keyed whichever panel opened it.
 */
function visibleCards(cards: RoleCard[], expanded: boolean, isDesktop: boolean): RoleCard[] {
  return cards.slice(0, expanded ? COVERAGE_EXPANDED_CAP : COVERAGE_CAP[isDesktop ? "desktop" : "phone"]);
}

/**
 * The key for the chip dots, drawn once above all four panels rather than as a
 * footnote under each.
 *
 * It reads every card in every role, not the chips a cap happens to be showing:
 * expanding a panel must not make a key appear, and a reader who scrolls past
 * one marked chip in the fourth panel needs the key that was above the first.
 *
 * The dot entry is unconditional (every panel holding a card draws that dot,
 * because Role Coverage is built from the owned pool): `keyFree` while no marker
 * is on screen, `keyOwned` once one is. The dash entry draws only when a chip the
 * panels are actually showing carries `—`, so it reads the same slice the panels
 * draw (`visibleCards`), not the capped one.
 */
function DotKey({
  roleCards,
  markerElsewhere,
  isDesktop,
  dash,
}: {
  roleCards: Record<RoleName, RoleCard[]>;
  /**
   * Whether a marker is on screen OUTSIDE these four panels.
   *
   * THE INVARIANT IS THE SENTENCE, not the count: *no key asserts availability
   * while a marker is on screen.* `keyFree` says "owned and available", which
   * is a claim about the COMMANDER rather than about the list beneath the key —
   * and a page-level claim cannot be computed from a panel-level input.
   *
   * This read four panels when four panels were the whole surface. The synergy
   * panel made that definition stale: a commander whose only marked card was a
   * synergy row printed "owned and available" here while a marker sat on screen
   * below, and the synergy panel's own key said "owned" for the same dot.
   *
   * ONLY the outside half is passed in. The role panels' own half is computed
   * here, from the CURRENT cards — because a successful degraded-retry replaces
   * them, and a prop derived from the page's initial set would then show a
   * marker while the key still read `keyFree`. `router.refresh()` is
   * asynchronous, so the retried cards render before any new prop could arrive.
   *
   * The next panel to draw markers adds itself to the page's expression rather
   * than reopening this ruling.
   */
  markerElsewhere: boolean;
  isDesktop: boolean;
  /** A visible chip draws `—` (no EDHREC figure): the key's second entry. */
  dash: boolean;
}): JSX.Element | null {
  const all = ROLE_ORDER.flatMap((role) => roleCards[role]);
  if (all.length === 0) return null;
  // The invariant, assembled: no key asserts availability while a marker is on
  // screen — here or anywhere else.
  const markerOnPage = markerElsewhere || all.some(drawsMarker);

  // The house key box on Collection's grid (keys addendum, remaining surfaces B): the dot's one entry, and the chips'
  // `—` once for the section while a panel's visible chips draw one (it was a line under each such panel).
  return (
    <div className={KEY_BOX}>
      <MarkKey
        phoneColumns={3}
        regionAria={recommendationsCopy.coverage.keyAria}
        marks={[
          { id: "dot", sample: <OwnershipDot owned size={6} className="block" />, word: markerOnPage ? recommendationsCopy.coverage.keyOwned : recommendationsCopy.coverage.keyFree },
          ...(dash ? [{ id: "dash", sample: <span className="text-[color:var(--fg-body)]">—</span>, word: isDesktop ? recommendationsCopy.coverage.keyNoFigure : recommendationsCopy.coverage.keyNoFigureMobile }] : []),
        ]}
      />
    </div>
  );
}

// ── One role panel ─────────────────────────────────────────────────────────────

/**
 * A role group's head: its name, what the reader owns, and that count against the role's
 * baseline. One component for both panels, so the About page's role-coverage figure can mount
 * the page's own rather than a stand-in. At phone width the gap clause takes its own line,
 * because a role name, a count and a full sentence do not fit on one.
 */
export function RoleGroupHeader({
  layout,
  role,
  count,
  targets,
  listId,
}: {
  layout: "desktop" | "phone";
  role: RoleName;
  count: number;
  /** The commander's role targets and where they came from — the ones its fit score used. */
  targets: ProfileRoleTargets;
  listId: string;
}): JSX.Element {
  const gap = recommendationsCopy.coverage.gap(
    count,
    wholeTarget(targets.targets[role]),
    targets.of !== "flat",
  );
  // The Your deck group head (DecklistGroupHeader's diamond): the accent diamond, the display name, the mono count in
  // --accent-text (commander page R1, K4). The role's count is what the reader owns.
  const name = (
    <h3 id={`${listId}-name`} className="m-0 flex items-center gap-[9px] font-display text-[15px] font-semibold leading-[1.2] text-[color:var(--fg)] md:text-[16px]">
      <span aria-hidden className="text-[8px] leading-none text-[color:var(--accent-text)]">◆</span>
      {ROLE_SUBJECTS[role]}
    </h3>
  );
  if (layout === "desktop") {
    return (
      <div className="flex items-center gap-[10px]" style={{ padding: "18px 0 10px" }}>
        {name}
        <span className="font-mono text-[11px] text-[color:var(--accent-text)]">
          {recommendationsCopy.coverage.owned(count)}
        </span>
        <span data-role-gap={role} data-owned={count} className="font-mono" style={{ fontSize: 11, color: "var(--fg-faint)", marginLeft: "auto" }}>
          {gap}
        </span>
      </div>
    );
  }
  return (
    <>
      <div className="flex items-center gap-[9px]" style={{ paddingTop: 18 }}>
        {name}
        <span className="font-mono text-[10.5px] text-[color:var(--accent-text)]">
          {recommendationsCopy.coverage.owned(count)}
        </span>
      </div>
      <p data-role-gap={role} data-owned={count} className="font-mono m-0" style={{ fontSize: 10.5, color: "var(--fg-faint)", margin: "3px 0 10px 17px" }}>
        {gap}
      </p>
    </>
  );
}

function RolePanelDesktop({
  role,
  cards,
  count,
  targets,
  showFigures,
  expanded,
  onToggle,
  listId,
}: {
  role: RoleName;
  cards: RoleCard[];
  count: number;
  targets: ProfileRoleTargets;
  showFigures: boolean;
  expanded: boolean;
  onToggle: () => void;
  listId: string;
}): JSX.Element {
  const cap = COVERAGE_CAP.desktop;
  const siblingIds = cards.map((c) => c.oracleId);
  const siblings = cards.map((c) => ({ oracleId: c.oracleId, name: c.printedName ?? c.name, imageUri: c.imageUri ?? null }));
  // The open list is a 320px scroll box, and closing it writes nothing to
  // `scrollTop` — so a role scrolled to its foot and closed reopened at its foot,
  // measured at offset 1752 either side of a close.
  //
  // Keyed on WHICH CARDS ARE IN THE BOX, as a string rather than as the array. An
  // offset means nothing once the rows under it have changed, and the rows change
  // two ways: the reader re-sorts, and the degraded RETRY replaces `roleCards`
  // wholesale with a set carrying figures — that second one moves neither
  // `expanded` nor the sort, so a list open at its foot kept an offset into rows
  // that no longer exist, possibly past the new end.
  //
  // The array itself cannot be the dependency. `sortRoleCards` returns a fresh one
  // for every order but the default, so an array never compares equal and the
  // effect fires on every render — which would drag a reader back to the top of
  // the list they were reading the moment any sibling role was toggled. The joined
  // ids compare by value: same cards in the same order, same string, no reset. It
  // subsumes the sort key, which reaches this only through the order it puts the
  // ids in.
  const listRef = useDiscardedScroll<HTMLUListElement>([expanded, siblingIds.join()]);
  const visible = visibleCards(cards, expanded, true);
  const hiddenCount = cards.length - cap; // > 0 means disclosure needed
  const beyondExpanded = cards.length > COVERAGE_EXPANDED_CAP
    ? cards.length - COVERAGE_EXPANDED_CAP
    : 0;

  return (
    <section
      id={roleAnchorId("desktop", role)}
      aria-labelledby={`${listId}-name`}
      className="border-t border-t-[color:var(--border)] first:border-t-0 target:outline target:outline-1 target:outline-[color:var(--accent-dim)]"
      style={{ scrollMarginTop: ROLE_ANCHOR_SCROLL_MARGIN }}
    >
      {/* Header row */}
      <RoleGroupHeader layout="desktop" role={role} count={count} targets={targets} listId={listId} />

      {/* Card chips */}
      {cards.length === 0 ? (
        <span id={listId} className="font-mono" style={{ fontSize: 11, color: "var(--fg-locked)" }}>
          {recommendationsCopy.coverage.emptyPool(recommendationsCopy.coverage.roleNoun[role])}
        </span>
      ) : (
        <>
          <ul
            ref={listRef}
            id={listId}
            className="flex flex-wrap gap-[7px] list-none m-0 p-0"
            style={expanded ? { maxHeight: 320, overflowY: "auto" } : undefined}
          >
            {visible.map((c) => (
              <li key={c.oracleId} className="contents">
                <CoverageChip card={c} siblings={siblings} showFigures={showFigures} />
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap items-center gap-[7px] mt-[7px] empty:mt-0">
            {/* Beyond expansion cap: inert text, no hit box */}
            {expanded && beyondExpanded > 0 && (
              <span className="font-mono text-[11px] text-fg-faint self-center">
                {recommendationsCopy.coverage.beyondCap(String(beyondExpanded))}
              </span>
            )}
            {/* Disclosure chip — only when cards exceed the cap */}
            {hiddenCount > 0 && (
              <CoverageDisclosure
                width="desktop"
                total={cards.length}
                role={recommendationsCopy.coverage.roleNoun[role]}
                expanded={expanded}
                controls={listId}
                onToggle={onToggle}
              />
            )}
          </div>
        </>
      )}
    </section>
  );
}

function RolePanelPhone({
  role,
  cards,
  count,
  targets,
  showFigures,
  expanded,
  onToggle,
  listId,
}: {
  role: RoleName;
  cards: RoleCard[];
  count: number;
  targets: ProfileRoleTargets;
  showFigures: boolean;
  expanded: boolean;
  onToggle: () => void;
  listId: string;
}): JSX.Element {
  const cap = COVERAGE_CAP.phone;
  const siblingIds = cards.map((c) => c.oracleId);
  const siblings = cards.map((c) => ({ oracleId: c.oracleId, name: c.printedName ?? c.name, imageUri: c.imageUri ?? null }));
  // The open list is a 320px scroll box, and closing it writes nothing to
  // `scrollTop` — so a role scrolled to its foot and closed reopened at its foot,
  // measured at offset 1752 either side of a close.
  //
  // Keyed on WHICH CARDS ARE IN THE BOX, as a string rather than as the array. An
  // offset means nothing once the rows under it have changed, and the rows change
  // two ways: the reader re-sorts, and the degraded RETRY replaces `roleCards`
  // wholesale with a set carrying figures — that second one moves neither
  // `expanded` nor the sort, so a list open at its foot kept an offset into rows
  // that no longer exist, possibly past the new end.
  //
  // The array itself cannot be the dependency. `sortRoleCards` returns a fresh one
  // for every order but the default, so an array never compares equal and the
  // effect fires on every render — which would drag a reader back to the top of
  // the list they were reading the moment any sibling role was toggled. The joined
  // ids compare by value: same cards in the same order, same string, no reset. It
  // subsumes the sort key, which reaches this only through the order it puts the
  // ids in.
  const listRef = useDiscardedScroll<HTMLUListElement>([expanded, siblingIds.join()]);
  const visible = visibleCards(cards, expanded, false);
  const hiddenCount = cards.length - cap;
  const beyondExpanded = cards.length > COVERAGE_EXPANDED_CAP
    ? cards.length - COVERAGE_EXPANDED_CAP
    : 0;

  return (
    <section
      id={roleAnchorId("phone", role)}
      aria-labelledby={`${listId}-name`}
      className="border-t border-t-[color:var(--border)] first:border-t-0 target:outline target:outline-1 target:outline-[color:var(--accent-dim)]"
      style={{ scrollMarginTop: ROLE_ANCHOR_SCROLL_MARGIN }}
    >
      {/* Header — the gap clause takes its own line here, because at phone width
          a role name, a count and a full sentence do not fit on one. */}
      <RoleGroupHeader layout="phone" role={role} count={count} targets={targets} listId={listId} />

      {/* Rows */}
      <div
        className="flex flex-col gap-[8px]"
      >
        {cards.length === 0 ? (
          <span id={listId} className="font-mono" style={{ fontSize: 11, color: "var(--fg-locked)" }}>
            {recommendationsCopy.coverage.emptyPool(recommendationsCopy.coverage.roleNoun[role])}
          </span>
        ) : (
          <>
            <ul
              ref={listRef}
              id={listId}
              className="flex flex-col gap-[8px] list-none m-0 p-0"
              style={expanded ? { maxHeight: 320, overflowY: "auto" } : undefined}
            >
              {visible.map((c) => (
                <li key={c.oracleId}>
                  <CoverageRow card={c} siblings={siblings} showFigures={showFigures} />
                </li>
              ))}
            </ul>
            {expanded && beyondExpanded > 0 && (
              <span className="font-mono text-[12px] text-fg-faint text-center py-[10px]">
                {recommendationsCopy.coverage.beyondCap(String(beyondExpanded))}
              </span>
            )}
            {hiddenCount > 0 && (
              <CoverageDisclosure
                width="phone"
                total={cards.length}
                role={recommendationsCopy.coverage.roleNoun[role]}
                expanded={expanded}
                controls={listId}
                onToggle={onToggle}
              />
            )}
          </>
        )}
      </div>
    </section>
  );
}

// ── Main export ────────────────────────────────────────────────────────────────

export type CoverageSectionProps = {
  width: "desktop" | "phone";
  slug: string;
  roleCards: Record<RoleName, RoleCard[]>;
  roleCounts: Record<RoleName, number>;
  /** The role targets the commander's fit score was graded against. Each group head reads them. */
  roleTargets: ProfileRoleTargets;
  synergyState: "ok" | "absent" | "degraded";
  /**
   * Whether a marker is on screen outside the role panels — see `DotKey`.
   *
   * REQUIRED, with no default: the key it feeds makes a claim about the
   * commander, and a default would let a caller quietly assert availability it
   * had not checked.
   */
  markerElsewhere: boolean;
  /**
   * The mode the page is drawing, handed to the retry so a successful one scores
   * against the same pool. Without it a free-mode retry silently returned the
   * all-owned panel while the URL still said free.
   */
  avail: "all" | "free";
  /**
   * The role basis the page's score was counted by (`CommanderDetailScore.roleBasis`), handed to the
   * retry so its role cards are counted the way the counts beside them were, whatever the switch
   * reads by the time the reader presses (admin PR 6d-2).
   */
  roleBasis: RoleBasis;
  /** Injected by the page — server action that re-resolves EDHREC.
      Passed explicitly so tests can mock it without a server-action import. */
  retryCoverageFigures: (
    slug: string,
    avail: "all" | "free",
    roleBasis: RoleBasis,
  ) => Promise<Record<RoleName, RoleCard[]> | null>;
};

export function CoverageSection({
  width,
  slug,
  roleCards: initialRoleCards,
  roleCounts,
  roleTargets,
  synergyState,
  markerElsewhere,
  avail,
  roleBasis,
  retryCoverageFigures,
}: CoverageSectionProps): JSX.Element {
  const router = useRouter();
  const [roleCards, setRoleCards] = useState<Record<RoleName, RoleCard[]>>(initialRoleCards);
  const [retrying, startRetry] = useTransition();
  const [expandedRoles, setExpandedRoles] = useState<Set<RoleName>>(new Set());

  // After a successful retry the section shows figures — treat as ok
  const [hasRetryData, setHasRetryData] = useState(false);
  const effectiveSynergyState =
    hasRetryData ? "ok" : synergyState;

  // "ok" means EDHREC answered with a card list, not that the list came with
  // numbers: inclusion figures arrive in a separate map and can be absent from a
  // payload that still names cards. The sub-caption promises figures and the
  // chips would draw a dash apiece, so the flag has to read the figures.
  const hasAnyFigure = Object.values(roleCards).some((cs) =>
    cs.some((c) => Number.isFinite(c.inclusionPct)),
  );
  const showFigures = effectiveSynergyState === "ok" && hasAnyFigure;

  // The note explains why the figures are missing, so a payload that names
  // cards but carries no numbers earns it too: that reads as "ok" and still
  // leaves the section without a percentage anywhere. A section with no cards
  // at all is exempt — there is nothing there a figure could have ranked.
  // Degraded has its own note and its own retry.
  const hasAnyCard = Object.values(roleCards).some((cs) => cs.length > 0);
  const showAbsentNote =
    effectiveSynergyState === "absent" ||
    (effectiveSynergyState === "ok" && hasAnyCard && !hasAnyFigure);

  // Sub-caption: with figures when ok, without otherwise
  const subcaption = showFigures
    ? recommendationsCopy.coverage.subcaption
    : recommendationsCopy.coverage.subcaptionNoFigures;

  const baseId = useId();
  const listId = (role: RoleName) => `${baseId}-${role}-list`;

  // Local to the visit and never mirrored into the URL: the sort is a way of
  // reading the four panels, not a thing to link someone to.
  const [sort, setSort] = useState<CoverageSortKey>("played");
  // Empty until the reader sorts, so the region says nothing on arrival.
  const [announcement, setAnnouncement] = useState("");

  function chooseSort(next: CoverageSortKey) {
    setSort(next);
    setAnnouncement(explainedCopy.coverageSort.announce(COVERAGE_SORT_LABELS[next]));
  }

  function toggleRole(role: RoleName) {
    setExpandedRoles((prev) => {
      const next = new Set(prev);
      if (next.has(role)) {
        next.delete(role);
      } else {
        next.add(role);
      }
      return next;
    });
  }

  function handleRetry() {
    startRetry(async () => {
      try {
        const result = await retryCoverageFigures(slug, avail, roleBasis);
        if (result !== null) {
          setRoleCards(result);
          setHasRetryData(true);
          // The section owns its own figures, but not the rest of the page. A
          // recovered EDHREC read also moves the score, the denominator, the
          // legend and the hero note, all of which are server-rendered from the
          // same compute this retry just repeated. Without the refresh the page
          // shows recovered chips beside a degraded headline.
          router.refresh();
        }
        // On null: note stays, button re-enables (transition ends)
      } catch (e) {
        captureClientError("commanders.coverage-retry", e);
        // A rejected action is the same outcome as a null one — no figures.
        // Swallowing it keeps the degraded note and the Retry button on screen;
        // letting it escape the transition would reach an error boundary and
        // take the whole commander page down over a retry that can be retried.
      }
    });
  }

  const isDesktop = width === "desktop";
  // The box's count: each owned card once, however many roles it fills (a card can be ramp and draw). Summing
  // `roleCounts` counted such a card once per role. The role lists hold every card, so their ids are the count;
  // with no lists to read, the sum is all there is.
  const listedIds = new Set(ROLE_ORDER.flatMap((role) => roleCards[role].map((card) => card.oracleId)));
  const ownedInRoles = listedIds.size > 0 ? listedIds.size : ROLE_ORDER.reduce((n, role) => n + roleCounts[role], 0);
  const sortMenu = (
          <OrderMenu<CoverageSortKey>
            value={sort}
            order={["played", "availability"]}
            labels={COVERAGE_SORT_LABELS}
            triggerLabel={refreshCopy.decks.sort}
            heading={explainedCopy.coverageSort.triggerAria}
            onChange={chooseSort}
            pill={{
              trigger:
                "inline-flex min-h-[44px] md:min-h-[32px] cursor-pointer items-center gap-[8px] rounded-[8px] border border-solid border-[color:var(--border-strong)] bg-[color:var(--elevated)] px-[11px] font-sans text-[13px] font-medium text-[color:var(--fg)]",
              menu: isDesktop ? "right-0" : "left-0",
            }}
          />
  );

  return (
    <HoverPreviewProvider>
    <DeckBox className="!mt-0">
      {/* The box head (commander page R1, K4): the title, the owned count, and the app's order menu as a labelled pill
          (`Sort · Most played ▾`, Decks › Stats and Consider draw the same) at every width. */}
      <DeckBoxBand
        title={recommendationsCopy.coverage.title}
        count={recommendationsCopy.coverage.count(ownedInRoles)}
        aside={isDesktop ? sortMenu : undefined}
      />
      <div className="px-[14px] pb-[16px] pt-[14px] md:px-[16px]">
      {!isDesktop && <div className="mb-[12px]">{sortMenu}</div>}
      <p className="m-0 font-mono" style={{ fontSize: 11.5, color: "var(--fg-faint)", marginBottom: 10 }}>
        {subcaption}
      </p>
      <DotKey roleCards={roleCards} markerElsewhere={markerElsewhere} isDesktop={isDesktop} dash={showFigures && ROLE_ORDER.some((role) => visibleCards(sortRoleCards(roleCards[role], sort), expandedRoles.has(role), isDesktop).some((c) => !Number.isFinite(c.inclusionPct)))} />
      {/* This section's own live region. There is no shared one on this page,
          and the synergy panel's belongs to its pick state. */}
      <p aria-live="polite" className="sr-only">
        {announcement}
      </p>

      {/* Section-level note — absent or degraded */}
      {showAbsentNote && (
        <div
          data-absent
          data-testid="coverage-note"
          className="flex items-start gap-[10px] rounded-[8px]"
          style={{
            background: "var(--elevated-hover)",
            border: "1px solid var(--border-strong)",
            // 2px, where degraded's is 3px: the weight of the rule is the only
            // thing separating a permanent absence from an outage at a glance.
            borderLeft: "2px solid var(--fg-faint)",
            padding: isDesktop ? "9px 13px" : "9px 12px",
            marginTop: isDesktop ? 14 : undefined,
            marginBottom: isDesktop ? undefined : 14,
            maxWidth: isDesktop ? 640 : undefined,
          }}
        >
          <span aria-hidden style={{ fontSize: isDesktop ? 13 : 12, color: "var(--fg-faint)" }}>
            ⚠
          </span>
          <div>
            <strong className="font-sans" style={{ fontSize: 13, color: "var(--fg-body)", fontWeight: 600 }}>
              {recommendationsCopy.coverage.absentHeading}
            </strong>
            <span style={{ fontSize: isDesktop ? 12.5 : 12, color: "var(--fg-muted)", lineHeight: 1.45 }}>
              {" — "}
              {isDesktop
                ? recommendationsCopy.coverage.absentBody
                : recommendationsCopy.coverage.absentBodyMobile}
            </span>
          </div>
        </div>
      )}

      {effectiveSynergyState === "degraded" && (
        <div
          data-degraded
          data-testid="coverage-note"
          className={isDesktop ? "rounded-[9px]" : "rounded-[8px]"}
          style={{
            background: "var(--surface-sunken)",
            border: "1px solid var(--border)",
            borderLeft: "3px solid var(--warning)",
            padding: isDesktop ? "11px 15px" : "10px 12px",
            marginTop: 14,
            maxWidth: isDesktop ? 700 : undefined,
          }}
        >
          {isDesktop ? (
            // Desktop: note text + retry inline
            <div className="flex items-center gap-[12px]">
              <div style={{ flex: 1 }}>
                <strong className="font-sans" style={{ fontSize: 13, color: "var(--fg-body)", fontWeight: 600 }}>
                  {recommendationsCopy.coverage.degradedHeading}
                </strong>
                <span style={{ fontSize: 12.5, color: "var(--fg-muted)", lineHeight: 1.45 }}>
                  {" — "}
                  {recommendationsCopy.coverage.degradedBody}
                </span>
              </div>
              <button
                type="button"
                onClick={handleRetry}
                disabled={retrying}
                aria-busy={retrying}
                aria-label={recommendationsCopy.coverage.degradedRetryAria}
                className="bg-transparent border-0 p-0 font-semibold text-accent-text shrink-0"
                style={{
                  fontSize: 12.5,
                  borderBottom: "1px solid var(--accent-shadow)",
                  cursor: retrying ? "default" : "pointer",
                  opacity: retrying ? 0.55 : undefined,
                }}
              >
                {recommendationsCopy.coverage.degradedRetry}
              </button>
            </div>
          ) : (
            // Phone: note, then retry on its own 44px line below
            <>
              <div>
                <strong className="font-sans" style={{ fontSize: 13, color: "var(--fg-body)", fontWeight: 600 }}>
                  {recommendationsCopy.coverage.degradedHeading}
                </strong>
                <span style={{ fontSize: 12.5, color: "var(--fg-muted)", lineHeight: 1.45 }}>
                  {" — "}
                  {recommendationsCopy.coverage.degradedBody}
                </span>
              </div>
              <button
                type="button"
                onClick={handleRetry}
                disabled={retrying}
                aria-busy={retrying}
                aria-label={recommendationsCopy.coverage.degradedRetryAria}
                className="bg-transparent border-0 flex items-center font-semibold text-accent-text"
                style={{
                  fontSize: 13,
                  borderBottom: "1px solid var(--accent-shadow)",
                  cursor: retrying ? "default" : "pointer",
                  opacity: retrying ? 0.55 : undefined,
                  minHeight: 44,
                  marginTop: 2,
                  paddingLeft: 20,
                }}
              >
                {recommendationsCopy.coverage.degradedRetry}
              </button>
            </>
          )}
        </div>
      )}

      {/* Role panels */}
      <div className="flex flex-col mt-[2px]">
        {ROLE_ORDER.map((role) => {
          const expanded = expandedRoles.has(role);
          // Sorted before the panel, so the cap slices the order on screen
          // rather than the order that arrived. `roleCounts` is untouched: the
          // count beside a panel is how many cards the role has, and reordering
          // a list does not change that.
          const cards = sortRoleCards(roleCards[role], sort);
          return isDesktop ? (
            <RolePanelDesktop
              key={role}
              role={role}
              cards={cards}
              count={roleCounts[role]}
              targets={roleTargets}
              showFigures={showFigures}
              expanded={expanded}
              onToggle={() => toggleRole(role)}
              listId={listId(role)}
            />
          ) : (
            <RolePanelPhone
              key={role}
              role={role}
              cards={cards}
              count={roleCounts[role]}
              targets={roleTargets}
              showFigures={showFigures}
              expanded={expanded}
              onToggle={() => toggleRole(role)}
              listId={listId(role)}
            />
          );
        })}
      </div>
      </div>
    </DeckBox>
    </HoverPreviewProvider>
  );
}
