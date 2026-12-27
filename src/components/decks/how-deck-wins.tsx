"use client";

import { Fragment, useEffect, useId, useRef, useState } from "react";

import { howDeckWinsCopy as copy } from "../../lib/copy/how-deck-wins";
import type { DeckMutationResult } from "../../lib/decks/mutation-result";
import { plainText } from "../../lib/decks/notes-body";
import type { WinPlan } from "../../lib/how-deck-wins/plan";
import { WIN_NOTE_MAX } from "../../lib/how-deck-wins/words";
import { captureClientError } from "../../lib/sentry/capture-client";
import { CardSet } from "../cards/card-detail-context";
import { GhostButton, PrimaryButton } from "../ui/button";
import { BUSY_HOST, BusyEdge, held, waiting } from "../ui/pending-mark";
import { SteadyLabel } from "../ui/steady-label";
import { BandText } from "./deck-box";
import { DeckDescriptionField } from "./deck-description-field";
import type { FindingArt } from "./receipt-modal";
import { useNamedArt } from "./synopsis-overview";
import { CardImage } from "./synopsis-stages";

/**
 * "How this deck wins", the full Overview's section under its paragraph (handoff `design_handoff_the99_how_this_deck_wins`, behind `HOW_DECK_WINS_ENABLED`): the plan
 * the Overview was written with, over its groups of cards. The player never edits the paragraph. "Did we miss something?" opens a note in place:
 * saving is free and writes nothing here, both Tuning tools read it at once, and the banner above offers Re-analyze until the Overview has read it.
 */
