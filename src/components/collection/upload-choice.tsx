"use client";
// §A, the upload choice (collection edit A1): STEP 2 OF 4. Two radio cards, neither picked, each
// with the collection's size after it. The Replace card carries the hand-edits warning; the Add
// card carries the overlap note from 80%. Nothing is written here; Continue opens the review.
// Collection Sync (plan PR 2) adds a third card, Sync, drawn third and behind its switch: its
// unavailable form, the stale banner at the step's head and the follow-up after the cards.

import { useId } from "react";
import { collectionEditCopy } from "../../lib/copy/collection-edit";
import { momentsCopy } from "../../lib/copy/moments";
import { importReviewCopy } from "../../lib/copy/import-review";
import { useMomentAnchor } from "../moments/moments-provider";
import { ADD_OVERLAP_NOTE_AT } from "../../lib/collection/upload-preview";
import type { SyncUnavailable, UploadMode } from "../../app/collection/actions";
import type { SyncPick } from "../../lib/collection/sync";
import type { SyncNext, SyncNote } from "./sync-choice-view";
import type { BuiltLeaving } from "../../lib/collection/built-leaving";
import { GhostButton, PrimaryButton } from "../ui/button";
import { ArrowLabel } from "../ui/chevron";
import { FLOW_TITLE, STEP_BODY, STEP_BODY_ARIA, STEP_FOOT, STEP_FRAME } from "./review-parts";
import { Bar, failTitle, ProgressEdge, ReadFailedBox, type ReadingState } from "./upload-reading";

export type ReplaceFacts = {
  editsSinceUpload: number;
  /** ISO time of the newest confirmed upload, or null for none. */
  lastUploadAt: string | null;
  /** History reaches back to that upload, so the count can be quoted. */
  historyReaches: boolean;
  /** S14: what a Replace takes from a collection built in the app, when the player never uploaded (no-collection entry). */
  built?: BuiltLeaving | null;
};

/** The Sync card and what hangs off it, from the sync dry runs. Absent, the step is the shipped two-card one. */
export type SyncChoice = {
  /** Why Sync cannot run, or null when it can. */
  unavailable: SyncUnavailable | null;
  /** ISO time the anchor was confirmed (the upload this file is compared with), or null when unavailable. */
  anchorAt: string | null;
  /**
   * The collection's copies before and after, BOTH from the selected pick's own dry run (each read is its own
   * transaction, so they are never mixed); null while that read is in flight; `failed` when it could not be read.
   */
  figure: { before: number; after: number } | null | "failed";
  /** Reads the selected pick's dry run again after it failed, keeping the selection. */
  onRetry?: () => void;
  note: SyncNote | null;
  next: SyncNext;
  stale: { kind: "noNewer"; tokens: number | null } | { kind: "older"; missing: number } | null;
  /** The follow-up under an older-looking file that adds a card, drawn while Sync is picked. */
  followUp: {
    pick: SyncPick;
    /**
     * Each option's figures, from that pick's own dry run: the holdings Only what it adds raises or brings
     * in, and every pick's tokens as the tokens IT would change. Null until that read lands.
     */
    adds: { cards: number; tokens: number } | null;
    tokens: number | null;
    all: { up: number; leaving: number; down: number; tokens: number };
    onPick: (pick: SyncPick) => void;
  } | null;
};

/** "Jun 2", pinned to en-US and UTC so a server render and a browser agree. */
const day = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

function Warning({ facts }: { facts: ReplaceFacts }) {
  const c = collectionEditCopy.upload;
  let text: string | null = null;
  if (facts.lastUploadAt === null && facts.built) text = c.replaceBuilt(facts.built.copies, facts.built.precons, facts.built.byHand);
  else if (facts.lastUploadAt === null) text = facts.editsSinceUpload > 0 ? c.choiceOverwriteNoUpload(facts.editsSinceUpload) : null;
  else if (!facts.historyReaches) text = c.choiceOverwriteUnknown(day(facts.lastUploadAt));
  else text = facts.editsSinceUpload > 0 ? c.overwriteCount(facts.editsSinceUpload, day(facts.lastUploadAt)) : null;
  if (!text) return null;
  return (
    <div className="mt-[6px] flex items-start gap-[10px] rounded-[10px] max-md:-ml-[34px] border border-[color:var(--border-strong)] border-l-[3px] border-l-[color:var(--warning)] bg-[color:var(--elevated-hover)] p-[12px_14px]">
      <span aria-hidden className="text-[15px] leading-[1.3] text-[color:var(--warning)]">
        ⚠
      </span>
      <span className="text-[13.5px] leading-[1.55] text-[color:var(--fg-body)]">{text}</span>
    </div>
  );
}

