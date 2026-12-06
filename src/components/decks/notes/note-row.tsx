"use client";

import { useIsDesktop } from "../../ui/use-is-desktop";
import { useEffect, useRef, useState } from "react";
import { deleteNote, editNote, setNoteDone } from "../../../app/decks/notes-actions";
import { deckNotesCopy } from "../../../lib/copy/deck-notes";
import type { NoteView, NotesResult } from "../../../lib/decks/notes-types";
import { serialize, toField, type Picked } from "../../../lib/decks/notes-field";
import { DeleteConfirm } from "../../ui/delete-confirm";
import { MutationError } from "../mutation-error";
import { NoteField, type DeckCardOption } from "./note-field";
import { NoteTags } from "./note-tags";
import { reveal } from "../../../lib/ui/reveal";

/** `Oct 2`, or `Oct 2, 2025` outside the current year: absolute and mono, in the player's own calendar. Never relative (the Must-nots). */
export function formatNoteDate(iso: string | Date, now: Date = new Date()): string {
  const date = new Date(iso);
  // `en-US` short months: `Sep`, never en-GB's `Sept`. The order is the copy module's (US: month first).
  const month = date.toLocaleDateString("en-US", { month: "short" });
  return deckNotesCopy.date(month, date.getDate(), date.getFullYear() === now.getFullYear() ? undefined : date.getFullYear());
}

/**
 * One note. Open or done, the select box (a checkbox named `Done: {text}`), the text with its tags, the
 * absolute date, and edit and delete: two small buttons from `md:`, one `⋯` below it. Edit is in place and
 * the date stays the creation date. Delete is the shipped `DeleteConfirm`. Each write answers with the
 * shipped `MutationError` on a refusal and leaves the row as it was.
 */
