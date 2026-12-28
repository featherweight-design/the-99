// The ⚠ at the head of a note: one drawing, one place (Hugh, 2026-12-28).
//
// It stands level with the first letter of the note's first line, however many lines follow. The box is one line
// of that text tall (`1lh`), so `className` carries the first line's own size and leading. It is drawn rather than
// typed because the character comes from whichever font the device falls back to, and each sits at its own height.
// The note itself is `items-start`.

export function WarningMark({ className, tone = "warning" }: { className: string; tone?: "warning" | "faint" }) {
  return (
    <span
      aria-hidden
      data-warning-mark
      className={`flex h-[1lh] flex-none items-center ${tone === "faint" ? "text-[color:var(--fg-faint)]" : "text-[color:var(--warning)]"} ${className}`}
    >
      <svg viewBox="0 0 16 16" width={14} height={14} fill="none" stroke="currentColor" strokeWidth={1.4} strokeLinejoin="round" strokeLinecap="round" className="block">
        <path d="M8 1.9 14.6 13.6H1.4Z" />
        <path d="M8 6.3v3.4M8 11.6v.05" />
      </svg>
    </span>
  );
}