export function HowDeckWins({ plan, art, note, themes = [], onSave, draft = null, onDraft, onRefusedAway, opensOnNote = false, readOnly = false }: {
  /** Null leaves the note alone in the section: the Overview was written without a plan, and the note still steers both tools. */
  plan: WinPlan | null;
  art: FindingArt;
  /** The player's saved note; null or empty is none. */
  note: string | null;
  /** What the player picked in Guided build, lead first; empty for any other deck. */
  themes?: readonly string[];
  /** Absent only where `readOnly` is set. */
  onSave?: (value: string) => Promise<DeckMutationResult>;
  /** Words typed and not saved when the full Overview was last closed: the note opens on them again. */
  draft?: string | null;
  /** The words the note is left with when the full Overview closes over it, or null once they are saved. */
  onDraft?: (value: string | null) => void;
  /** A save refused once the full Overview has closed: there is no field left to say it under. */
  onRefusedAway?: (message: string) => void;
  /** The preview screens' open note. */
  opensOnNote?: boolean;
  /** The plan alone, with the line on what reads it: no note and no way to write one (the landing demo). */
  readOnly?: boolean;
}) {
  const id = useId();
  const [editing, setEditing] = useState(opensOnNote || draft !== null);
  // The note as this page last saved it, drawn until the page's own read answers with it.
  const [saved, setSaved] = useState<{ value: string; over: string | null } | null>(null);
  const shown = (saved && saved.over === note ? saved.value : note ?? "").trim();
  const [announced, setAnnounced] = useState("");
  const opener = useRef<HTMLButtonElement>(null);
  const returning = useRef(false);
  // The editor's own controls leave with it, so focus goes back to the link that opened it.
  useEffect(() => {
    if (editing || !returning.current) return;
    returning.current = false;
    opener.current?.focus();
  }, [editing]);
  const close = () => { returning.current = true; setEditing(false); };
  const open = () => { setAnnounced(""); setEditing(true); };
  return (
    <section aria-labelledby={id} data-testid="how-deck-wins" className="flex flex-col gap-[11px] border-t border-[color:var(--border)] pt-[18px] md:gap-[12px] md:pt-[20px]">
      <h3 id={id} className="m-0 font-display text-[16px] font-semibold leading-[1.2] text-[color:var(--fg)] md:text-[17px]"><BandText text={copy.box.title} /></h3>
      {plan ? (
        <div className="flex flex-col">
          {themes.length > 0 ? <BuiltAround themes={themes} /> : null}
          <p className="m-0 text-[13.5px] leading-[1.65] text-[color:var(--fg-body)] [text-wrap:pretty] md:text-[14.5px] md:leading-[1.7]">{plan.text}</p>
          <div className="mt-[14px] grid grid-cols-2 gap-[10px] md:gap-[12px]">
            {plan.parts.map((part) => (
              <div key={part.label} className="flex min-w-0 flex-col gap-[8px] rounded-[10px] border border-[color:var(--border)] bg-[var(--surface-sunken)] p-[8px] md:gap-[10px] md:p-[12px]">
                <span className="truncate font-mono text-[10px] font-medium uppercase leading-[1.35] tracking-[0.1em] text-[color:var(--fg-body)] max-md:tracking-[0.06em]">{part.label}</span>
                <CardSet cards={part.cards.map((c) => ({ ...c, imageUri: art.get(c.oracleId)?.imageUri ?? null }))}>
                  <div className="@container flex gap-[6px]">
                    {part.cards.map((c) => <CardImage key={c.oracleId} oracleId={c.oracleId} name={c.name} art={art} className={THUMB} />)}
                  </div>
                </CardSet>
              </div>
            ))}
          </div>
        </div>
      ) : null}
      <div>
        {readOnly ? (
          <p className={SAYS}>{copy.box.usesPlan}</p>
        ) : editing && onSave ? (
          <NoteEditor
            note={shown}
            draft={draft}
            onDraft={onDraft}
            onRefusedAway={onRefusedAway}
            focus={!opensOnNote && draft === null}
            onSave={onSave}
            onSaved={(value) => { setSaved({ value, over: note }); setAnnounced(copy.announceSaved); close(); }}
            onCancel={close}
          />
        ) : shown ? (
          <div className="flex flex-col gap-[4px]">
            <div className="flex items-center justify-between gap-[12px]">
              <span className="font-mono text-[10px] font-medium uppercase tracking-[0.1em] text-[color:var(--fg-faint)]">{copy.box.yourNote}</span>
              <button ref={opener} type="button" onClick={open} className={`${LINK} -my-[12px] flex-none md:my-0`}>{copy.box.change}</button>
            </div>
            <p className="m-0 truncate text-[13px] leading-[1.55] text-[color:var(--fg-body)]">{shown}</p>
            <p className={SAYS}>{copy.box.usesNote}</p>
          </div>
        ) : (
          <div className="flex flex-col gap-x-[20px] md:flex-row md:items-center md:justify-between">
            <p className={SAYS}>{plan ? copy.box.usesPlan : null}</p>
            <button ref={opener} type="button" onClick={open} className={`${LINK} flex-none text-left`}>{copy.box.ask}</button>
          </div>
        )}
        <span role="status" className="sr-only">{announced}</span>
      </div>
    </section>
  );
}

/** The section as the deck page passes it, its cards drawn from the page's own art and the Overview read's. */
export function DeckWinsBox({ art, otherArt, ...box }: Omit<Parameters<typeof HowDeckWins>[0], "opensOnNote"> & { otherArt: Record<string, string | null> }) {
  return <HowDeckWins {...box} art={useNamedArt(art, otherArt)} />;
}

const LINK = "w-fit min-h-[44px] cursor-pointer font-mono text-[11.5px] text-[color:var(--accent-text)] transition-colors hover:text-[color:var(--accent-hover)] md:min-h-0";
const SAYS = "m-0 min-[360px]:whitespace-nowrap text-[12px] leading-[1.5] text-[color:var(--fg-muted)] md:text-[12.5px]";
const BUTTON = "inline-flex min-h-[44px] flex-1 items-center justify-center rounded-[8px] px-[16px] text-[13px] md:min-h-[36px] md:flex-none";

