"use client";

// The to-do card (handoff `deck_messages`, `To-do Card.dc.html` and the left column of
// `Next Steps.dc.html`): everything the deck is waiting on, one row each, one press each. Which
// rows, their order and the next step are `deckTodo`'s; this file only draws them.
//
// One mount for both widths. The row stacks its label, title and body at 390 and runs them on one
// baseline from md; the press is 96px at 390 and 132px from md, and on the phone its hit area is
// stretched over the whole row by a pseudo-element, so there is still one control per row.

import { captureClientError } from "../../lib/sentry/capture-client";
import Link from "next/link";
import { Fragment, type ReactNode, type Ref, useEffect, useRef, useState, useTransition } from "react";
import { fillDeck, pullCardsFromDeck } from "../../app/decks/actions";
import { availabilityCopy } from "../../lib/copy/availability";
import { deckImportCopy } from "../../lib/copy/deck-import";
import { deckVersioningCopy } from "../../lib/copy/deck-versioning";
import { guidedBannerCopy, overCopy, overWord } from "../../lib/copy/decks-builder";
import { momentsCopy } from "../../lib/copy/moments";
import { recommendationsCopy } from "../../lib/copy/recommendations";
import { tuningHubShortcutsCopy } from "../../lib/copy/tuning-hub-shortcuts";
import type { Todo, TodoRow as TodoRowFact } from "../../lib/decks/todo";
import { changeCount, type DraftState } from "../../lib/decks/draft-shape";
import { useChangeCommander } from "./change-commander-context";
import { AvailabilityGlyph } from "../ui/availability-marker";
import { BusyEdge, waiting } from "../ui/pending-mark";
import { MutationError } from "../ui/mutation-error";
import type { PulledCard } from "../../lib/decks/pull-many";
import { useMomentAnchor } from "../moments/moments-provider";
import { footHasSegments, TodoFoot, type TodoFootFacts } from "./todo-foot";
import { TargetBox } from "../discovery/targets-provider";
import type { TargetId } from "../../lib/discovery/targets";

const copy = deckVersioningCopy.todoCard;

export interface TodoCardProps {
  todo: Todo;
  deckName: string;
  /** Draws one row, by kind. Every kind the caller feeds `deckTodo` must be drawn here: the head counts the rule's rows. */
  renderRow: (row: TodoRowFact) => ReactNode;
  /** The status line under the rows. With no rows it stands alone as the quiet strip. */
  foot?: TodoFootFacts;
  /** A tour's target on the card (the deck tour's next step). Never on the quiet strip, which has no next step. */
  target?: TargetId;
}

const NO_FOOT: TodoFootFacts = { version: null, proxies: 0, provenance: null, otherDrafts: null, nearCombos: null, tokens: null };

export function TodoCard({ todo, deckName, renderRow, foot = NO_FOOT, target }: TodoCardProps) {
  const quiet = todo.rows.length === 0;
  if (quiet && !footHasSegments(foot, true)) return null;
  const eyebrow = todo.firstRun ? guidedBannerCopy.head : copy.head(deckName, todo.word);
  // ONE section in both forms, so the foot keeps an open disclosure when the last row leaves: a
  // different element would remount it. Quiet, it is R1's full-bleed strip (`.sl`), not a card.
  return (
    <section
      aria-label={quiet ? undefined : eyebrow}
      data-todo-card={quiet ? undefined : ""}
      className={
        quiet
          ? "bg-[color:var(--surface-rail)] [border-bottom:1px_solid_var(--border)]"
          : `${target ? "relative " : ""}mx-[14px] my-[14px] md:mx-[26px] md:my-[18px] overflow-hidden rounded-[12px] ` +
            "bg-[color:var(--surface-rail)] [border:1px_solid_var(--border-strong)]"
      }
    >
      {!quiet && target && <TargetBox id={target} />}
      {!quiet && (
        <div className="flex items-center gap-[10px] px-[14px] pt-[12px] pb-[10px]">
          <span className="min-w-0 truncate font-mono uppercase leading-normal text-[9.5px] tracking-[0.14em] text-[color:var(--fg-faint)]">
            {eyebrow}
          </span>
          <span className="ml-auto flex-none font-mono leading-normal text-[11px] text-[color:var(--fg-muted)]">
            {copy.count(todo.rows.length)}
          </span>
        </div>
      )}
      {todo.rows.map((row) => (
        // The last N and ran out are ONE slot, keyed as one, so a pool emptying under an open
        // list re-draws the row rather than remounting it and tearing the selection down.
        <Fragment key={row.kind === "ranOut" ? "lastN" : row.kind}>{renderRow(row)}</Fragment>
      ))}
      <TodoFoot facts={foot} quiet={quiet} />
    </section>
  );
}

