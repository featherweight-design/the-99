"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { addNote, deleteNote, setNoteDone } from "../../../app/decks/notes-actions";
import { DeckRefusalToast } from "../token-refusal-toast";
import { deckNotesCopy, NOTES_PER_DECK, NOTES_SHOWN } from "../../../lib/copy/deck-notes";
import type { DeckNotesView, NotesResult, NoteView } from "../../../lib/decks/notes-types";
import { serialize, type Picked } from "../../../lib/decks/notes-field";
import { NoteField, type DeckCardOption } from "./note-field";
import { formatNoteDate, NoteRow } from "./note-row";
import { NotesMark } from "./notes-mark";
import { Chevron } from "../../ui/chevron";
import { captureEngagement } from "../../../lib/analytics/posthog";

/**
 * The Notes view of Your deck (the third `DeckPanel` value). One frame, empty or not: the Notes mark, its
 * heading and its pitch; then the input, or the cap line at 100 notes (open and done together); the open
 * notes newest first, six and then `Show all N`; `Done (N)`, closed by default on every visit. It reads from
 * the page's payload, so a write's revalidation redraws it.
 *
 * Mark done, Reopen and Delete are Instant presses: the move is drawn at the press (`anticipated`), the action
 * runs behind it, and a refusal takes the move back and says why where the row is then (error-placement W3: a
 * line under the row; W4: the deck toast when the row is back under a closed Done or past `Show all`).
 */
