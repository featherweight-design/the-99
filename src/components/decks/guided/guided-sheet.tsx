"use client";

// The guided build's picks sheet (handoff G1 to G5): Upgrade's chrome (a sheet on a phone, a 720 dialog from md), a tracker of Strategy,
// Bracket and Cards, and a confirm that starts the build. Nothing is pre-picked unless Help me choose carried an answer in, which says
// `from your answers` beside it. It holds picks only: the confirm hands them to `createDeck`, which re-checks every one.
import { useEffect, useId, useRef, useState, type ReactNode, type RefObject } from "react";
import { useDialogA11y } from "../../../lib/a11y/dialog";
import { useInertWhileOpen } from "../../../lib/a11y/inert-page";
import { BRACKET_NAMES } from "../../../lib/copy/deck-analysis";
import { guidedBuildCopy } from "../../../lib/copy/guided-build";
import type { CarryIn } from "../../../lib/guided/carry-in";
import type { GuidedStrategy } from "../../../lib/guided/inputs";
import type { GuidedPicks } from "../../../lib/guided/run";
import { GuidedIntro } from "./guided-intro";
import { HoverPreviewProvider } from "../hover-preview";
import { IdeaCard } from "../../commanders/strategy-ideas";
import { strategyIdeasCopy } from "../../../lib/copy/strategy-ideas";
import type { OfferedIdeas } from "../../../lib/commander-strategies/build";
import { keptStrategyCards } from "../../../lib/commander-strategies/kept";
import { PLAN_KEY } from "../../../lib/commander-strategies/plan";
import type { IdeaView, StrategyToBuild } from "../../../lib/commander-strategies/types";
import { poolOwnership } from "../../../lib/guided/v2/pull-ownership";
import { AiLabel } from "../../ui/ai-label";
import { budgetCents, directionShown, initialPicks, SHEET_STEPS, stepDone, toGuidedPicks, type SheetPicks, type SheetStep } from "../../../lib/guided/sheet";
import { DIRECTION_MAX_CHARS, DIRECTION_TAGS_MAX } from "../../../lib/guided/constants";
import type { NoteCardHit } from "../../../lib/decks/notes-store";
import { helpMeChooseCopy } from "../../../lib/copy/help-me-choose";
import { CardTagList } from "../../cards/card-tag-picker";
import { TaggedBox } from "../../cards/tagged-box";
import { useTaggedField } from "../../cards/use-tagged-field";
import { InfoTip } from "../../ui/info-tip";
import { BRACKET_TARGETS } from "../../../lib/precons/upgrade/targets";
import { CreditsText } from "../../ui/credits-text";
import { held, waiting } from "../../ui/pending-mark";
import { FilterChipPill } from "../../ui/filter-chassis";
import { UNAVAILABLE_OUTLINED } from "../../ui/button";
import { LineShape, LoadingShapes } from "../../ui/loading-shapes";
import { SteadyLabel } from "../../ui/steady-label";
import { HELD_WIDE } from "../../ui/held-height";
import { useDiscardedScroll } from "../../ui/scroll-reset";
import { useSheetDrag } from "../../ui/sheet-drag";
import { GRAB_AREA, SheetGrabber } from "../../ui/sheet-grabber";
import { useVisualViewportFrame, VV_FRAME } from "../../ui/visual-viewport";
import { BracketMark, bracketInk } from "../bracket-mark";
import { StrategyIcon } from "../strategy-icon";
import type { StrategyKey } from "../../../lib/strategy/score";
import { TrackerPick } from "./tracker-pick";
import { ACCENT_PRESS, FOOT, FOOT_LINE, GHOST_PRESS } from "./guided-run-view";
import { WordsReadBack } from "../words-read-back";
import { wordsReadCopy } from "../../../lib/copy/words-read";
import type { WordsReadState } from "../../../lib/words/state";
import { liveChips } from "../../../lib/words/rules";
import { PullDecksBox } from "./pull-decks-box";
import type { PullDeck } from "../../../lib/guided/pull-deck-ids";
import type { CommanderRead } from "../../../lib/guided/v2/commander-read";
import { ReadNotes } from "./read-notes";
import type { ReadyTheme } from "../../../lib/guided/ready-v2";

const copy = guidedBuildCopy.sheet;
/** No deck to offer under Take cards from your decks?: one array, so the words preselect effect does not run on every render. */
const NO_PULL_DECKS: readonly PullDeck[] = [];
const NO_OFFER: OfferedIdeas = { ideas: [], newestAsOf: null, facts: {} };
const ideasCopy = strategyIdeasCopy.guided;
const listed = (labels: string[]) => new Intl.ListFormat("en-US").format(labels);
const GROUP_LABEL = "font-mono text-[10px] uppercase tracking-[.14em] text-[color:var(--fg-faint)]";
const OPTION = "flex w-full cursor-pointer gap-[12px] rounded-[10px] border border-solid p-[12px] text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--accent)] ";
const ON = "border-[color:var(--accent)] bg-[color:color-mix(in_oklab,var(--accent)_10%,var(--surface))]";
const OFF = "border-[color:var(--border-strong)] bg-[color:var(--surface)]";

function Radio({ on }: { on: boolean }) {
  return (
    <span aria-hidden className="mt-[2px] flex h-[18px] w-[18px] flex-none items-center justify-center rounded-full border-[1.5px] border-solid border-[color:var(--fg-faint)]" style={on ? { borderColor: "var(--accent)" } : undefined}>
      {on && <span className="h-[10px] w-[10px] rounded-full" style={{ background: "var(--accent)" }} />}
    </span>
  );
}

function Step({ q, sub, children }: { q: string; sub?: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-[14px]">
      <div className="flex flex-col gap-[4px]">
        <p className="m-0 font-sans text-[16px] font-semibold text-[color:var(--fg)]">{q}</p>
        {sub && <p className="m-0 text-[12.5px] leading-[1.55] text-[color:var(--fg-muted)]">{sub}</p>}
      </div>
      {children}
    </div>
  );
}

/** `from your answers`, beside a pick Help me choose carried in. */
function Source() {
  return <span className="ml-[6px] font-mono text-[9.5px] uppercase tracking-[0.08em] text-[color:var(--fg-faint)]">{copy.source}</span>;
}