export interface TodoRowProps {
  /** Warnings draw a danger mark and an over-colored title; actions an accent mark. */
  tone: "warning" | "action";
  mark: ReactNode;
  title: ReactNode;
  body: ReactNode;
  /** The next step: the label, the tint, the inset edge and the only filled press. */
  next: boolean;
  /** Absent: the row states its fact and offers nothing (the over row with Proposed cuts' switch off). */
  press?: {
    /** The short verb drawn on the press. */
    label: string;
    /** The full shipped string, as the press's accessible name. */
    name: string;
    /** A button's action, or `href` for a press that navigates (pending's Review). */
    onPress?: () => void;
    href?: string;
    disabled?: boolean;
    /** A press that opens something in the card (the last N's list) is a disclosure. */
    expanded?: boolean;
    controls?: string;
    describedBy?: string;
    /** The press is waiting on its write (pending pattern K2): it keeps its look, takes `aria-busy` and
     *  `aria-disabled` (never native `disabled`) and draws the busy edge. */
    busy?: boolean;
  };
  /** A refusal of the row's own press, as a line under the row's words (W3). */
  error?: string | null;
  /** The press's element, for a caller that moves focus to it or anchors a moment on it. A prop of its
   *  own rather than a field of `press`, so reading `press` during render never reads a ref. */
  pressRef?: Ref<HTMLButtonElement>;
  /** An action row's mark in fact ink instead of accent (friend trades: a friend wants your spares). Ignored on a warning. */
  markTone?: "fact";
  /** The title, for a caller that lands focus on the row as a statement (`tabIndex={-1}`). */
  titleRef?: Ref<HTMLParagraphElement>;
}

/** The danger tint a warning's mark sits on. Named, because the spoken-for-twice glyph's seam is drawn in it. */
export const WARNING_TINT = "color-mix(in srgb, var(--danger) 16%, var(--bg))";