export function DeckNotesPanel({
  deckId, notes: fromPage, deckCards,
}: {
  deckId: string;
  notes: DeckNotesView;
  deckCards: readonly DeckCardOption[];
}) {
  // The freshest view seen, by when the server read it. A write's action returns the notes it just read, and
  // the page's own payload can land before OR after that: an older one (an earlier refresh arriving late)
  // must not put the notes back as they were. Adjusting state during render, so the older one never paints.
  const [notes, setNotes] = useState(fromPage);
  if (fromPage.readAt > notes.readAt) setNotes(fromPage);
  const adopt = (r: NotesResult) => {
    if (r.ok && r.notes) {
      const next = r.notes;
      setNotes((prev) => (next.readAt >= prev.readAt ? next : prev));
    }
  };
  // The move each Instant press anticipates, keyed by note. An entry draws only while the notes still hold the
  // state its press started from, so the server's own answer is what draws once it lands.
  const [anticipated, setAnticipated] = useState<ReadonlyMap<string, Anticipated>>(new Map());
  const [refusal, setRefusal] = useState<{ key: number; message: string; detail: string } | null>(null);
  // R4: a row's refusal line stays until that row's next press.
  const [rowRefusal, setRowRefusal] = useState<{ id: string; message: string } | null>(null);
  const shown = useMemo(() => anticipate(notes, anticipated), [notes, anticipated]);
  const total = shown.open.length + shown.done.length;
  const atCap = total >= NOTES_PER_DECK;
  const [text, setText] = useState("");
  const [picked, setPicked] = useState<Picked>(new Map());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showAllOpen, setShowAllOpen] = useState(false);
  const [doneOpen, setDoneOpen] = useState(false);
  const [showAllDone, setShowAllDone] = useState(false);
  const [announce, setAnnounce] = useState("");
  // What a press handler reads when the answer lands later than the render it was made in.
  const view = useRef({ notes, doneOpen, showAllOpen, showAllDone });
  useEffect(() => { view.current = { notes, doneOpen, showAllOpen, showAllDone }; });
  // Rows inside their done beat: a second press on the box while it plays sends nothing.
  const flying = useRef(new Set<string>());
  const sectionRef = useRef<HTMLElement>(null);
  const doneToggle = useRef<HTMLButtonElement>(null);
  // N7: where focus goes when the pressed row leaves its list: the next row's box, else the previous, else the Done toggle.
  const handoff = useRef<{ el: Element; to: string | null } | null>(null);
  const inFlight = useRef(false);
  // Every write this panel makes goes down ONE queue. Two writes in flight at once each answer with the notes
  // as THEY read them, and a read that began first can finish last, so the panel would show a state that
  // undoes the other write. One at a time, each answer follows the write before it.
  const chain = useRef<Promise<unknown>>(Promise.resolve());
  const queued = useRef(0);
  const enqueue = <T,>(fn: () => Promise<T>): Promise<T> => {
    // Starts at once when nothing is ahead of it; waits its turn otherwise.
    const next = queued.current === 0 ? fn() : chain.current.then(fn, fn);
    queued.current += 1;
    chain.current = next.then(() => undefined, () => undefined).then(() => { queued.current -= 1; });
    return next;
  };

  // What the field holds now, for the answer to compare against what was sent (a Waits press keeps the field editable).
  const typed = useRef("");
  const submit = async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError(null);
    // Trimmed on save (A4): a pick leaves a trailing space.
    const sent = text;
    const body = serialize(text, picked).trim();
    try {
      const r = await enqueue(() => addNote(deckId, body).catch((): NotesResult => {
        // silent-catch: expected: refusal: a thrown write is shown as the add refusal under the field, the words kept.
        return { ok: false, message: deckNotesCopy.add.refused };
      }));
      adopt(r);
      if (r.ok) {
        // Clear only if the reader has not typed since the press; words typed while waiting stay.
        if (typed.current === sent) {
          setText("");
          setPicked(new Map());
        }
        setAnnounce(deckNotesCopy.announce.added);
        captureEngagement("feature_used", { feature: "deck_notes" });
      } else {
        setError(r.message);
      }
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };

  const planFocus = (id: string) => {
    const rowEl = sectionRef.current?.querySelector(`[data-note-id="${id}"]`);
    if (!rowEl || !rowEl.contains(document.activeElement)) return;
    const rows = [...(rowEl.parentElement?.children ?? [])];
    const near = rows[rows.indexOf(rowEl) + 1] ?? rows[rows.indexOf(rowEl) - 1];
    handoff.current = { el: rowEl, to: near?.getAttribute("data-note-id") ?? null };
  };
  useEffect(() => {
    const h = handoff.current;
    if (!h || h.el.isConnected) return;
    handoff.current = null;
    const box = h.to ? sectionRef.current?.querySelector<HTMLElement>(`[data-note-id="${h.to}"] [aria-checked]`) : null;
    (box ?? doneToggle.current ?? sectionRef.current?.querySelector<HTMLElement>("textarea, [role=\"combobox\"]"))?.focus();
  });

  const settle = (id: string, at: number, apply: (p: Anticipated) => Anticipated | null) =>
    setAnticipated((m) => {
      const p = m.get(id);
      if (!p || p.at !== at) return m;
      const next = new Map(m);
      const q = apply(p);
      if (q) next.set(id, q); else next.delete(id);
      return next;
    });
  const press = (note: NoteView, to: Anticipated["to"], act: () => Promise<NotesResult>, said: string, fallback: string) => {
    // One press per note until its answer lands: a second press (the beat, or the row remounted under its new group) sends nothing.
    if (flying.current.has(note.id)) return;
    flying.current.add(note.id);
    const at = Date.now();
    const toDone = to === "done";
    // The press stays claimed until the answer is in and, for Mark done, the beat is over too.
    let waiting = toDone ? 2 : 1;
    const release = () => { if (--waiting === 0) flying.current.delete(note.id); };
    setAnticipated((m) => new Map(m).set(note.id, { to, at, beat: toDone, ok: false }));
    if (toDone) {
      setTimeout(() => {
        // The answer may have landed during the beat: then the row moves now. Otherwise it moves and waits for the answer.
        settle(note.id, at, (p) => (p.ok ? null : { ...p, beat: false }));
        release();
      }, DONE_BEAT_MS);
    }
    planFocus(note.id);
    setAnnounce(said);
    setRowRefusal((r) => (r?.id === note.id ? null : r));
    // error-placement W3/W4: judged by where the row is once it is back. On screen it carries the shipped
    // MutationError under it; under a closed Done, past Show all, or gone, nothing holds a line, so the deck toast names it.
    const refuse = (message: string) => {
      handoff.current = null;
      setAnnounce(message);
      settle(note.id, at, () => null);
      const v = view.current;
      // Where the row sits is the server's list, not the drawn copy the press was made on.
      const wasDone = v.notes.done.some((n) => n.id === note.id);
      const i = (wasDone ? v.notes.done : v.notes.open).findIndex((n) => n.id === note.id);
      const onScreen = i >= 0 && (!wasDone || v.doneOpen) && (i < NOTES_SHOWN || (wasDone ? v.showAllDone : v.showAllOpen));
      if (onScreen) setRowRefusal({ id: note.id, message });
      else setRefusal({ key: Date.now(), message, detail: deckNotesCopy.row.refusedDetail(plainOf(note)) });
    };
    void enqueue(() => act().catch((): NotesResult => {
      // silent-catch: expected: refusal: a thrown write is shown as this press's refusal, the row back where it was.
      return { ok: false, message: fallback };
    })).then((r) => {
      adopt(r);
      if (!r.ok) {
        flying.current.delete(note.id);
        refuse(r.message);
        return;
      }
      release();
      // The fresh list is what draws now. A row still in its done beat keeps the beat, then moves.
      if (r.notes) settle(note.id, at, (p) => (p.beat ? { ...p, ok: true } : null));
    });
  };
  const toggle = (note: NoteView) => {
    const done = note.doneAt !== null;
    press(note, done ? "open" : "done", () => setNoteDone(deckId, note.id, !done),
      done ? deckNotesCopy.announce.reopened : deckNotesCopy.announce.done,
      done ? deckNotesCopy.row.reopenRefused : deckNotesCopy.row.doneRefused);
  };
  const remove = (note: NoteView) =>
    press(note, "gone", () => deleteNote(deckId, note.id), deckNotesCopy.announce.deleted, deckNotesCopy.confirm.refused);

  const today = formatNoteDate(new Date());
  const composer = atCap ? (
    <div className="rounded-[8px] border border-dashed border-[color:var(--border-strong)] px-[14px] py-[12px]">
      <p className="m-0 text-[13px] leading-[1.5] text-[color:var(--fg-body)]">{deckNotesCopy.add.atCap}</p>
      <p className="m-0 mt-[4px] font-mono text-[10.5px] text-[color:var(--fg-faint)]">{deckNotesCopy.add.atCapNote}</p>
    </div>
  ) : (
    <NoteField
      value={text}
      picked={picked}
      deckCards={deckCards}
      pending={busy}
      submitLabel={deckNotesCopy.add.add}
      placeholder={deckNotesCopy.add.placeholder}
      ariaLabel={deckNotesCopy.add.label}
      onChange={(t, p) => { typed.current = t; setText(t); setPicked(p); setError(null); }}
      onSubmit={submit}
      hint={deckNotesCopy.add.hintTyping(today)}
      error={error}
    />
  );

  const live = (
    <p role="status" aria-live="polite" className="sr-only">{announce}</p>
  );
  const row = (n: DeckNotesView["open"][number]) => (
    <NoteRow key={n.id} note={n} deckId={deckId} deckCards={deckCards} onAnnounce={setAnnounce} onResult={adopt} enqueue={enqueue} onToggle={toggle} onDelete={remove} refusal={rowRefusal?.id === n.id ? rowRefusal.message : null} />
  );

  const openRows = showAllOpen ? shown.open : shown.open.slice(0, NOTES_SHOWN);
  const doneRows = showAllDone ? shown.done : shown.done.slice(0, NOTES_SHOWN);
  // ONE frame for an empty and a kept list (Hugh, 2026-10-12): the mark and its two sentences stay above the
  // composer after notes exist, so the first note added moves nothing above the field.
  return (
    <section ref={sectionRef} aria-label={deckNotesCopy.head.segment} className="flex flex-col gap-[18px] px-[16px] pb-[24px] pt-[18px] md:mx-auto md:w-full md:max-w-[820px] md:flex-row md:gap-[30px] md:px-[28px] md:py-[18px]">
      <div className="flex justify-center md:flex-none md:items-start"><span className="md:hidden"><NotesMark size={64} /></span><span className="hidden md:block"><NotesMark size={100} /></span></div>
      <div className="flex min-w-0 flex-1 flex-col gap-[8px] md:gap-[6px]">
        <h2 className="m-0 font-display text-[20px] text-[color:var(--fg)]">{deckNotesCopy.empty.heading}</h2>
        <p className="m-0 mb-[4px] text-[13.5px] leading-[1.55] text-[color:var(--fg-body)]">{deckNotesCopy.empty.body}</p>
        {composer}
      {shown.open.length > 0 && <ul className="m-0 flex flex-col gap-[6px] p-0">{openRows.map(row)}</ul>}
      {shown.open.length > NOTES_SHOWN && !showAllOpen && (
        <button type="button" onClick={() => setShowAllOpen(true)} className="min-h-[44px] cursor-pointer self-start border-0 bg-transparent p-0 font-mono text-[11px] text-[color:var(--fg-muted)] md:min-h-0">
          {deckNotesCopy.more.open(String(shown.open.length))}
        </button>
      )}
      {shown.done.length > 0 && (
        <div className="mt-[6px] flex flex-col gap-[6px]">
          <button
            ref={doneToggle}
            type="button"
            aria-expanded={doneOpen}
            onClick={() => setDoneOpen((o) => !o)}
            className="min-h-[44px] cursor-pointer self-start border-0 bg-transparent p-0 font-mono text-[11px] text-[color:var(--fg-muted)] md:min-h-[32px]"
          >
            <Chevron kind="disclosure" open={doneOpen} /> {deckNotesCopy.done.toggle(String(shown.done.length))}
          </button>
          {doneOpen && <ul className="m-0 flex flex-col gap-[6px] p-0">{doneRows.map(row)}</ul>}
          {doneOpen && shown.done.length > NOTES_SHOWN && !showAllDone && (
            <button type="button" onClick={() => setShowAllDone(true)} className="min-h-[44px] cursor-pointer self-start border-0 bg-transparent p-0 font-mono text-[11px] text-[color:var(--fg-muted)] md:min-h-0">
              {deckNotesCopy.more.done(String(shown.done.length))}
            </button>
          )}
        </div>
      )}
      </div>
      {live}
      {refusal ? <DeckRefusalToast key={refusal.key} kind="note-refused" title={refusal.message} detail={refusal.detail} onDone={() => setRefusal(null)} /> : null}
    </section>
  );
}