/** The quiet ⓘ note: Add's overlap note, and Sync's. */
function Note({ text }: { text: string }) {
  return (
    <div className="mt-[6px] flex items-start gap-[10px] rounded-[10px] max-md:-ml-[34px] bg-[color:var(--surface-sunken)] p-[12px_14px]">
      <span aria-hidden className="text-[15px] leading-[1.3] text-[color:var(--fg-faint)]">
        ⓘ
      </span>
      <span className="text-[13.5px] leading-[1.55] text-[color:var(--fg-muted)]">{text}</span>
    </div>
  );
}

function Card({
  mode,
  picked,
  tabbable,
  title,
  body,
  figure,
  unavailable,
  onPick,
  moment = false,
  children,
}: {
  mode: UploadMode;
  picked: boolean;
  /** The one radio in the tab order: the picked one, or the first when nothing is. */
  tabbable: boolean;
  title: string;
  body: string;
  figure: React.ReactNode;
  /**
   * Why the card cannot be picked. It stays drawn, dimmed and focusable (`aria-disabled`), and the
   * reason takes the figure's place in a dashed box that describes the radio (C3).
   */
  unavailable?: string;
  onPick: () => void;
  /** M15 (discovery R1): the Sync card is Collection Sync's moment while it can be picked (never under `syncOff`). */
  moment?: boolean;
  children?: React.ReactNode;
}) {
  const titleId = useId();
  const reasonId = useId();
  const off = unavailable !== undefined;
  // Picked, however it was picked (a press, Space or Enter, an arrow from a sibling), the card has done what the tip
  // was for, so it stops being the anchor and the tip closes with it.
  const syncMoment = useMomentAnchor("collection-sync", { eligible: moment && !off && !picked, copy: momentsCopy.collectionSync });
  return (
    <div
      {...syncMoment}
      role="radio"
      aria-checked={picked}
      aria-disabled={off || undefined}
      aria-labelledby={off ? titleId : undefined}
      aria-describedby={off ? reasonId : syncMoment["aria-describedby"]}
      tabIndex={tabbable ? 0 : -1}
      data-choice={mode}
      onClick={off ? undefined : onPick}
      onKeyDown={(e) => {
        if (e.key === " " || e.key === "Enter") {
          e.preventDefault();
          if (!off) onPick();
        }
      }}
      // R2: on desktop the radio sits on the title row and everything below runs the card's full
      // width; the phone keeps the radio column. On desktop the card is a SUBGRID over the choice's four
      // rows (title, body, figure or reason, note), so the cards stand the same height and each row's
      // content lines up across them: a longer body in one card moves the figure line in all three. The row
      // count is four because a card draws at most four items (the note is one element or none): a fifth would
      // fall outside the span. The one column is minmax(0, 1fr) so a long unbroken token cannot widen it.
      className={`relative flex gap-[12px] rounded-[12px] p-[14px] outline-none md:row-span-4 md:grid md:grid-cols-[minmax(0,1fr)] md:grid-rows-subgrid md:gap-y-[8px] md:p-[22px] ${
        off ? "cursor-default bg-[color:var(--surface-sunken)]" : "cursor-pointer bg-[color:var(--surface)]"
      } ${
        picked
          ? "border border-[color:var(--accent)] shadow-[0_0_0_1px_var(--accent)]"
          : "border border-[color:var(--border-strong)] focus-visible:shadow-[0_0_0_2px_var(--accent)]"
      }`}
    >
      <span
        aria-hidden
        className={`mt-[2px] flex h-[22px] w-[22px] flex-none items-center justify-center rounded-full border-2 md:absolute md:top-[22px] md:left-[22px] ${
          picked ? "border-[color:var(--accent)]" : off ? "border-[color:var(--border-strong)]" : "border-[color:var(--border-dashed)]"
        }`}
      >
        {picked ? <span className="h-[10px] w-[10px] rounded-full bg-[color:var(--accent)]" /> : null}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-[8px] md:contents">
        <span
          id={titleId}
          className={`text-[15px] font-semibold md:pl-[34px] md:text-[17px] md:leading-[26px] ${off ? "text-[color:var(--fg-muted)]" : "text-[color:var(--fg)]"}`}
        >
          {title}
        </span>
        <span className={`text-[13.5px] leading-[1.55] md:text-[14px] ${off ? "text-[color:var(--fg-faint)]" : "text-[color:var(--fg-body)]"}`}>{body}</span>
        {off ? (
          <span
            id={reasonId}
            className="mt-[6px] rounded-[10px] max-md:-ml-[34px] border border-dashed border-[color:var(--border-dashed)] p-[12px_14px] text-[13.5px] leading-[1.55] text-[color:var(--fg-body)]"
          >
            {unavailable}
          </span>
        ) : (
          <span className="font-mono text-[13px] text-[color:var(--fg-muted)]">{figure}</span>
        )}
        {children}
      </div>
    </div>
  );
}

