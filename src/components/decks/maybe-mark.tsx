// The Maybeboard's mark, apart from the box so a surface that only draws the mark (the quick-add cell, a Proposed cuts
// row) does not pull in the box and its server actions.

/** The list's mark: a dashed card outline with a small plus (design handoff call C11). Never the Wishlist's bookmark. */
export function MaybeMark({ size = 14 }: { size?: number }) {
  return (
    <svg aria-hidden width={size} height={size} viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth={1.3} className="flex-none">
      <rect x="2.5" y="1.5" width="7.5" height="10.5" rx="1.2" strokeDasharray="2 1.6" />
      <path d="M10.5 8.5v4M8.5 10.5h4" strokeLinecap="round" />
    </svg>
  );
}
