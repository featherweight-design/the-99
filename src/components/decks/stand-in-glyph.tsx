/** 8.4: the stand-ins ⇄, drawn on a 16-unit box so it centres in its press and its key sample alike. */
export function StandInGlyph({ className = "", testId }: { className?: string; testId?: string }) {
  return (
    <svg data-testid={testId} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className={`block flex-none ${className}`}>
      <path d="M2.5 5.5h10M10 3l2.5 2.5L10 8" />
      <path d="M13.5 10.5h-10M6 8l-2.5 2.5L6 13" />
    </svg>
  );
}