/** No `[[` lookup wired: the box still draws, and a tag finds nothing. */
const noSearch = async (): Promise<NoteCardHit[] | null> => null;

/**
 * D8: the direction in the player's own words, under the strategies. Help me choose's *Describe the deck* field as shipped: the label
 * row with `optional` and the card-tag tip, the sunken TaggedBox with the `[[ ]]` key, its words and the `n / 800` counter, and the
 * caption under it. Optional: an empty box steers nothing. The box refuses a keystroke or paste that would pass the cap, as there.
 */
function DirectionField({ value, onChange, carried, search, id, pulls = false }: {
  value: string;
  onChange: (body: string) => void;
  /** The words are Help me choose's, unchanged: `from your answers` beside the label. */
  carried: boolean;
  search: (query: string) => Promise<NoteCardHit[] | null>;
  id: string;
  /** The sheet offers Take cards from your decks? (guided v2): the example names it. */
  pulls?: boolean;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const { field, picker } = useTaggedField({ value, onChange, search, max: DIRECTION_MAX_CHARS, maxTags: DIRECTION_TAGS_MAX, field: ref });
  const filled = field.text.trim() !== "";
  // Grows with its words, as Help me choose's box does: never a scroll inside the sheet's own scroll.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    if (el.scrollHeight > 0) el.style.height = `${el.scrollHeight}px`;
  }, [field.text]);
  return (
    <div className="flex flex-col gap-[9px]">
      <div className="relative flex min-h-[28px] items-center gap-[10px]">
        <label htmlFor={id} className="inline-flex items-baseline gap-[8px] font-mono text-[10px] uppercase tracking-[.14em] text-[color:var(--fg-faint)]">
          {copy.direction.label}
          <span className="font-mono text-[9.5px] normal-case tracking-[.06em] text-[color:var(--fg-locked)]">{copy.direction.optional}</span>
          {carried && <Source />}
        </label>
        <InfoTip id={`${id}-info`} lines={copy.direction.tagHelp} label={helpMeChooseCopy.intake.extra.tagHelp.infoAria} className="self-center" />
      </div>
      <div className="relative">
        <TaggedBox onInsert={picker.insertTag} open={picker.open} count={picker.count} max={DIRECTION_MAX_CHARS} fill="sunken" accent={filled ? "always" : "focus"}>
          <textarea
            ref={ref}
            id={id}
            value={field.text}
            placeholder={pulls ? copy.direction.placeholderPull : copy.direction.placeholder}
            aria-describedby={`${id}-info ${id}-caption`}
            {...picker.fieldProps}
            onChange={(e) => picker.typed(e.target.value, e.target.selectionStart)}
            onKeyDown={(e) => {
              // The list owns Escape while it is open: it closes the list, not the sheet (the dialog hook listens on `window`).
              if (picker.onKeyDown(e) && e.key === "Escape") e.stopPropagation();
            }}
            className="block min-h-[96px] w-full resize-none overflow-hidden bg-transparent p-[12px_14px_4px] text-[16px] leading-[1.55] text-[color:var(--fg)] outline-none placeholder:text-[color:var(--fg-placeholder)] md:min-h-[84px] [@media(pointer:fine)]:md:text-[14px]"
          />
        </TaggedBox>
        {picker.open && <CardTagList {...picker.list} />}
      </div>
      <p id={`${id}-caption`} className={`m-0 text-[12px] leading-[1.5] ${filled ? "text-[color:var(--fg-muted)]" : "text-[color:var(--fg-faint)]"}`}>{copy.direction.caption}</p>
    </div>
  );
}

/** D8: the words, quoted back on the confirm step: Help me choose's *You wrote* block, with a press back to the Strategy step. */
function Wrote({ text, onEdit, children }: { text: string; onEdit: () => void; children?: ReactNode }) {
  return (
    <div data-testid="guided-wrote" className="flex flex-col gap-[4px] rounded-[10px] border border-solid border-[color:var(--border)] bg-[color:var(--surface-sunken)] p-[12px]">
      <span className="flex items-center justify-between gap-[10px]">
        <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-[color:var(--fg-faint)]">{copy.cards.wrote}</span>
        <button type="button" onClick={onEdit} aria-label={copy.cards.wroteEditLabel} className="relative -my-[6px] cursor-pointer border-0 bg-transparent p-[6px] font-sans text-[12.5px] text-[color:var(--accent-text)] pointer-coarse:after:absolute pointer-coarse:after:-inset-[8px] pointer-coarse:after:content-['']">{copy.cards.wroteEdit}</button>
      </span>
      <p className="m-0 line-clamp-3 text-[13.5px] leading-[1.5] text-[color:var(--fg)] [overflow-wrap:anywhere] [text-wrap:pretty]">{`\u201c${text}\u201d`}</p>
      {children}
    </div>
  );
}

function Tracker({ picks, step, labels, onGo }: { picks: SheetPicks; step: SheetStep; labels: Record<SheetStep, string | null>; onGo: (s: SheetStep) => void }) {
  return (
    <ol className="m-0 flex flex-none list-none gap-[4px] rounded-[10px] bg-[color:var(--surface-sunken)] p-[4px]" aria-label={copy.steps.label}>
      {SHEET_STEPS.map((s, i) => {
        const here = s === step;
        const done = !here && stepDone(picks, s);
        const cls = "flex min-h-[44px] min-w-0 flex-1 items-center gap-[8px] rounded-[7px] px-[10px] py-[6px] text-left md:min-h-[40px] "
          + (here ? "border border-solid border-[color:var(--accent)] bg-[color:var(--elevated)] text-[color:var(--fg)]" : "border border-solid border-transparent text-[color:var(--fg-faint)]");
        const inner = (
          <>
            <span aria-hidden className={"flex h-[18px] w-[18px] flex-none items-center justify-center rounded-full font-mono text-[10px] "
              + (done ? "bg-[color:var(--accent)] text-[color:var(--bg)]" : "border border-solid border-[color:var(--border-strong)]")}>{done ? "✓" : i + 1}</span>
            <span className="flex min-w-0 flex-col">
              <span className={"font-mono text-[9.5px] uppercase tracking-[0.08em] " + (here ? "font-semibold text-[color:var(--fg)]" : "")}>{copy.steps[s]}</span>
              {done && labels[s] && <TrackerPick full={labels[s]} short={s === "cards" && picks.poolMode ? copy.cards.short[picks.poolMode] : null} />}
            </span>
            {here && <span className="sr-only">{copy.choosing}</span>}
          </>
        );
        return (
          <li key={s} className="flex min-w-0 flex-1" aria-current={here ? "step" : undefined}>
            {done ? <button type="button" onClick={() => onGo(s)} className={`${cls} cursor-pointer bg-transparent`}>{inner}</button> : <span className={cls}>{inner}</span>}
          </li>
        );
      })}
    </ol>
  );
}

