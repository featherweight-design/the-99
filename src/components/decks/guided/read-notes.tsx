/** The commander read's notes, a line each behind a dot: the Strategy step and Ready draw them alike, never as one run-on paragraph. */
export function ReadNotes({ notes, short }: { notes: readonly string[]; /** A short line per note, in the same order. A note without one is drawn in full. */ short?: readonly (string | null)[] }) {
  return (
    <span role="list" className="flex min-w-0 flex-col gap-[3px]">
      {notes.map((note, i) => (
        <span key={i} role="listitem" className="grid grid-cols-[8px_minmax(0,1fr)] gap-x-[6px]"><span aria-hidden className="text-[color:var(--fg-faint)]">·</span>{short?.[i] ?? note}</span>
      ))}
    </span>
  );
}