/** The stale banner (S1, S2): the shipped warning box, at the head of the step. It says “looks”, never “is”. */
function StaleBanner({ stale, since }: { stale: NonNullable<SyncChoice["stale"]>; since: string }) {
  const c = collectionEditCopy.upload;
  const title = stale.kind === "older" ? c.staleOlderTitle(since) : c.staleSameTitle(since);
  const body =
    stale.kind === "older" ? (stale.missing > 0 ? c.staleOlderBody(stale.missing) : null) : c.staleSameBody(stale.tokens ?? 0);
  return (
    <div role="note" className="mb-[14px] flex items-start gap-[10px] rounded-[10px] border border-[color:var(--border-strong)] border-l-[3px] border-l-[color:var(--warning)] bg-[color:var(--elevated-hover)] p-[12px_14px] md:mb-[18px]">
      <span aria-hidden className="text-[15px] leading-[1.3] text-[color:var(--warning)]">
        ⚠
      </span>
      <span className="text-[13.5px] leading-[1.55] text-[color:var(--fg-body)]">
        <strong className="font-semibold text-[color:var(--fg)]">{title}</strong>
        {body ? ` ${body}` : null}
      </span>
    </div>
  );
}

/** The follow-up under an older-looking file, with Sync picked (S2): after the cards, never inside one. */
function FollowUp({ followUp }: { followUp: NonNullable<SyncChoice["followUp"]> }) {
  const c = collectionEditCopy.upload;
  const name = useId();
  const { adds, tokens, all } = followUp;
  const options: { pick: SyncPick; title: string; body: string | null }[] = [
    { pick: "additions", title: c.staleAddsTitle, body: adds === null ? null : c.staleAddsBody(adds.cards, adds.tokens) },
    { pick: "tokens", title: c.staleTokensTitle, body: tokens === null ? null : c.staleTokensBody(tokens) },
    { pick: "everything", title: c.staleAllTitle, body: c.staleAllBody(all.up, all.leaving, all.down, all.tokens) },
  ];
  return (
    <fieldset className="m-0 mt-[18px] min-w-0 border-0 p-0 md:mt-[22px]">
      <legend className="mb-[8px] p-0 text-[14px] md:mb-[10px] font-semibold text-[color:var(--fg)]">{c.staleQuestion}</legend>
      <div className="grid gap-[8px] md:grid-cols-3 md:gap-[12px]">
        {options.map((o) => {
          const on = followUp.pick === o.pick;
          return (
            <label
              key={o.pick}
              // The native radio is kept for the keyboard and the screen reader, and hidden; the ring
              // drawn beside it is the board's, as `Card` draws its own. Focus shows on the box.
              className={`flex min-h-[44px] cursor-pointer items-start gap-[12px] rounded-[10px] border bg-[color:var(--surface)] p-[12px_14px] has-[:focus-visible]:shadow-[0_0_0_2px_var(--accent)] ${
                on ? "border-[color:var(--accent)]" : "border-[color:var(--border-strong)]"
              }`}
            >
              <input
                type="radio"
                name={name}
                value={o.pick}
                checked={on}
                onChange={() => followUp.onPick(o.pick)}
                className="sr-only"
              />
              <span
                aria-hidden
                data-ring
                className={`mt-[1px] flex h-[18px] w-[18px] flex-none items-center justify-center rounded-full border-2 ${
                  on ? "border-[color:var(--accent)]" : "border-[color:var(--border-dashed)]"
                }`}
              >
                {on ? <span className="h-[8px] w-[8px] rounded-full bg-[color:var(--accent)]" /> : null}
              </span>
              <span className="flex min-w-0 flex-col gap-[3px]">
                <span className="text-[14px] font-semibold text-[color:var(--fg)]">{o.title}</span>
                {o.body ? <span className="text-[13px] leading-[1.5] text-[color:var(--fg-muted)]">{o.body}</span> : null}
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

/** The note's words; the two that name the last upload's day are dropped without one. */
function syncNoteText(note: SyncNote, since: string | null): string | null {
  const c = collectionEditCopy.upload;
  switch (note.kind) {
    case "keeps": return since ? c.syncKeeps(note.cards, since) : null;
    case "keepsNone": return since ? c.syncKeepsNone(since) : null;
    case "tokensOnly": return c.syncTokensOnly(note.tokens);
    case "noChange": return c.syncNoChange;
  }
}

function syncNextText(next: SyncNext): string {
  const c = collectionEditCopy.upload;
  switch (next.kind) {
    case "sync": return c.nextSync;
    case "tokens": return c.nextSyncTokens;
    case "adds": return c.nextSyncAdds(next.cards, next.tokens);
  }
}

/**
 * The reason an unavailable Sync card names: never uploaded, else nothing to compare against (no
 * unreverted Replace or full Sync, or its file too old to read). Neither names a date: the newest upload
 * is not what Sync compares with, and there is no anchor to name.
 */
function unavailableReason(reason: SyncUnavailable): string {
  const c = collectionEditCopy.upload;
  return reason === "neverUploaded" ? c.syncUnavailableNoUpload : c.syncUnavailableNoRecord;
}

export function UploadChoice({
  filename,
  rows,
  replaceBefore,
  replaceAfter,
  addBefore,
  addAfter,
  facts,
  overlap,
  noCards = false,
  sync,
  picked,
  onPick,
  onContinue,
  onCancel,
  framed = true,
  reading,
}: {
  filename: string;
  /** Null while the file is still being read: the step line then names the file alone. */
  rows: number | null;
  /** The collection's copies as each preview read them: the two reads are separate transactions, so each card quotes its own. */
  replaceBefore: number;
  addBefore: number;
  /** The file's matched cards: what a Replace leaves. */
  replaceAfter: number;
  /** The collection plus the file: what an Add leaves. */
  addAfter: number;
  facts: ReplaceFacts;
  overlap: { held: number; of: number };
  /**
   * The file has no matched card (tokens alone): Replace and Add refuse it, so both cards are drawn unavailable
   * with the reason in place of the figure, and only Sync can be picked. Their figures are then not drawn.
   */
  noCards?: boolean;
  /** The Sync card, drawn only with its switch on for the reader. Absent, the step is the shipped two-card one. */
  sync?: SyncChoice;
  picked: UploadMode | null;
  onPick: (mode: UploadMode) => void;
  onContinue: () => void;
  onCancel: () => void;
  /** The step's own frame: a phone-sized box whose body scrolls above the foot. False draws it at its natural height, as About's specimen does, since an inert figure cannot be scrolled. */
  framed?: boolean;
  /**
   * The step drawn before its figures exist: the file was just picked (`reading`), or its comparison is still being
   * read (`comparing`), or the file could not be read (a failure, which fails in place on this step). The cards stay
   * drawn and pickable with their figures as bars; Continue is held. Absent, the step is the finished choice.
   */
  reading?: ReadingState;
}) {
  const c = collectionEditCopy.upload;
  const failed = reading && "failure" in reading ? reading : null;
  const waiting = reading && "stage" in reading ? reading : null;
  const bar = <Bar w={110} h={11} />;
  const headingId = useId();
  const pct = overlap.of > 0 ? Math.round((overlap.held / overlap.of) * 100) : 0;
  const showOverlap = overlap.of > 0 && overlap.held / overlap.of >= ADD_OVERLAP_NOTE_AT;
  const syncOff = sync?.unavailable ? unavailableReason(sync.unavailable) : undefined;
  const cardsOff = noCards ? c.choiceNoCards : undefined;
  const off = (mode: UploadMode) => (mode === "sync" ? syncOff : cardsOff) !== undefined;
  const since = sync?.anchorAt ? day(sync.anchorAt) : null;
  // The cards in their drawn order. Sync is third (call 2).
  const order: UploadMode[] = sync ? ["replace", "add", "sync"] : ["replace", "add"];
  // Roving radios: the arrow moves from the card that HAS focus, wrapping, and focus goes with the
  // pick, so the one in the tab order is always the one selected. An unavailable card takes the
  // focus and not the pick, so a screen reader reaches its reason (C3: arrows land on it, Space does nothing).
  const move = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const from = (e.target as HTMLElement).closest<HTMLElement>("[data-choice]")?.dataset.choice as UploadMode | undefined;
    const at = from ? order.indexOf(from) : -1;
    if (at < 0) return;
    let step: number;
    if (e.key === "ArrowDown" || e.key === "ArrowRight") step = 1;
    else if (e.key === "ArrowUp" || e.key === "ArrowLeft") step = -1;
    else return;
    e.preventDefault();
    const to = order[(at + step + order.length) % order.length];
    if (!off(to)) onPick(to);
    e.currentTarget.querySelector<HTMLElement>(`[data-choice="${to}"]`)?.focus();
  };
  const staleShown = Boolean(sync?.stale && since);
  // The mode the foot names: the pick, or Sync before one when it is the only card that can be picked.
  const lead: UploadMode | null = picked ?? (noCards && sync && !syncOff ? "sync" : null);
  const syncNoteLine = sync && !syncOff && sync.note ? syncNoteText(sync.note, since) : null;
  const syncFigure = waiting
    ? bar
    : sync?.figure === "failed" ? c.prepareFailed : sync?.figure ? c.after(sync.figure.before, sync.figure.after) : c.preparing;

  return (
    <section className={framed ? STEP_FRAME : "flex flex-col md:flex-1"}>
      <div
        {...(framed ? STEP_BODY_ARIA : {})}
        className={`relative flex-1 p-[20px_16px] md:max-w-[1280px] md:p-[36px_56px_20px] ${framed ? `${STEP_BODY} focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[color:var(--accent)]` : ""}`}
      >
        {waiting ? <ProgressEdge /> : null}
        <p className="m-0 font-mono text-[11px] tracking-[0.06em] text-[color:var(--fg-faint)]">
          {c.step(2, 4)} · {filename}
          {rows === null ? null : ` · ${importReviewCopy.review.rowsFigure(rows)}`}
        </p>
        <h1 id={headingId} className={`mt-[10px]! mb-[6px]! ${FLOW_TITLE}`}>
          {failed ? (
            failTitle(failed.failure)
          ) : sync ? (
            // G10: with Sync drawn, one title at both widths.
            c.choiceTitleSync
          ) : (
            <>
              <span className="md:hidden">{c.choiceTitlePhone}</span>
              <span className="hidden md:inline">{c.choiceTitle}</span>
            </>
          )}
        </h1>
        {failed ? null : (
          <p
            role={waiting ? "status" : undefined}
            className={`m-0 text-[14px] text-[color:var(--fg-muted)] ${staleShown ? "mb-[18px]" : "mb-[24px]"}`}
          >
            {waiting ? (waiting.stage === "reading" ? importReviewCopy.review.reading : c.preparing) : c.choiceLede}
          </p>
        )}
        {failed ? (
          <div className="mt-[18px] md:max-w-[640px]">
            <ReadFailedBox {...failed} />
          </div>
        ) : null}
        {failed ? null : staleShown && sync?.stale && since ? <StaleBanner stale={sync.stale} since={since} /> : null}
        {failed ? null : <div
          role="radiogroup"
          aria-labelledby={headingId}
          onKeyDown={move}
          className={`grid gap-[12px] md:gap-x-[20px] md:gap-y-0 ${sync ? "md:grid-cols-3" : "md:grid-cols-2"}`}
        >
          <Card
            mode="replace"
            picked={picked === "replace"}
            tabbable={picked === "replace" || picked === null}
            title={c.replaceTitle}
            body={c.replaceBody}
            figure={waiting ? bar : c.after(replaceBefore, replaceAfter)}
            unavailable={cardsOff}
            onPick={() => onPick("replace")}
          >
            {cardsOff || waiting ? null : <Warning facts={facts} />}
          </Card>
          <Card
            mode="add"
            picked={picked === "add"}
            tabbable={picked === "add"}
            title={c.addTitle}
            body={c.addBody}
            figure={waiting ? bar : c.after(addBefore, addAfter)}
            unavailable={cardsOff}
            onPick={() => onPick("add")}
          >
            {showOverlap && !cardsOff && !waiting ? <Note text={c.overlapNote(pct)} /> : null}
          </Card>
          {sync ? (
            <Card
              mode="sync"
              picked={picked === "sync"}
              tabbable={picked === "sync"}
              title={c.syncTitle}
              body={c.syncBody}
              figure={syncFigure}
              unavailable={syncOff}
              onPick={() => onPick("sync")}
              moment
            >
              {syncNoteLine && !waiting ? <Note text={syncNoteLine} /> : null}
            </Card>
          ) : null}
        </div>}
        {picked === "sync" && sync?.figure === "failed" && sync.onRetry ? (
          // The shipped retry control and its copy. Outside the card: a radio's children are presentational.
          <button
            type="button"
            onClick={sync.onRetry}
            className="mt-[6px] min-h-[44px] text-[13.5px] text-[color:var(--accent-text)] underline underline-offset-2"
          >
            {c.retry}
          </button>
        ) : null}
        {picked === "sync" && sync?.followUp && !syncOff ? <FollowUp followUp={sync.followUp} /> : null}
      </div>
      <ChoiceFoot
        next={lead === "add" ? c.nextAdd : lead === "sync" && sync ? syncNextText(sync.next) : lead === null ? c.nextNone : c.nextReplace}
        continueLabel={lead === "add" ? c.continueAdd : lead === "sync" ? c.continueSync : lead === null ? c.continueNone : c.continueReplace}
        // A picked Sync continues once the pick's own dry run is in: its review is drawn from that read.
        continueDisabled={reading !== undefined || picked === null || (picked === "sync" && (sync?.figure == null || sync.figure === "failed"))}
        onContinue={onContinue}
        onCancel={onCancel}
        framed={framed}
      />
    </section>
  );
}

/**
 * The step's foot: the sentence naming what Continue does, then Cancel and Continue. The comparison step draws the
 * same bar with Continue held, so the foot does not move when the choice replaces it.
 */
export function ChoiceFoot({
  next,
  continueLabel,
  continueDisabled,
  onContinue,
  onCancel,
  framed = true,
}: {
  next: string;
  continueLabel: string;
  continueDisabled: boolean;
  onContinue: () => void;
  onCancel: () => void;
  framed?: boolean;
}) {
  return (
    <div className={`${framed ? STEP_FOOT : ""} flex flex-col gap-[10px] border-t border-t-[color:var(--border-strong)] bg-[color:var(--surface-rail)] p-[14px_16px] md:flex-row md:items-center md:gap-[20px] md:p-[16px_56px]`}>
      <span className="hidden text-[13.5px] text-[color:var(--fg-body)] md:inline">{next}</span>
      <div className="flex flex-col-reverse gap-[10px] md:ml-auto md:flex-row md:gap-[12px]">
        <GhostButton type="button" onClick={onCancel} className="h-[44px] px-[20px] text-[14px]">
          {collectionEditCopy.upload.cancel}
        </GhostButton>
        <PrimaryButton
          type="button"
          onClick={onContinue}
          disabled={continueDisabled}
          className="h-[44px] px-[24px] text-[14px] font-semibold"
        >
          <ArrowLabel>{continueLabel}</ArrowLabel>
        </PrimaryButton>
      </div>
    </div>
  );
}