/** Guided v2 (addendum-ready-trust S1 to S5): the commander read as the parent holds it. Absent: the shipped single pick. Failed: the answers' themes, else
 *  the single pick, else Try again. */
/** `pullDecks`: the player's decks the Cards step offers to take cards from (Hugh, 2026-12-22); absent or empty draws no box. */
/** `offered`: the commander's strategies the Strategy step offers; absent while their switch is off or when the list could not be read. */
type ReadRiders = { intro?: GuidedIntroState; pullDecks?: readonly PullDeck[]; offered?: OfferedIdeas };
export type CommanderReadState = { at: "reading" } | ({ at: "read"; read: CommanderRead } & ReadRiders) | ({ at: "failed" } & ReadRiders);
/** How it works' facts (H4, A1), carried by the commander read whether or not the read itself could be made. */
export type GuidedIntroState = { seen: boolean; art: string | null };
/** S3: a run builds toward three themes at most. */
export const THEMES_MAX = 3;
/** A theme's own id: its strategy key, or its label for a plain theme the offered strategies do not name. */
const themeId = (t: ReadyTheme) => t.key ?? `label:${t.label}`;
/** The same theme by key, or by name: the read has no key for a theme no strategy was offered for. */
const sameTheme = (a: ReadyTheme, b: ReadyTheme) => themeId(a) === themeId(b) || a.label.trim().toLowerCase() === b.label.trim().toLowerCase();
const HEAD = "m-0 font-sans text-[14px] font-semibold leading-[1.3] text-[color:var(--fg)]";
const ROW_LABEL = "font-sans text-[12px] font-medium leading-[1.3] text-[color:var(--fg-muted)] md:w-[104px] md:flex-none md:pt-[4px]";
const TEXT_PRESS = "relative cursor-pointer border-0 bg-transparent p-0 font-sans text-[12.5px] text-[color:var(--accent-text)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--accent)] pointer-coarse:after:absolute pointer-coarse:after:-inset-[12px] pointer-coarse:after:content-['']";

/** S1/S2: the read-back chips' look (words-read-back.tsx R1b) for the commander read: Themes (removable, lead first), then Built around (held). */
function ReadThemes({ commanderName, state, answered, themes, removed, onRemove, onPutBack, headRef, plan, beside, onDrop }: {
  /** The strategies picked below: a whole deck stands in the themes' place (they come back when it is removed), an addition beside whatever leads. */
  plan: IdeaView | null;
  beside: IdeaView | null;
  onDrop: (idea: IdeaView) => void;
  commanderName: string;
  /** The head takes focus after a press that unmounts its own button (×, Put back, + Add), as the words read-back does. */
  headRef: RefObject<HTMLParagraphElement | null>;
  state: { at: "reading" } | { at: "read"; read: CommanderRead };
  /** The kept themes Help me choose carried in. */
  answered: readonly ReadyTheme[];
  themes: readonly ReadyTheme[];
  removed: readonly ReadyTheme[];
  onRemove: (t: ReadyTheme) => void;
  onPutBack: () => void;
}) {
  const r = copy.read;
  const picked = (label: string, idea: IdeaView) => (
    <div className="flex flex-col gap-[7px] md:flex-row md:gap-[10px]">
      <span className={ROW_LABEL}>{label}</span>
      <span className="flex min-w-0 flex-1 items-center"><FilterChipPill chip={{ key: idea.id, label: idea.name, removeAria: r.removeAria(idea.name), onRemove: () => onDrop(idea) }} /></span>
    </div>
  );
  return (
    <div data-testid="commander-read" className="flex flex-col gap-[12px] rounded-[10px] border border-solid border-[color:var(--border)] bg-[color:var(--surface-sunken)] p-[14px]">
      <p ref={headRef} tabIndex={-1} className={`${HEAD} outline-none`}>{plan ? ideasCopy.head : state.at === "read" && state.read.themes.length === 0 ? r.headUnread : r.head(commanderName)}</p>
      {state.at === "reading" ? (
        // The read's own shapes: the theme chips, the notes and the closing line, at their heights, so little moves when it lands.
        <LoadingShapes label={r.reading(commanderName)} className="flex flex-col gap-[12px]">
          <div className="flex flex-col gap-[7px] md:flex-row md:gap-[10px]">
            <LineShape w={52} line={16} className="md:w-[104px] md:flex-none" />
            <span className="flex flex-wrap gap-[6px]">
              {[132, 108, 124].map((w) => <span key={w} className="block h-[22px] rounded-[6px] bg-[color:var(--border-strong)]" style={{ width: w }} />)}
            </span>
          </div>
          <div className="flex flex-col gap-[4px] md:flex-row md:gap-[10px]">
            <LineShape w={68} line={16} className="md:w-[104px] md:flex-none" />
            <span className="flex min-w-0 flex-1 flex-col">
              {["88%", "70%", "80%"].map((w) => <LineShape key={w} w={w} line={22} />)}
            </span>
          </div>
          <LineShape w="76%" line={18} />
        </LoadingShapes>
      ) : (
        <>
          {plan ? picked(ideasCopy.plan, plan) : <div className="flex flex-col gap-[7px] md:flex-row md:gap-[10px]">
            <span className={ROW_LABEL}>{r.themes}</span>
            {themes.length > 0 ? (
              <ul className="m-0 flex min-w-0 flex-1 list-none flex-wrap items-center gap-[6px] p-0">
                {themes.map((t) => (
                  <li key={themeId(t)} className="flex items-center">
                    <FilterChipPill chip={{
                      key: themeId(t),
                      label: t.label,
                      leading: t.key ? <span aria-hidden className="flex text-[color:var(--accent-text)]"><StrategyIcon strategy={t.key as StrategyKey} size={12} /></span> : undefined,
                      removeAria: r.removeAria(t.label),
                      onRemove: () => onRemove(t),
                    }} />
                  </li>
                ))}
              </ul>
            ) : <span role="status" className="text-[12px] leading-[1.5]" style={{ color: "var(--warning)" }}>{r.none}</span>}
          </div>}
          {beside && picked(ideasCopy.also, beside)}
          {!plan && state.read.notes.length > 0 && (
            <div className="flex flex-col gap-[4px] md:flex-row md:gap-[10px]">
              <span className={ROW_LABEL}>{r.notes}</span>
              <span className="min-w-0 flex-1 text-[12.5px] leading-[1.5] text-[color:var(--fg-body)] md:pt-[3px]"><ReadNotes notes={state.read.notes} short={state.read.notesShort} /></span>
            </div>
          )}
          <p className="m-0 text-[12px] leading-[1.5] text-[color:var(--fg-muted)]">{plan ? ideasCopy.planLine(themes.length > 0 ? listed(themes.map((t) => t.label)) : null) : answered.length > 0 ? r.lineAnswers(listed(answered.map((t) => t.label))) : r.line}</p>
          {!plan && removed.length > 0 && (
            <span className="flex flex-wrap items-baseline gap-x-[12px] gap-y-[4px] text-[12px] leading-[1.5] text-[color:var(--fg-muted)]">
              <span>{r.removed(removed.map((t) => t.label))}</span>
              <button type="button" onClick={onPutBack} className={TEXT_PRESS}>{r.putBack}</button>
            </span>
          )}
        </>
      )}
    </div>
  );
}

