"use client";

import { captureClientError } from "../../lib/sentry/capture-client";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";

import { PANEL } from "../social/section-panel";
import { DeckBoxBand } from "./deck-box";
import { deckAnalysisCopy } from "../../lib/copy/deck-analysis";
import { deckDescriptionCopy } from "../../lib/copy/deck-description";
import { plainText } from "../../lib/decks/notes-body";
import type { DeckMutationResult } from "../../lib/decks/mutation-result";
import { AnalysisRing } from "./analysis-ring";
import { howDeckWinsCopy } from "../../lib/copy/how-deck-wins";
import { WIN_NOTE_MAX } from "../../lib/how-deck-wins/words";
import { DeckDescriptionField } from "./deck-description-field";
import { ProvenanceOpener } from "./provenance-panel";
import { CreditsText } from "../ui/credits-text";
import { ARROW_CLASS } from "../ui/chevron";

const copy = deckAnalysisCopy.panel;

/**
 * The Analysis tab before a first reading (Analysis tab handoff §2, 2a to 2c): one empty state,
 * full width, and the grid withheld. No empty bracket box beside it, and no reserved space.
 *
 * THE RING IS DECORATIVE and `aria-hidden`: the heading carries the state, and is the live region.
 * That is also why its marks may sit at 0.3 (failed) and 0.22 (the loading trough), below
 * `DIM_OPACITY` — the 3:1 rule is for a mark that is read, and nothing here is read (readiness
 * finding 17).
 */