export function NoteRow({
  note, deckId, deckCards, onAnnounce, onResult, enqueue,
}: {
  note: NoteView;
  deckId: string;
  deckCards: readonly DeckCardOption[];
  onAnnounce: (message: string) => void;
  /** The fresh notes a successful write answered with, for the panel to show. */
  onResult: (result: NotesResult) => void;
  /** The panel's write queue: one write at a time, so each answer follows the write before it. */
  enqueue: <T,>(fn: () => Promise<T>) => Promise<T>;
}) {
  const done = note.doneAt !== null;
  const [editing, setEditing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [menu, setMenu] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [picked, setPicked] = useState<Picked>(new Map());
  const inFlight = useRef(false);
  // What the edit field holds now, for the answer to compare against what was sent.
  const typed = useRef("");
  // Which opening of the editor a save belongs to: Cancel then Edit again while a save is out starts a new one, and the old answer leaves it alone.
  const session = useRef(0);
  const confirmPane = useRef<HTMLDivElement>(null);
  const deleteButton = useRef<HTMLButtonElement>(null);
  const moreButton = useRef<HTMLButtonElement>(null);
  const restoreFocus = useRef(false);
  const desktop = useIsDesktop();
  // The confirm opens under the row, which on a phone can be behind the fixed tab bar and the sticky add
  // bar. Bring it fully into view, clear of both (the bottom margin is their height plus a little air).
  useEffect(() => {
    if (confirming) reveal(confirmPane.current, "nearest");
    else if (restoreFocus.current) {
      // Keep went away with its subtree while it held focus: hand it back to what opened the confirm. On a
      // phone the menu item that opened it is gone too, so the More button stands in.
      restoreFocus.current = false;
      (desktop ? deleteButton : moreButton).current?.focus();
    }
  }, [confirming, desktop]);
  const plain = note.drawn.map((s) => (s.kind === "text" ? s.text : s.name)).join("");

  const run = async (fn: () => Promise<NotesResult>, ok: () => void) => {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError(null);
    try {
      const r = await enqueue(fn);
      onResult(r);
      if (r.ok) ok();
      else setError(r.message);
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };

  const toggleDone = () =>
    run(
      () => setNoteDone(deckId, note.id, !done),
      () => onAnnounce(done ? deckNotesCopy.announce.reopened : deckNotesCopy.announce.done),
    );

  const startEdit = () => {
    const f = toField(note.body);
    typed.current = f.text;
    session.current += 1;
    setText(f.text);
    setPicked(f.picked);
    setMenu(false);
    setError(null);
    setEditing(true);
  };

  const save = () => {
    const sent = text;
    const opened = session.current;
    const body = serialize(text, picked).trim();
    return run(
      () => editNote(deckId, note.id, body).catch((): NotesResult => {
        // silent-catch: expected: refusal: a thrown write is shown as the edit refusal under the field, the words kept.
        return { ok: false, message: deckNotesCopy.edit.refused };
      }),
      () => {
        // Close only if the reader has not typed since the press; words typed while waiting stay in the open field.
        if (session.current === opened && typed.current === sent) setEditing(false);
        onAnnounce(deckNotesCopy.announce.saved);
      },
    );
  };

  if (editing) {
    return (
      <li className="list-none border-t border-solid border-[color:var(--border)] py-[10px]">
        <NoteField
          value={text}
          picked={picked}
          deckCards={deckCards}
          pending={busy}
          submitLabel={deckNotesCopy.edit.save}
          placeholder=""
          ariaLabel={deckNotesCopy.row.edit}
          autoFocus
          onChange={(t, p) => { typed.current = t; setText(t); setPicked(p); }}
          onSubmit={save}
          onCancel={() => { setEditing(false); setError(null); }}
          cancelLabel={deckNotesCopy.edit.cancel}
          hint={deckNotesCopy.edit.hint(formatNoteDate(note.createdAt))}
          error={error}
        />
      </li>
    );
  }

  return (
    <li className={`relative list-none rounded-[8px] border border-solid px-[10px] py-[9px] md:px-[12px] ${done ? "border-[color:var(--border)]" : "border-[color:var(--border-strong)]"}`}>
      <div className="flex items-start gap-[10px]">
        <button
          type="button"
          role="checkbox"
          aria-checked={done}
          aria-label={deckNotesCopy.row.doneAria(plain)}
          disabled={busy}
          onClick={toggleDone}
          className="mt-[1px] flex h-[22px] w-[22px] flex-none cursor-pointer items-center justify-center rounded-[5px] border border-solid border-[color:var(--border-strong)] bg-transparent p-0 text-[12px] md:h-[18px] md:w-[18px] data-[on=true]:bg-[color:var(--elevated)] data-[on=true]:text-[color:var(--fg-muted)]"
          data-on={done}
        >
          {done ? "✓" : ""}
        </button>
        <div className="min-w-0 flex-1">
          <p className={`m-0 break-words text-[13.5px] leading-[1.5] ${done ? "text-[color:var(--fg-faint)]" : "text-[color:var(--fg)]"}`}>
            <NoteTags drawn={note.drawn} faint={done} />
          </p>
          <span suppressHydrationWarning className="font-mono text-[10px] text-[color:var(--fg-locked)] md:hidden">
            {done ? deckNotesCopy.row.doneDate(formatNoteDate(note.doneAt!)) : formatNoteDate(note.createdAt)}
          </span>
        </div>
        <span suppressHydrationWarning className="hidden flex-none pt-[2px] font-mono text-[10.5px] text-[color:var(--fg-locked)] md:inline">
          {done ? deckNotesCopy.row.doneDate(formatNoteDate(note.doneAt!)) : formatNoteDate(note.createdAt)}
        </span>
        <span className="hidden flex-none gap-[2px] md:flex">
          <button type="button" aria-label={deckNotesCopy.row.edit} onClick={startEdit} className="h-[28px] w-[28px] cursor-pointer border-0 bg-transparent text-[14px] text-[color:var(--fg-locked)]">{"✎"}</button>
          <button ref={deleteButton} type="button" aria-label={deckNotesCopy.row.delete} onClick={() => { setConfirming(true); setError(null); }} className="h-[28px] w-[28px] cursor-pointer border-0 bg-transparent text-[16px] text-[color:var(--fg-locked)]">{"×"}</button>
        </span>
        <button
          ref={moreButton}
          type="button"
          aria-label={deckNotesCopy.row.more}
          aria-expanded={menu}
          onClick={() => setMenu((m) => !m)}
          className="h-[44px] w-[44px] flex-none cursor-pointer border-0 bg-transparent text-[18px] text-[color:var(--fg-locked)] md:hidden"
        >
          {"⋯"}
        </button>
      </div>
      {menu && (
        // In the row's own flow, not hanging off it: a menu that overhangs the last row lands under the
        // sticky add bar, out of reach, and pushes nothing. Two 44px actions, phone only.
        <div className="mt-[6px] flex gap-[8px] md:hidden">
          <button type="button" onClick={startEdit} className="h-[44px] flex-1 cursor-pointer rounded-[8px] border border-solid border-[color:var(--border-strong)] bg-transparent px-[14px] text-[14px] text-[color:var(--fg)]">{deckNotesCopy.row.menuEdit}</button>
          <button type="button" onClick={() => { setMenu(false); setConfirming(true); setError(null); }} className="h-[44px] flex-1 cursor-pointer rounded-[8px] border border-solid border-[color:var(--border-strong)] bg-transparent px-[14px] text-[14px] text-[color:var(--fg)]">{deckNotesCopy.row.menuDelete}</button>
        </div>
      )}
      {confirming && (
        <div ref={confirmPane} className="mt-[8px] scroll-mb-[calc(var(--tabbar-h)+84px)] rounded-[8px] border border-solid border-[color:var(--border-strong)] bg-[color:var(--surface-raised)] md:scroll-mb-[72px]">
          <DeleteConfirm
            heading={deckNotesCopy.confirm.heading}
            body={deckNotesCopy.confirm.body}
            cancelLabel={deckNotesCopy.confirm.no}
            confirmLabel={deckNotesCopy.confirm.yes}
            pendingLabel={deckNotesCopy.confirm.deleting}
            pending={busy}
            error={error}
            onCancel={() => { restoreFocus.current = true; setConfirming(false); setError(null); }}
            onConfirm={() => run(() => deleteNote(deckId, note.id), () => { setConfirming(false); onAnnounce(deckNotesCopy.announce.deleted); })}
          />
        </div>
      )}
      {error && !confirming && <MutationError message={error} />}
    </li>
  );
}