export function GuidedSheet({ commanderName, deckName, strategies, carry, extraKept, keeps, pending, onConfirm, onClose, direction, onDirection, searchCards = noSearch, read = { at: "idle" }, onLeaveStrategy = () => {}, onReadRemove = () => {}, onReadPutBack = () => {}, onReadRetry = () => {}, commanderRead, onCommanderReadRetry = () => {}, onIntroHide = () => {}, strategy = null }: {
  /** The commander's short name, for the strategy line. */
  commanderName: string;
  deckName: string;
  strategies: GuidedStrategy[];
  /** Help me choose's answers as picks (H2 to H4); nothing when the deck did not come from it. */
  carry: CarryIn;
  /** The commander page's picks, kept beside any build-around card (the create places them; the sharpening never cuts them). */
  extraKept: readonly string[];
  /** What the Cards step lists under `Kept cards`: the build-around card's line, and the picks' line. */
  keeps: readonly string[];
  /** The create is out. */
  pending: boolean;
  onConfirm: (picks: GuidedPicks) => void;
  onClose: () => void;
  /**
   * D8: the words, held by the new-deck screen rather than the sheet, so closing the sheet and opening it again keeps them (C9).
   * Absent, the sheet holds them itself (seeded from the carry).
   */
  direction?: string;
  onDirection?: (body: string) => void;
  /** The `[[` lookup over the catalog. */
  searchCards?: (query: string) => Promise<NoteCardHit[] | null>;
  /** Decision 9: the words read back as chips, a state the parent holds (it sends the read on `onLeaveStrategy`); the confirm waits while it is out. */
  read?: WordsReadState;
  /** Next leaves the Strategy step with these words: the parent starts a read when they changed since its last one. */
  onLeaveStrategy?: (words: string) => void;
  onReadRemove?: (chipId: string) => void;
  onReadPutBack?: () => void;
  onReadRetry?: () => void;
  /** Guided v2: the commander read, held by the parent (cached per commander); absent or failed as `CommanderReadState` says. */
  commanderRead?: CommanderReadState;
  onCommanderReadRetry?: () => void;
  /** How it works' Hide (addendum-guided-wait H4): writes the account's mark. The panel itself rides the commander read. */
  onIntroHide?: () => void;
  /** The strategy the commander page carried here: picked when the step offers it. When it doesn't, its cards are kept as ordinary picks. */
  strategy?: StrategyToBuild | null;
}) {
  const [ownPicks, setPicks] = useState(() => {
    const p = initialPicks(carry);
    return { ...p, kept: [...new Set([...p.kept, ...extraKept])] };
  });
  const [step, setStep] = useState<SheetStep>("strategy");
  // Take cards from your decks? (Hugh, 2026-12-22): the decks offered ride the commander read; a deck the words name arrives
  // selected, once per chip, so clearing it wins over the words. The read-back draws no pull chip: the start reads only the box
  // (`pullDeckIds`), so a chip for a deck the box does not offer would promise free cards the build never gets.
  // The commander's strategies (handoff items 6 to 9): at most one whole deck and one addition. Picking one changes no theme, so
  // removing it brings the step back as it was.
  const { ideas, newestAsOf, facts } = (commanderRead && commanderRead.at !== "reading" ? commanderRead.offered : undefined) ?? NO_OFFER;
  const [ideaIds, setIdeaIds] = useState<readonly string[]>(strategy ? [strategy.id] : []);
  const pickedIdeas = ideas.filter((i) => ideaIds.includes(i.id));
  const plan = pickedIdeas.find((i) => i.kind === "build") ?? null;
  const beside = pickedIdeas.find((i) => i.kind === "add") ?? null;
  // A strategy that needs a bracket sets it, over the player's own pick, which stands again once the strategy goes (Hugh, 2026-12-26).
  const setter = pickedIdeas.reduce<IdeaView | null>((top, i) => ((i.needs?.bracket ?? 0) > (top?.needs?.bracket ?? 0) ? i : top), null);
  const picks = setter?.needs ? { ...ownPicks, bracket: setter.needs.bracket } : ownPicks;
  const carried = { strategy: carry.strategyKey !== null && picks.strategyKey === carry.strategyKey, bracket: carry.bracket !== null && picks.bracket === carry.bracket, pool: carry.poolMode !== null && picks.poolMode === carry.poolMode };
  const toggleIdea = (idea: IdeaView) => setIdeaIds((ids) => ids.includes(idea.id)
    ? ids.filter((id) => id !== idea.id)
    : [...ids.filter((id) => ideas.find((i) => i.id === id)?.kind !== idea.kind), idea.id]);
  const carriedCards = strategy && !ideas.some((i) => i.id === strategy.id) ? strategy.cardIds : [];
  const offered = (commanderRead && commanderRead.at !== "reading" ? commanderRead.pullDecks : undefined) ?? NO_PULL_DECKS;
  const [pulls, setPulls] = useState<ReadonlySet<string>>(() => new Set());
  const seenPull = useRef(new Set<string>());
  const touched = useRef(new Set<string>());
  useEffect(() => {
    if (read.at !== "read" || offered.length === 0) return;
    const named = liveChips(read.read, read.removed).flatMap((c) => (c.rule.kind === "pull" && !seenPull.current.has(c.id) ? [c] : []));
    if (named.length === 0) return;
    named.forEach((c) => seenPull.current.add(c.id));
    // A deck the player already selected or cleared by hand keeps their choice.
    const ids = named.flatMap((c) => { const r = c.rule; return r.kind === "pull" && offered.some((d) => d.id === r.deckId) && !touched.current.has(r.deckId) ? [r.deckId] : []; });
    if (ids.length > 0) setPulls((s) => new Set([...s, ...ids]));
  }, [read, offered]);
  const togglePull = (id: string) => setPulls((s) => {
    touched.current.add(id); const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const shownRead: WordsReadState = read.at === "read" ? { ...read, read: { ...read.read, chips: read.read.chips.filter((c) => c.rule.kind !== "pull") } } : read;
  // How it works unmounts off the strategy step: a Hide pressed in this sheet keeps it folded on the way back (H4).
  const [introHidden, setIntroHidden] = useState(false);
  // Guided v2 (S1, S3): the read's themes start kept, lead first; an offered strategy can be added, three at most. Order is weight.
  // A failed read keeps the answers' themes; with none of those the offered strategies stand as the single pick; with neither, the
  // step reads again (`bare`).
  const unread = commanderRead?.at === "failed";
  const bare = unread && strategies.length === 0 && carry.themes.length === 0;
  const live: { at: "reading" } | { at: "read"; read: CommanderRead } | null = commanderRead?.at === "reading" || commanderRead?.at === "read" ? commanderRead
    : unread && (carry.themes.length > 0 || plan) ? { at: "read", read: { themes: [], notes: [] } } : null;
  // Null until the player changes them: the read's own themes stand, so a read that lands after the sheet opens still seeds them.
  const [themesTouched, setThemesTouched] = useState<ReadyTheme[] | null>(null);
  const [removedThemes, setRemovedThemes] = useState<ReadyTheme[]>([]);
  // One chip per theme: the first of two that share a key or a label stands (an answered theme over the read's plain one).
  const themes: ReadyTheme[] = themesTouched ?? (live?.at === "read"
    ? [...carry.themes, ...live.read.themes.map((t) => ({ label: t.label, key: t.key }))].filter((t, i, all) => all.findIndex((x) => sameTheme(x, t)) === i).slice(0, THEMES_MAX)
    : []);
  const setThemes = (f: (ts: ReadyTheme[]) => ReadyTheme[]) => setThemesTouched(f(themes));
  // ×, Put back and + Add each unmount the button pressed: focus goes to the read's head, not to the page.
  const readHead = useRef<HTMLParagraphElement>(null);
  // With no read and no themes that head goes with the plan: the strategies' own takes the focus.
  const ideasHead = useRef<HTMLHeadingElement>(null);
  const [refocusRead, setRefocusRead] = useState(0);
  useEffect(() => { if (refocusRead > 0) (readHead.current ?? ideasHead.current)?.focus(); }, [refocusRead]);
  const dialog = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  useDialogA11y(dialog, onClose, { initialFocusRef: closeRef });
  const drag = useSheetDrag(true, onClose);
  const inertRef = useInertWhileOpen(true);
  const visible = useVisualViewportFrame();
  const chosen = strategies.find((s) => s.key === picks.strategyKey) ?? null;
  const v2 = live !== null;
  // The run's strategy pick is the first kept theme with a key; plain themes alone build toward the first offer, or with none, toward the lead.
  const leadKey = !v2 || themes.length === 0 ? null : (themes.find((t) => t.key !== null)?.key ?? strategies[0]?.key ?? themeId(themes[0]!));
  // Guided v2: the lead stands as the strategy pick wherever the shipped steps read one (tracker, step checks, the confirm's picks).
  const effective = v2 ? { ...picks, strategyKey: plan ? PLAN_KEY : leadKey } : picks;
  const leadLabel = plan ? plan.name : v2 ? (themes[0]?.label ?? "") : (chosen?.label ?? "");
  const labels: Record<SheetStep, string | null> = {
    strategy: plan ? plan.name : v2 ? (themes.length > 0 ? copy.read.tracker(themes[0]!.label, themes.length - 1) : null) : chosen?.label ?? null,
    bracket: picks.bracket === null ? null : `${picks.bracket} · ${BRACKET_NAMES[picks.bracket]}`,
    cards: picks.poolMode === null ? null : picks.poolMode === "owned" ? copy.cards.own.name : picks.poolMode === "cap" ? copy.cards.buy.name : copy.cards.budget.name,
  };
  const set = (patch: Partial<SheetPicks>) => setPicks((p) => ({ ...p, ...patch }));
  const words = direction ?? picks.direction;
  const setWords = (body: string) => { if (onDirection) onDirection(body); else set({ direction: body }); };
  const wordsCarried = carry.direction !== null && words === carry.direction;
  const dirId = useId();
  // Edit unmounts its own button: focus goes to the words box once the Strategy step is back, not to the page.
  const refocus = useRef(false);
  useEffect(() => {
    if (!refocus.current || step !== "strategy") return;
    refocus.current = false;
    document.getElementById(dirId)?.focus();
  }, [step, dirId]);
  // A read only holds the confirm while its block is on screen: words cleared mid-read leave nothing to wait for.
  const reading = read.at === "reading" && directionShown(words) !== "";
  const out = (() => { const o = toGuidedPicks(effective); return o && { ...o, kept: [...new Set([...o.kept, ...carriedCards])], ...(ideas.length > 0 ? { strategies: pickedIdeas.map((i) => i.id) } : {}), direction: words.trim() === "" ? null : words, ...(v2 ? { themes } : {}), ...(commanderRead !== undefined ? { pullDeckIds: offered.flatMap((d) => (pulls.has(d.id) ? [d.id] : [])) } : {}) }; })();
  const strategyDone = v2 ? live.at === "read" && (plan !== null || (themes.length > 0 && leadKey !== null)) : stepDone(picks, "strategy");
  const removeTheme = (t: ReadyTheme) => { setThemes((ts) => ts.filter((x) => themeId(x) !== themeId(t))); setRemovedThemes((rs) => [...rs, t]); setRefocusRead((n) => n + 1); };
  // Put back returns the removed themes behind the kept ones, as far as the three allow; any that do not fit stay removed (and listed).
  const putBack = () => {
    const back = removedThemes.filter((r) => !themes.some((t) => themeId(t) === themeId(r)));
    const room = Math.max(0, THEMES_MAX - themes.length);
    setThemes((ts) => [...ts, ...back.slice(0, room)]);
    setRemovedThemes(back.slice(room));
    setRefocusRead((n) => n + 1);
  };
  const addTheme = (s: { key: string; label: string }) => {
    setThemes((ts) => (ts.length >= THEMES_MAX ? ts : [...ts, { key: s.key, label: s.label }]));
    setRemovedThemes((rs) => rs.filter((r) => r.key !== s.key));
    setRefocusRead((n) => n + 1);
  };
  const dropIdea = (idea: IdeaView) => { toggleIdea(idea); setRefocusRead((n) => n + 1); };
  // A copy only a deck selected below holds counts free. What the build keeps is the run's own rule, so the count is what it does.
  const isFree = (c: IdeaView["cards"][number]) => poolOwnership(c.availability ?? undefined, false, pulls).spare;
  const strategyCards = [...new Map(pickedIdeas.flatMap((i) => i.cards.map((c) => [c.oracleId, c] as const))).values()];
  const avoided = new Set((shownRead.at === "read" ? liveChips(shownRead.read, read.at === "read" ? read.removed : []) : []).flatMap((c) => (c.rule.kind === "avoid" ? [c.rule.oracleId] : [])));
  const strategyKept = keptStrategyCards(
    pickedIdeas, { mode: picks.poolMode ?? "cap", bracket: picks.bracket ?? 5, budgetCents: picks.poolMode === "budget" ? budgetCents(picks.budgetText) : null, first: picks.kept },
    (id) => strategyCards.some((c) => c.oracleId === id && isFree(c)), (id) => (avoided.has(id) ? undefined : facts[id]),
  );
  const strategyOwned = strategyCards.filter(isFree).length;
  const ideaGroup = ideas.length > 0 && (
    <div data-testid="less-obvious" className="flex flex-col gap-[8px]">
      <div className="flex items-center gap-[8px]"><h4 ref={ideasHead} tabIndex={-1} className={`m-0 font-normal outline-none ${GROUP_LABEL}`}>{strategyIdeasCopy.less}</h4><AiLabel /></div>
      <p className="-mt-[4px] mb-[2px] m-0 text-[12.5px] leading-[1.5] text-[color:var(--fg-muted)]">{ideasCopy.sub}</p>
      <HoverPreviewProvider className="flex flex-col gap-[8px]">
        {ideas.map((i) => <IdeaCard key={i.id} idea={i} newestAsOf={newestAsOf} pick={{ on: ideaIds.includes(i.id), free: i.cards.filter(isFree).length, press: () => toggleIdea(i) }} />)}
      </HoverPreviewProvider>
    </div>
  );
  const body = useDiscardedScroll<HTMLDivElement>([step]);
  const idx = SHEET_STEPS.indexOf(step);
  const last = step === "cards";
  const nextLabel = step === "strategy" ? copy.next.bracket : copy.next.cards;

  return (
    <div ref={inertRef} className={`fixed inset-0 ${VV_FRAME} z-50 flex flex-col justify-end md:justify-center md:px-[16px]`} style={visible}>
      <div aria-hidden="true" onClick={onClose} className="absolute inset-0 bg-[rgba(16,13,10,0.74)]" />
      <div ref={dialog} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1} style={drag.style} className={`anim-sheet-in-phone relative z-10 mx-auto flex h-[calc(100dvh-24px)] w-full flex-col gap-[14px] overflow-hidden rounded-[16px_16px_0_0] border border-solid border-[color:var(--border-strong)] bg-[color:var(--surface)] p-[10px_18px_18px] ${HELD_WIDE} md:max-w-[720px] md:rounded-[14px] md:p-[24px_24px_20px]`}>
        <SheetGrabber handlers={drag.handle} className={GRAB_AREA} />
        <div className="flex flex-none items-start justify-between gap-[12px]">
          <h2 id={titleId} className="m-0 min-w-0 flex-1 font-display text-[20px] font-normal text-[color:var(--fg)]">{copy.title(deckName)}</h2>
          <button ref={closeRef} type="button" onClick={onClose} aria-label={copy.close} className="-mr-[10px] -mt-[10px] flex h-[44px] w-[44px] flex-none cursor-pointer items-center justify-center border-0 bg-transparent p-0 text-[15px] text-[color:var(--fg-muted)]">{"✕"}</button>
        </div>
        <Tracker picks={effective} step={step} labels={labels} onGo={setStep} />
        <div className="relative flex min-h-0 flex-1 flex-col">
          <div ref={body} className="-m-[6px] flex min-h-0 flex-1 flex-col gap-[16px] overflow-y-auto overflow-x-hidden p-[6px]">
            {/* The intro lands with the read: a bar the height of its folded line holds the place. A first visit's open panel is taller,
                and nothing knows that until the read lands. */}
            {step === "strategy" && commanderRead?.at === "reading" && (
              <span aria-hidden data-guided-intro="loading" className="anim-skeleton block h-[56px] flex-none rounded-[12px] border border-solid border-[color:var(--border)] bg-[color:var(--elevated)] md:h-[44px]" />
            )}
            {step === "strategy" && (commanderRead?.at === "read" || commanderRead?.at === "failed") && commanderRead.intro && (
              <GuidedIntro initiallyOpen={!commanderRead.intro.seen && !introHidden} commanderName={commanderName} art={commanderRead.intro.art} onHide={() => { setIntroHidden(true); onIntroHide(); }} />
            )}
            {step === "strategy" && (
              <Step q={copy.strategy.q} sub={unread && (v2 || bare) ? undefined : v2 ? copy.read.sub(commanderName) : copy.strategy.sub(commanderName)}>
                {live?.at === "read" && ideas.length > 0 && !plan && <span className={`-mb-[4px] ${GROUP_LABEL}`}>{strategyIdeasCopy.typical}</span>}
                {live && (
                  <ReadThemes plan={plan} beside={beside} onDrop={dropIdea} headRef={readHead} commanderName={commanderName} state={live} answered={themes.filter((t) => carry.themes.some((c) => c.key === t.key))} themes={themes} removed={removedThemes} onRemove={removeTheme} onPutBack={putBack} />
                )}
                {bare && (
                  <p role="status" className="m-0 flex flex-wrap items-baseline gap-x-[10px] font-mono text-[11px] leading-[1.5]" style={{ color: "var(--warning)" }}>
                    {copy.read.unread(commanderName)}<button type="button" onClick={() => { onCommanderReadRetry(); setRefocusRead((n) => n + 1); }} className={TEXT_PRESS}>{copy.read.readAgain}</button>
                  </p>
                )}
                {!v2 && !bare && <div role="radiogroup" aria-label={copy.strategy.q} className="grid gap-[10px] md:grid-cols-2">
                  {strategies.map((s) => {
                    const on = s.key === picks.strategyKey;
                    const shown = s.backing.slice(0, 3);
                    return (
                      <button key={s.key} type="button" role="radio" aria-checked={on} onClick={() => set({ strategyKey: s.key })} className={`${OPTION}flex-col ${on ? ON : OFF}`}>
                        <span className="flex items-start gap-[10px]">
                          <span className="flex h-[32px] w-[32px] flex-none items-center justify-center rounded-full bg-[color:var(--elevated)] text-[color:var(--accent-text)]"><StrategyIcon strategy={s.key as StrategyKey} size={18} /></span>
                          <span className="flex min-w-0 flex-1 flex-col gap-[3px]">
                            <span className="font-sans text-[14px] font-semibold text-[color:var(--fg)]">{s.label}{on && carried.strategy && <Source />}</span>
                            <span className="font-mono text-[10.5px] text-[color:var(--fg-faint)]">{copy.strategy.count(s.backing.length)}</span>
                          </span>
                          <Radio on={on} />
                        </span>
                        <span className="text-[12.5px] leading-[1.5] text-[color:var(--fg-body)]">{s.blurb}</span>
                        <span className="text-[11.5px] leading-[1.5] text-[color:var(--fg-muted)]">
                          {shown.map((c) => c.name).join(" · ")}{s.backing.length > shown.length ? ` · ${copy.strategy.more(s.backing.length - shown.length)}` : ""}
                        </span>
                      </button>
                    );
                  })}
                </div>}
                {/* One place, whatever the step draws around it: picking a plan changes that, and the press must not remount. */}
                {ideaGroup}
                {live?.at === "read" && !plan && (() => {
                  const offered = strategies.filter((s) => !themes.some((t) => t.key === s.key));
                  const full = themes.length >= THEMES_MAX;
                  if (offered.length === 0) return null;
                  return (
                    <div className="flex flex-col gap-[8px]">
                      <span className="flex flex-wrap items-baseline justify-between gap-x-[10px]">
                        <span className="font-mono text-[10px] uppercase tracking-[.14em] text-[color:var(--fg-faint)]">{copy.read.add}</span>
                        {full && <span className="text-[11.5px] leading-[1.45] text-[color:var(--fg-muted)]">{copy.read.full}</span>}
                      </span>
                      <div className="grid gap-[10px] md:grid-cols-2">
                        {offered.map((s) => {
                          const shown = s.backing.slice(0, 3);
                          return (
                            <button key={s.key} type="button" disabled={full} aria-label={copy.read.addAria(s.label)} onClick={() => addTheme(s)} className={`${OPTION}flex-col ${OFF} disabled:cursor-default ${UNAVAILABLE_OUTLINED}`}>
                              <span className="flex items-start gap-[10px]">
                                <span className="flex h-[32px] w-[32px] flex-none items-center justify-center rounded-full bg-[color:var(--elevated)] text-[color:var(--accent-text)]"><StrategyIcon strategy={s.key as StrategyKey} size={18} /></span>
                                <span className="flex min-w-0 flex-1 flex-col gap-[3px]">
                                  <span className="font-sans text-[14px] font-semibold text-[color:var(--fg)]">{s.label}</span>
                                  <span className="font-mono text-[10.5px] text-[color:var(--fg-faint)]">{copy.strategy.count(s.backing.length)}</span>
                                </span>
                                <span aria-hidden className="mt-[2px] font-sans text-[12.5px] font-semibold text-[color:var(--accent-text)]">{`+ ${copy.read.addPress}`}</span>
                              </span>
                              <span className="text-[12.5px] leading-[1.5] text-[color:var(--fg-body)]">{s.blurb}</span>
                              <span className="text-[11.5px] leading-[1.5] text-[color:var(--fg-muted)]">{shown.map((c) => c.name).join(" · ")}{s.backing.length > shown.length ? ` · ${copy.strategy.more(s.backing.length - shown.length)}` : ""}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })()}
                <DirectionField id={dirId} value={words} onChange={setWords} carried={wordsCarried} search={searchCards} pulls={commanderRead !== undefined} />
              </Step>
            )}
            {step === "bracket" && (
              <Step q={copy.bracket.q} sub={setter?.needs ? ideasCopy.bracketSet(setter.name, BRACKET_NAMES[setter.needs.bracket]) : copy.bracket.sub}>
                {setter && <button type="button" onClick={() => setStep("strategy")} className="-mt-[6px] min-h-[44px] cursor-pointer self-start border-0 bg-transparent p-0 font-sans text-[13px] text-[color:var(--accent-text)] underline underline-offset-2 md:min-h-[24px]">{ideasCopy.change}</button>}
                <div role="radiogroup" aria-label={copy.bracket.q} className="flex flex-col gap-[8px]">
                  {([...BRACKET_TARGETS, ...(setter?.needs?.bracket === 5 ? [5 as const] : [])] as const).map((b) => {
                    const on = b === picks.bracket;
                    const ink = bracketInk(b);
                    return (
                      <button key={b} type="button" role="radio" aria-checked={on} disabled={setter !== null && !on} onClick={() => { if (setter === null && b !== 5) set({ bracket: b }); }} data-bracket={b} className={`${OPTION}items-start ${on ? "" : OFF} disabled:cursor-default ${UNAVAILABLE_OUTLINED}`}
                        // eslint-disable-next-line no-restricted-syntax -- background and border follow the picked rank's ink; genuinely dynamic
                        style={on ? { background: `color-mix(in oklab, ${ink} 12%, var(--surface))`, borderColor: ink } : undefined}>
                        <BracketMark bracket={b} px={26} />
                        <span className="flex min-w-0 flex-1 flex-col gap-[2px]">
                          <span className="text-[13px] font-semibold text-[color:var(--fg)]">{BRACKET_NAMES[b]}{on && carried.bracket && <Source />}</span>
                          <span className="text-[12.5px] leading-[1.5] text-[color:var(--fg-body)]">{b === 5 ? ideasCopy.unlimited(setter!.needs!.past, setter!.name) : copy.bracket.blurbs[b]}</span>
                        </span>
                        <Radio on={on} />
                      </button>
                    );
                  })}
                </div>
              </Step>
            )}
            {step === "cards" && (
              <Step q={copy.cards.q} sub={copy.cards.sub}>
                <div role="radiogroup" aria-label={copy.cards.q} className="flex flex-col gap-[8px]">
                  {([["owned", copy.cards.own], ["cap", copy.cards.buy], ["budget", copy.cards.budget]] as const).map(([mode, c]) => {
                    const on = picks.poolMode === mode;
                    return (
                      <button key={mode} type="button" role="radio" aria-checked={on} onClick={() => set({ poolMode: mode })} className={`${OPTION}items-start ${on ? ON : OFF}`}>
                        <span className="flex min-w-0 flex-1 flex-col gap-[3px]">
                          <span className="text-[13px] font-semibold text-[color:var(--fg)]">{c.name}{on && carried.pool && <Source />}</span>
                          <span className="text-[12.5px] leading-[1.5] text-[color:var(--fg-body)]">{c.line}</span>
                          {mode === "owned" && strategyOwned < strategyCards.length && <span className="text-[12.5px] leading-[1.5] text-[color:var(--fg)]">{ideasCopy.ownLine(strategyOwned, strategyCards.length)}</span>}
                        </span>
                        <Radio on={on} />
                      </button>
                    );
                  })}
                </div>
                {picks.poolMode === "budget" && (
                  <label className="flex flex-col gap-[6px]">
                    <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-[color:var(--fg-faint)]">{copy.cards.budgetLabel}</span>
                    <input
                      inputMode="numeric"
                      value={picks.budgetText}
                      onChange={(e) => set({ budgetText: e.target.value })}
                      aria-invalid={picks.budgetText !== "" && !stepDone(picks, "cards")}
                      aria-describedby="guided-budget-error"
                      className="h-[44px] w-full rounded-[8px] border border-solid border-[color:var(--border-strong)] bg-[color:var(--surface-sunken)] px-[12px] font-mono text-[16px] [@media(pointer:fine)]:text-[14px] text-[color:var(--fg)] md:h-[40px]"
                    />
                    <span id="guided-budget-error" role="status" className="font-mono text-[11px]" style={{ color: "var(--warning)" }}>
                      {picks.budgetText !== "" && !stepDone(picks, "cards") ? copy.cards.budgetError : ""}
                    </span>
                  </label>
                )}
                {commanderRead !== undefined && offered.length > 0 && <PullDecksBox decks={offered} selected={pulls} onToggle={togglePull} />}
                {directionShown(words) !== "" && (
                  <Wrote text={directionShown(words)} onEdit={() => { setStep("strategy"); refocus.current = true; }}>
                    <WordsReadBack state={shownRead} onRemove={onReadRemove} onPutBack={onReadPutBack} onRetry={onReadRetry} />
                  </Wrote>
                )}
                {(keeps.length > 0 || pickedIdeas.length > 0 || carriedCards.length > 0) && (
                  <div className="flex flex-col gap-[4px] rounded-[10px] border border-solid border-[color:var(--border)] bg-[color:var(--surface-sunken)] p-[12px]">
                    <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-[color:var(--fg-faint)]">{copy.cards.keeps}</span>
                    <ul className="m-0 list-none p-0 text-[12.5px] leading-[1.55] text-[color:var(--fg-body)]">
                      {keeps.map((k) => <li key={k}>{k}</li>)}
                      {carriedCards.length > 0 && <li>{copy.cards.picks(carriedCards.length)}</li>}
                      {pickedIdeas.map((i) => <li key={i.id}>{ideasCopy.keeps(i.cards.filter((c) => strategyKept.has(c.oracleId)).length, i.cards.length, i.name)}</li>)}
                    </ul>
                    <p className="m-0 text-[12px] text-[color:var(--fg-muted)]">{copy.cards.keepsLine}</p>
                  </div>
                )}
              </Step>
            )}
          </div>
        </div>
        <div className={FOOT}>
          <div className="flex gap-[8px] md:order-2 md:flex-row-reverse">
            {last ? (
              <button type="button" disabled={out === null || reading} {...waiting(pending)} onClick={() => !pending && out && onConfirm(out)} className={`${ACCENT_PRESS} flex-[2] md:flex-none`}>
                <SteadyLabel hold={[plan ? ideasCopy.confirm : copy.confirm.press(leadLabel), copy.confirm.pressing]}>{pending ? copy.confirm.pressing : plan ? ideasCopy.confirm : copy.confirm.press(leadLabel)}</SteadyLabel>
              </button>
            ) : (
              <button type="button" disabled={step === "strategy" ? !strategyDone : !stepDone(picks, step)} onClick={() => { if (step === "strategy") onLeaveStrategy(words); setStep(SHEET_STEPS[idx + 1]); }} className={`${ACCENT_PRESS} flex-[2] md:flex-none`}>{nextLabel}</button>
            )}
            {idx > 0 && <button type="button" {...held(pending)} onClick={() => !pending && setStep(SHEET_STEPS[idx - 1])} className={`${GHOST_PRESS} flex-1 md:flex-none`}>{copy.back}</button>}
          </div>
          <p className={FOOT_LINE}>{last ? (reading ? wordsReadCopy.footReading : <CreditsText text={v2 ? copy.confirm.lineV2 : copy.confirm.line} />) : null}</p>
        </div>
      </div>
    </div>
  );
}