export function AnalysisEmpty({
  phase,
  stage = "reading",
  onRequest,
  blocked = null,
  note = null,
  notePending = false,
  see = null,
  description = null,
  onSaveDescription,
  asksWin,
}: {
  phase: "idle" | "loading" | "failed";
  /**
   * While loading, what the press is doing: reading the deck, or (a first press that also writes
   * the overview, held until both can paint) writing the overview (Hugh, 2026-09-26).
   */
  stage?: "reading" | "writing";
  onRequest: () => void;
  /**
   * Ruling 1: the deck is not whole, so the press is disabled and this line says why, under it
   * (Hugh, 2026-09-23; undrawn in the handoff, so it borrows the busy button's look).
   */
  blocked?: string | null;
  /**
   * The credit note when this press also writes the overview (`CREDITS-overview.md` 7a, 7b): after
   * the button at 1300, with the provenance opener wrapped to its own line under the pair; centred
   * under the full-width button at 390. None over a blocked deck (finding 10b).
   */
  note?: string | null;
  /**
   * The note's read has not answered yet, so whether a note comes is not known. The note's frame is
   * drawn EMPTY meanwhile, at two of the note's own lines, so a note of up to two lines moves nothing
   * under it (the Tuning hub first: 56px at 1300 and 35px at 390 before, #1465). A longer note (used up
   * at 1300) still grows past the frame by its extra lines. A read that settles with no note
   * takes the frame away again, back to the no-note empty state the handoff draws (2a).
   */
  notePending?: boolean;
  /** The overview check's *See which →*, after the note (deck notices HANDOFF §6). */
  see?: { label: string; onPress: () => void } | null;
  /** The deck's description, read by this field and by Suggested changes (H35). Null until
   *  stated — the field is empty, never undrawn, since the empty state IS where it is asked. */
  description?: string | null;
  /** Saves the description. The press (below) awaits this before it reads (engineering note 1):
   *  a description typed seconds before Analyze must not be lost to a race. */
  onSaveDescription?: (value: string) => Promise<DeckMutationResult>;
  /** Set while the field asks "How does this deck win?" in place of the description (`HOW_DECK_WINS_ENABLED`): `description`
   *  and `onSaveDescription` are then the note's. `guided` is what Guided build followed and was told (`planWords`), which an unanswered field
   *  starts with; the press saves it like anything typed here. A cleared note is saved as "", never null, so Guided's words do
   *  not come back over it. */
  asksWin?: { guided: string | null };
}) {
  const fromGuided = Boolean(asksWin?.guided) && description === null;
  const noteId = useId();
  const [draft, setDraft] = useState(fromGuided ? asksWin!.guided! : description ?? "");
  const [savingDescription, setSavingDescription] = useState(false);
  const [descriptionRefused, setDescriptionRefused] = useState<string | null>(null);
  const [descriptionAnnounced, setDescriptionAnnounced] = useState("");
  // A new description from the page (another tab's edit, a revalidate) replaces the held draft,
  // adjusted during render rather than in an effect — but only while the draft still matches
  // what was last seen: a reader mid-edit here must not have their unsaved text overwritten by
  // a revalidation that landed from, say, their own header save (pre-open review).
  const [seenDescription, setSeenDescription] = useState(description ?? null);
  if (seenDescription !== description) {
    // Guided's words, untouched, are not the reader's edit: a note saved in another tab replaces them.
    const seen = seenDescription === null && asksWin?.guided ? drawn(asksWin.guided) : (seenDescription ?? "").trim();
    const unedited = drawn(draft) === seen;
    setSeenDescription(description ?? null);
    if (unedited) setDraft(description ?? "");
  }
  // Blur fires a save, then a press on Analyze a moment later can fire a SECOND one before the
  // first settles (pre-open review round 2) — both write and both revalidate, and the one that
  // resolves last decides what the field ends up reading. Sharing the in-flight promise means a
  // second call while one is pending joins the first rather than racing it.
  const unsaved = () => drawn(draft) !== (description ?? "").trim() || (fromGuided && drawn(draft) === "");
  const pendingSave = useRef<Promise<DeckMutationResult> | null>(null);
  async function saveDescription(): Promise<DeckMutationResult> {
    if (pendingSave.current) return pendingSave.current;
    if (!onSaveDescription) return { ok: true };
    const trimmed = draft.trim();
    if (!unsaved()) return { ok: true };
    setSavingDescription(true);
    setDescriptionRefused(null);
    setDescriptionAnnounced("");
    const run = (async (): Promise<DeckMutationResult> => {
      try {
        // Deferred through a microtask, so a callback that THROWS SYNCHRONOUSLY (rather than
        // returning a rejected promise) still suspends this async function at `await` instead
        // of running the whole try/catch/finally to completion before `pendingSave.current = run`
        // below ever executes — which would have the `finally` clear the ref back to null and
        // this line immediately re-set it to an already-settled promise, stuck until unmount.
        const result = await Promise.resolve().then(() => onSaveDescription(trimmed));
        if (result.ok) setDescriptionAnnounced(asksWin ? howDeckWinsCopy.announceSaved : deckDescriptionCopy.announce.descriptionSaved);
        else setDescriptionRefused(result.message);
        return result;
      } catch (e) {
        captureClientError("deck.description", e);
        const result: DeckMutationResult = { ok: false, message: asksWin ? howDeckWinsCopy.refused : deckDescriptionCopy.description.refused };
        setDescriptionRefused(result.message);
        return result;
      } finally {
        setSavingDescription(false);
        pendingSave.current = null;
      }
    })();
    pendingSave.current = run;
    return run;
  }
  const shownNote = blocked === null ? note : null;
  // THE NOTE'S FRAME, drawn from the first frame while its read is out (Hugh, 2026-10-15: nothing below
  // should move when it lands; it holds for every note up to two lines, below). The row takes the with-note layout at once, and the frame is the same
  // element before and after the words arrive. Never over a blocked press, which draws no note.
  const noteFrame = blocked === null && (shownNote !== null || notePending);
  const text = phase === "loading"
    ? stage === "writing" ? copy.writing : copy.loading
    : phase === "failed" ? copy.failed : copy.idle;
  const busy = phase === "loading";
  const disabled = busy || blocked !== null;
  // THE BLOCK HOLDS ITS HEIGHT ONCE ANALYZE IS PRESSED (Hugh, 2026-10-14): the loading and failed
  // states draw neither the second paragraph nor the description field, so the block shrank under
  // the press and everything below it, the Tuning hub first, jumped up. The idle height is read
  // after each idle render and set as the block's floor, before paint, for as long as it is not
  // idle; back at idle it lets go. A block first drawn loading or failed has no idle height to hold.
  const sectionRef = useRef<HTMLElement>(null);
  const idleHeight = useRef<number | null>(null);
  useLayoutEffect(() => {
    const el = sectionRef.current;
    if (!el) return;
    if (phase === "idle") {
      el.style.minHeight = "";
      idleHeight.current = el.offsetHeight;
    } else if (idleHeight.current !== null) {
      el.style.minHeight = `${idleHeight.current}px`;
    }
  });
  // AND WHILE IDLE, ON EVERY RESIZE: a phone rotated or a window resized changes the block's height
  // with no render here, and the press would then hold a stale height and move Tuning after all
  // (Copilot, PR #1809). Observed only while idle: from the press on, the height is the floor.
  useEffect(() => {
    const el = sectionRef.current;
    if (phase !== "idle" || !el || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => { idleHeight.current = el.offsetHeight; });
    observer.observe(el);
    return () => observer.disconnect();
  }, [phase]);
  return (
    <section ref={sectionRef} className={`${PANEL} !mt-0 flex flex-col`} data-testid="analysis-empty" data-phase={phase}>
      <DeckBoxBand as="h3" title={copy.overview} />
      {/* While the block holds its idle height (loading, failed), the ring and the words sit in the middle of it, not at its
          top over an empty half (walkthrough 8.5). Idle is as it was. */}
      <div className={`flex flex-1 flex-col items-center text-center px-[14px] pt-[22px] pb-[18px] md:flex-row md:justify-center md:gap-[40px] md:text-left md:px-[24px] md:pt-[28px] md:pb-[18px] ${phase === "idle" ? "md:items-start" : "justify-center md:items-center"}`}>
        <AnalysisRing busy={busy} opacity={phase === "failed" ? 0.3 : undefined} testId="analysis-ring" />
        <div className="flex flex-col items-center md:min-w-0 md:max-w-[640px] md:flex-1 md:items-start">
          <h2
            aria-live="polite"
            role={phase === "failed" ? "alert" : undefined}
            className="m-0 mt-[22px] font-display text-[21px] font-bold leading-[1.25] text-[color:var(--fg)] [text-wrap:balance] md:mt-0 md:text-[26px]"
          >
            {text.heading}
          </h2>
          <p className="m-0 mt-[11px] max-w-[540px] text-[13.5px] leading-[1.6] text-[color:var(--fg-body)] [text-wrap:pretty] md:mt-[12px] md:text-[14.5px] md:leading-[1.65]">
            {text.body}
          </p>
          {phase === "idle" ? (
            <p className="m-0 mt-[9px] max-w-[540px] text-[13.5px] leading-[1.6] text-[color:var(--fg-body)] [text-wrap:pretty] md:mt-[10px] md:text-[14.5px] md:leading-[1.65]">
              {copy.idle.bodyPersist}
            </p>
          ) : null}
          {/* The description field, between the second paragraph and Analyze (H35, STATES §1).
              Not drawn during loading — the shipped loading state is unchanged. Suggested changes,
              whose runs it feeds, is always on in the Tuning tab. */}
          {phase === "idle" ? (
            <div className="w-full max-w-[540px]">
              <DeckDescriptionField
                value={draft}
                onChange={setDraft}
                onBlur={() => void saveDescription()}
                saving={savingDescription}
                refused={descriptionRefused}
                ask={asksWin ? {
                  label: howDeckWinsCopy.question.label,
                  help: fromGuided ? howDeckWinsCopy.question.helpGuided : howDeckWinsCopy.question.help,
                  placeholder: howDeckWinsCopy.question.placeholder,
                  maxLength: WIN_NOTE_MAX, warnAt: WIN_NOTE_MAX - 20,
                } : undefined}
              />
            </div>
          ) : null}
          {/* Mounted regardless of phase — a successful save's own callback calls `onRequest`,
              which can switch to `loading` immediately, and the idle block above (and the
              announcement with it) would unmount before a screen reader ever read it (round 6).
              `aria-live`/`aria-atomic` stay on the span from its FIRST render, empty or not
              (round 8): a region a screen reader has not yet registered as live can miss the
              very update that turns it live, so the live-ness itself must never be new at the
              same moment the text is. `role` stays conditional — `AnalysisPanel` carries its own
              `role="status"` for the reading-settled announcement, and giving this span the
              role unconditionally would plant a second, always-matching status region beside
              it for every existing role query. */}
          <span
            data-testid="description-save-announce"
            aria-live="polite"
            aria-atomic="true"
            role={descriptionAnnounced ? "status" : undefined}
            className="sr-only"
          >
            {descriptionAnnounced}
          </span>
          <div className={`mt-[20px] flex w-full flex-col items-center gap-[6px] md:mt-[22px] md:w-auto md:flex-row md:flex-wrap md:gap-x-[20px] ${noteFrame ? "md:gap-y-[12px]" : "md:gap-y-[20px]"}`}>
            {/* A BUTTON, NEVER AUTOMATIC. A silent retry loop is how a wait becomes a bill. */}
            <button
              type="button"
              onClick={disabled ? undefined : () => {
                // Nothing to save: read now, synchronously — a caller with no save wired up
                // (or no pending edit) gets exactly the old one-press behavior.
                if (!onSaveDescription || !unsaved()) { onRequest(); return; }
                // A refused or thrown save leaves the field as it was (including `savingDescription`
                // reset by `saveDescription`'s own `finally`) and never reads — reading over an
                // unsaved, refused description would silently drop it (pre-open review).
                void saveDescription().then((result) => { if (result.ok) onRequest(); });
              }}
              aria-disabled={disabled || undefined}
              aria-describedby={blocked ? "analysis-blocked" : shownNote ? noteId : undefined}
              className={
                "inline-flex min-h-[44px] items-center justify-center self-stretch rounded-[8px] px-[22px] text-[14px] font-semibold md:self-auto md:text-[14.5px] "
                + (disabled
                  ? "cursor-default bg-[color:var(--elevated)] text-[color:var(--fg-faint)]"
                  : "cursor-pointer bg-[color:var(--fg)] text-[color:var(--bg)]")
              }
            >
              {phase === "failed" ? copy.failed.cta : copy.idle.cta}
            </button>
            {/* RESERVED AT TWO OF THE NOTE'S OWN LINES (`2lh`: its own font size and line height at each
                width, 29.4px at 390 and 34.1px at 1300), kept once the words land. Measured 2026-10-15: at
                390 a full allowance is one line and the reset, free, check and used-up notes two, so none
                moves anything; at 1300 every note but two is two lines, inside the 44px button's row. The
                used-up note (three lines at 1300) grows past it by its extra line: 7px.
                AND AT THE NOTE'S OWN WIDTH, 340px from md up (its old max, which every common note fills),
                empty or not (PR #1844, round 1): an empty frame had no width, so it always fit beside
                Analyze, while the note did not where the row is narrower than the button, the gap and
                340px (768 to about 840 wide), and wrapped onto a row of its own: the hub dropped 46px. Now
                the frame and the note sit on the same row, whichever that is. */}
            {noteFrame ? (
              <p
                data-testid={shownNote ? "press-note" : "press-note-slot"}
                aria-hidden={shownNote ? undefined : true}
                className="m-0 min-h-[2lh] text-center font-mono text-[9.5px] leading-[1.55] text-[color:var(--fg-faint)] md:w-[340px] md:text-left md:text-[11px]"
              >
                {/* The button's description is the note's words, so the id sits on them alone and the
                    See which press stays outside it. A spent line's `What uses credits?` link
                    does sit inside, and a description reads a link as its text, which is the line. */}
                {shownNote ? <span id={noteId}><CreditsText text={shownNote} /></span> : null}
                {shownNote && see ? (
                  <>
                    {" "}
                    <button
                      type="button"
                      onClick={see.onPress}
                      data-testid="press-note-see"
                      className="cursor-pointer whitespace-nowrap border-b border-b-[color:var(--accent)] border-dotted border-[color:var(--accent)] text-[color:var(--accent-text)] hover:border-[color:var(--accent-hover)] hover:text-[color:var(--accent-hover)] transition-colors"
                    >
                      {see.label} <span aria-hidden="true" className={ARROW_CLASS}>→</span>
                    </button>
                  </>
                ) : null}
              </p>
            ) : null}
            {/* With a note in the row, the opener takes its own line under the pair (7a). */}
            <div className={noteFrame ? "md:basis-full" : "contents"}>
              <ProvenanceOpener tone="accent" />
            </div>
            {/* IN the CTA row (the table's placement), on a line of its own under the press. */}
            {blocked ? (
              <p
                id="analysis-blocked"
                data-testid="analysis-blocked"
                className="m-0 text-[12.5px] leading-[1.5] text-[color:var(--fg-muted)] md:basis-full md:text-[13px]"
              >
                {blocked}
              </p>
            ) : null}
          </div>
        </div>
      </div>
    </section>
  );
}

/** The draft as it reads on screen and as the server will store it: a `[[id|Name]]` tag is its name, and the ends are trimmed. */
function drawn(draft: string): string {
  return plainText(draft).trim();
}