/** The box fills and the text fades in place, then the row moves under Done: success at the press, never a wait. */
const DONE_BEAT_MS = 600;

/** `ok`: the server has answered, and the entry only waits out its beat. */
type Anticipated = { to: "done" | "open" | "gone"; at: number; beat: boolean; ok: boolean };

const plainOf = (n: NoteView) => n.drawn.map((s) => (s.kind === "text" ? s.text : s.name)).join("");
const newestFirst = (a: NoteView, b: NoteView) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0);

/**
 * The notes as the reader's presses left them. An entry applies only while the notes still hold the state its press
 * started from (a done press while the note is open, a reopen while it is done, a delete while it is there), so the
 * server's answer, once it lands, is what draws; the one exception is the done beat, which holds the row open-side
 * while it plays. Derived during render, never in an effect.
 */
function anticipate(notes: DeckNotesView, pending: ReadonlyMap<string, Anticipated>): { open: NoteView[]; done: NoteView[] } {
  if (pending.size === 0) return notes;
  let open = notes.open;
  let done = notes.done;
  for (const [id, p] of pending) {
    const inOpen = open.find((n) => n.id === id);
    const inDone = done.find((n) => n.id === id);
    const when = new Date(p.at).toISOString();
    if (p.to === "gone") {
      open = open.filter((n) => n.id !== id);
      done = done.filter((n) => n.id !== id);
    } else if (p.to === "done" && p.beat && (inOpen ?? inDone)) {
      const note = { ...(inOpen ?? inDone)!, doneAt: inOpen ? when : (inDone!.doneAt) };
      done = done.filter((n) => n.id !== id);
      open = inOpen ? open.map((n) => (n.id === id ? note : n)) : [...open, note].sort(newestFirst);
    } else if (p.to === "done" && inOpen) {
      open = open.filter((n) => n.id !== id);
      done = [{ ...inOpen, doneAt: when }, ...done];
    } else if (p.to === "open" && inDone) {
      done = done.filter((n) => n.id !== id);
      open = [...open, { ...inDone, doneAt: null }].sort(newestFirst);
    }
  }
  return { open, done };
}