/** A group's card: 48px wide on a phone and 72px from `md`, and smaller where three of them would not fit the box (the landing demo's column, a narrow phone). */
const THUMB = "aspect-[48/67] w-[min(48px,calc((100cqw-12px)/3))] md:aspect-[72/100] md:w-[min(72px,calc((100cqw-12px)/3))]";

function BuiltAround({ themes }: { themes: readonly string[] }) {
  const { lead, comma, and, end } = copy.box.builtAround;
  return (
    <p className="m-0 mb-[10px] text-[12.5px] leading-[1.5] text-[color:var(--fg-muted)]">
      {lead}
      {themes.map((theme, i) => (
        <Fragment key={theme}>
          {i === 0 ? "" : i < themes.length - 1 ? comma : themes.length > 2 ? `${comma.trim()}${and}` : and}
          <b className="font-semibold text-[color:var(--fg)]">{theme}</b>
        </Fragment>
      ))}
      {end}
    </p>
  );
}

/** The note, open in place. Save is a Waits press: the words stay put while it is out, and a refusal keeps them under its line. */
function NoteEditor({ note, draft: kept, onDraft, onRefusedAway, focus, onSave, onSaved, onCancel }: {
  note: string;
  draft: string | null;
  onDraft?: (value: string | null) => void;
  onRefusedAway?: (message: string) => void;
  focus: boolean;
  onSave: (value: string) => Promise<DeckMutationResult>;
  onSaved: (value: string) => void;
  onCancel: () => void;
}) {
  const [draft, setDraft] = useState(kept ?? note);
  const [saving, setSaving] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);
  const changed = draft.trim() !== note;
  // CLOSING THE FULL OVERVIEW NEVER DROPS TYPED WORDS: they are handed up as the editor leaves, and only a save or Cancel lets go of them. A save
  // refused after the close is said by the page, and the note opens on its words again.
  const leaving = useRef<string | null>(null);
  const handUp = useRef(onDraft);
  const gone = useRef(false);
  useEffect(() => { handUp.current = onDraft; leaving.current = changed ? draft : null; });
  useEffect(() => {
    gone.current = false;
    return () => { gone.current = true; handUp.current?.(leaving.current); };
  }, []);
  const save = async () => {
    if (saving || !changed) return;
    setSaving(true);
    setRefused(null);
    const result = await onSave(draft.trim()).catch((error): DeckMutationResult => {
      captureClientError("deck.win-note", error);
      return { ok: false, message: copy.refused };
    });
    setSaving(false);
    if (result.ok) {
      leaving.current = null;
      handUp.current?.(null);
      onSaved(plainText(draft).trim());
    } else if (gone.current) onRefusedAway?.(result.message);
    else setRefused(result.message);
  };
  return (
    <div className="flex flex-col gap-[10px] py-[4px]">
      <DeckDescriptionField
        value={draft}
        onChange={setDraft}
        onBlur={() => {}}
        saving={saving}
        refused={refused}
        inBox
        focus={focus}
        ask={{ label: copy.box.ask, help: copy.box.help, placeholder: copy.question.placeholder, maxLength: WIN_NOTE_MAX, warnAt: WIN_NOTE_MAX - 20 }}
      />
      <div className="flex gap-[10px]">
        <PrimaryButton className={`${BUSY_HOST} ${BUTTON}`} disabled={!changed && !saving} {...waiting(saving)} onClick={() => void save()}>
          <SteadyLabel hold={[copy.box.save, copy.box.saving]}>{saving ? copy.box.saving : copy.box.save}</SteadyLabel>
          <BusyEdge busy={saving} />
        </PrimaryButton>
        <GhostButton className={`${BUTTON} font-medium`} {...held(saving)} onClick={() => { if (saving) return; leaving.current = null; onCancel(); }}>{copy.box.cancel}</GhostButton>
      </div>
    </div>
  );
}