export function TodoRow({ tone, markTone, mark, title, body, next, press, pressRef, titleRef, error }: TodoRowProps) {
  const pressClass = [
    "flex-none flex items-center justify-center gap-[5px] w-[96px] md:w-[132px] h-[36px] rounded-[8px]",
    "font-sans font-semibold text-[12.5px] whitespace-nowrap no-underline cursor-pointer disabled:cursor-default disabled:opacity-50",
    // The phone's hit area is the whole row: the row is `relative`, and this covers it.
    "after:absolute after:inset-0 md:after:hidden",
    next
      ? "bg-[color:var(--fg)] text-[color:var(--bg)] [border:1px_solid_var(--fg)]"
      : "bg-transparent text-[color:var(--fg)] [border:1px_solid_var(--border-strong)]",
  ].join(" ");
  const face = (
    <>
      {press?.label}
      <span
        aria-hidden
        className={`font-normal ${next ? "text-[color:var(--bg)]" : "text-[color:var(--fg-faint)]"}`}
      >
        {copy.chevron}
      </span>
    </>
  );
  const warning = tone === "warning";
  return (
    <div
      data-todo-next={next || undefined}
      className={[
        "relative flex items-center gap-[11px] px-[14px] py-[11px] md:px-[16px] md:py-[10px]",
        "[border-top:1px_solid_var(--border)]",
        next
          ? "bg-[color:color-mix(in_srgb,var(--accent)_7%,var(--surface-rail))] shadow-[inset_3px_0_0_var(--accent)]"
          : "",
      ].join(" ")}
    >
      <span
        aria-hidden
        className={[
          "flex-none flex items-center justify-center w-[30px] h-[30px] rounded-[8px] font-mono font-semibold text-[12px]",
          warning
            ? "bg-[color:color-mix(in_srgb,var(--danger)_16%,var(--bg))] text-[color:var(--critical-fg)]" // WARNING_TINT
            : markTone === "fact"
              ? "bg-[color:color-mix(in_srgb,var(--fact)_14%,var(--bg))] text-[color:var(--fact)]"
              : "bg-[color:color-mix(in_srgb,var(--accent)_14%,var(--bg))] text-[color:var(--accent-text)]",
        ].join(" ")}
      >
        {mark}
      </span>
      <div className="flex-1 min-w-0 md:flex md:flex-wrap md:items-baseline md:gap-[12px]">
        {next && (
          <p className="m-0 mb-[2px] md:mb-0 font-mono uppercase leading-normal text-[9px] tracking-[0.14em] text-[color:var(--accent-text)]">
            {copy.nextStep}
          </p>
        )}
        <p
          ref={titleRef}
          tabIndex={titleRef ? -1 : undefined}
          data-focus-title={titleRef ? "" : undefined}
          className={`m-0 outline-none text-[13.5px] font-semibold leading-[1.4] ${
            // A warning that IS the next step (only the over row can be) takes `--fg`: on the next
            // step's 7% accent tint `--avail-over-fg` measures 4.24 to 4.49 across the six themes,
            // under 4.5 (todo-warning-contrast.test.ts). On the rail it clears 4.5 and stays.
            warning && !next ? "text-[color:var(--avail-over-fg)]" : "text-[color:var(--fg)]"
          }`}
        >
          {title}
        </p>
        {body != null && (
          <p className="m-0 mt-[2px] md:mt-0 text-[12px] md:text-[12.5px] leading-[1.5] text-[color:var(--fg-muted)]">
            {body}
          </p>
        )}
        {error ? <div className="md:basis-full"><MutationError message={error} /></div> : null}
      </div>
      {!press ? null : press.href ? (
        <Link href={press.href} aria-label={press.name} className={pressClass}>
          {face}
        </Link>
      ) : (
        <button
          type="button"
          onClick={press.busy ? undefined : press.onPress}
          ref={pressRef}
          disabled={press.disabled}
          aria-label={press.name}
          aria-expanded={press.expanded}
          aria-controls={press.controls}
          aria-describedby={press.describedBy}
          {...waiting(press.busy === true)}
          // Waiting, the press is its own box (`relative`) so the busy edge draws on it, not across the phone's row.
          className={press.busy ? `${pressClass} relative after:hidden` : pressClass}
        >
          {face}
          <BusyEdge busy={press.busy === true} />
        </button>
      )}
    </div>
  );
}

/** A9: the fill never landed. The shipped retry, `fillDeck`, moved from `FillFailedBannerConnected`. */
export function FillFailedRow({ deckId, next }: { deckId: string; next: boolean }) {
  const [pending, startTransition] = useTransition();
  const fill = recommendationsCopy.fill;
  const retry = () => {
    startTransition(async () => {
      try {
        await fillDeck(deckId);
      } catch (e) {
        captureClientError("deck.fill-retry", e);
        // The row already says the fill failed, so a rejected retry changes nothing the player can
        // see — except that an escaped rejection would reach an error boundary and remove the retry.
      }
    });
  };
  return (
    <TodoRow
      tone="action"
      mark={copy.fillFailedMark}
      title={fill.failedHeading}
      body={fill.failedBody}
      next={next}
      press={{ label: fill.failedRetryShort, name: fill.failedRetryAria, onPress: retry, disabled: pending }}
    />
  );
}

