// The Maybeboard's mark, apart from the box so a surface that only draws the mark (the quick-add cell, a Proposed cuts
// row) does not pull in the box and its server actions.

/** The list's mark: a bookmark outline, the one the Send press carries elsewhere. */
export function MaybeMark({ size = 14 }: { size?: number }) {
  return (
    <svg aria-hidden width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
      <path d="M6 3h12v18l-6-4-6 4z" />
    </svg>
  );
}