/** A15: lines from an import that could not be put to a card. `Look` is the shipped `seeUnresolved`. */
export function UnresolvedRow({ count, next, onLook }: { count: number; next: boolean; onLook: () => void }) {
  const u = deckImportCopy.unresolved;
  return (
    <TodoRow
      tone="action"
      mark={String(count)}
      title={u.rowTitle(count)}
      body={u.rowBody(count)}
      next={next}
      press={{ label: u.bannerActionShort, name: u.bannerActionAria, onPress: onLook }}
    />
  );
}

/**
 * A14: the list differs from the newest version. Commit and Discard live in Review (Hugh's ruling),
 * so the row's one press goes where the banner's review link went. The count is `changeCount`, which
 * counts basics and a commander move as changes, so a draft that passes `hasChanges` never reads 0.
 *
 * After a commander change lands, focus comes here: the change-commander sheet raises the flag and
 * whatever draws the draft takes it. Re-run when the row appears as well as when the flag is raised,
 * because the announcement can arrive before the refreshed draft draws the row.
 */
export function PendingRow({ state, deckId, next }: { state: DraftState; deckId: string; next: boolean }) {
  const p = deckVersioningCopy.pending;
  const door = useChangeCommander();
  const titleRef = useRef<HTMLParagraphElement>(null);
  // Only while the draft holds a commander change, as the banner's line was: a flag left raised by a
  // change undone in the same visit must not pull focus when a later card edit draws the row.
  const commanderMoved = state.commander !== null;
  useEffect(() => {
    if (commanderMoved && door?.focusPending && titleRef.current) {
      titleRef.current.focus();
      door.focusTaken();
    }
  }, [door, commanderMoved]);
  const version = state.version?.number ?? 0;
  const n = changeCount(state);
  const adds = state.addChanges.length;
  const removes = state.removes.length;
  return (
    <TodoRow
      tone="action"
      mark={copy.pendingMark}
      title={
        <>
          {p.since(n, version)}{" "}
          {/* Per side, so each reads as its own direction; `counts` owns the sign, the U+2212 and
              the rule that a zero side is not drawn. */}
          <span className="font-mono font-normal text-[12px]">
            {adds > 0 && <span className="text-[color:var(--success)]">{p.counts(adds, 0)}</span>}
            {adds > 0 && removes > 0 && " / "}
            {removes > 0 && <span className="text-[color:var(--warning)]">{p.counts(0, removes)}</span>}
          </span>
        </>
      }
      body={next ? p.rowBodyNext(n, version + 1) : p.rowBody(n)}
      next={next}
      titleRef={titleRef}
      press={{ label: p.reviewShort, name: p.reviewCta(n), href: `/decks/${deckId}/changes` }}
    />
  );
}

/**
 * A4: the deck holds more than its body. The spine's trim line, moved here: `+N` on the mark, the
 * body in words (a pair reads "ninety-eight"), and `Cuts`, which is Proposed cuts' own switch:
 * absent with it off, exactly as the spine's link was. M3 anchors to the press, ONE registration at
 * both widths where each spine used to make its own.
 */
export function OverRow({ over, bodySize, next, onProposedCuts }: {
  over: number;
  bodySize: number;
  next: boolean;
  onProposedCuts?: () => void;
}) {
  const word = overWord(over);
  // A shortcut, not the tool's target: the Analysis tab's fallback anchor stays the shell's.
  const moment = useMomentAnchor("proposed-cuts", {
    eligible: onProposedCuts !== undefined,
    copy: momentsCopy.proposedCuts(over),
    target: false,
  });
  return (
    <TodoRow
      tone="warning"
      mark={overCopy.figure.delta(String(over))}
      title={overCopy.trim.title(word, bodySize)}
      body={overCopy.trim.body(word)}
      next={next}
      pressRef={moment.ref}
      press={
        onProposedCuts && {
          label: tuningHubShortcutsCopy.proposedCutsShort,
          name: tuningHubShortcutsCopy.proposedCutsAria,
          onPress: onProposedCuts,
          describedBy: moment["aria-describedby"],
        }
      }
    />
  );
}

/**
 * A6: cards here on more committed decks than the player has copies (the commitments band's red
 * half). One card is named when a claiming deck is; a lone card whose claimants came back unnamed
 * has no body it can truthfully use, so its counted title stands alone. Never the next step (`deckTodo`):
 * it is fixed by buying, or by changing another deck. `Shopping` is absent while the Shopping list
 * is what the player is looking at.
 */
export function SpokenForTwiceRow({ count, card, onShowShopping, more = false }: {
  count: number;
  /** A pull row stands above it (held copies P1): these are the rest. One card is still named. */
  more?: boolean;
  card: { name: string; deckCount: number; ownedQty: number } | null;
  onShowShopping?: () => void;
}) {
  const s = availabilityCopy.deckSummary;
  const named = count === 1 && card !== null;
  return (
    <TodoRow
      tone="warning"
      mark={<AvailabilityGlyph state="over" seam={WARNING_TINT} />}
      title={named ? s.headingOne(card.name) : more ? s.headingMore(count) : s.heading(count)}
      body={named ? s.bodyOne(card.deckCount, card.ownedQty) : count === 1 ? null : s.bodyManyShort}
      next={false}
      press={onShowShopping && { label: s.press, name: s.pressAria(count), onPress: onShowShopping }}
    />
  );
}

/**
 * Held copies P1–P3: one other deck holds 3 or more of this list's spoken-for cards (the Thranduil-from-Elves case). The
 * spoken-for row's family, naming the deck; its one press pulls every card it can (`pullCardsFromDeck`: locked cards and
 * that deck's commander are passed by silently), in one write with one Undo, which the caller's toast holds. Waits: the
 * press keeps its look and draws the busy edge; a refusal is a line under the row (W3) with the press back at rest.
 */
export function HeldInDeckRow({ count, deck, buy, sourceDeckId, askingDeckId, oracleIds, onPulled }: {
  count: number;
  deck: { id: string; name: string };
  /** What second copies of those cards would cost, formatted; null when none could be priced. */
  buy: string | null;
  sourceDeckId: string;
  askingDeckId: string;
  /** The cards to pull: the ones that deck can give up. */
  oracleIds: string[];
  onPulled: (result: { deckName: string; pulled: PulledCard[] }) => void;
}) {
  const h = availabilityCopy.deckSummary.heldIn;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function pull() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const result = await pullCardsFromDeck(sourceDeckId, askingDeckId, oracleIds);
      if (!result.ok) setError(result.message);
      else onPulled({ deckName: result.deckName, pulled: result.pulled });
    } catch (e) {
      captureClientError("deck.pull-held", e);
      setError(h.failed);
    } finally {
      setBusy(false);
    }
  }
  // The receipt's Undo takes focus from anything inside this wrapper (`HeldPullToast`): the row leaves with the pull.
  return (
    <div data-held-row="" className="contents">
      <TodoRow
        tone="warning"
        mark={<AvailabilityGlyph state="over" seam={WARNING_TINT} />}
        title={h.title(count, deck.name)}
        body={buy === null ? null : h.body(buy)}
        next={false}
        error={error}
        // The name counts what the press asks to move: a locked card or that deck's commander is counted in the title only.
        press={{ label: h.press, name: h.pressAria(oracleIds.length, deck.name), onPress: () => void pull(), busy }}
      />
    </div>
  );
}
