/**
 * The Shopping mark: a card with a price tag tied to its corner, and the tag carries a check, because a Shopping list
 * with nothing on it means every card is already yours. Same family as the Notes mark (`NotesMark`): the back piece
 * raised and outlined, the front piece accent-tinted with an accent stroke. Drawn from tokens only, so it follows every
 * theme. Decorative: the heading beside it says the same thing in words.
 */
export function ShoppingMark({ size = 100 }: { size?: number }) {
  // Drawn on a 120 x 100 grid, scaled to `size` wide-ish (the Notes mark's footprint at the same size).
  const k = size / 100;
  const w = 120 * k;
  const h = 100 * k;
  return (
    <svg data-shopping-mark="" width={w} height={h} viewBox="0 0 120 100" aria-hidden focusable="false">
      {/* The card: tilted back, raised, with its art window and two text rules. */}
      <g transform="rotate(-8 40 50)">
        <rect x={14} y={10} width={52} height={74} rx={5} fill="var(--elevated)" stroke="var(--border-strong)" strokeWidth={1.5} />
        <rect x={20} y={17} width={40} height={30} rx={2.5} fill="none" stroke="var(--border-strong)" strokeWidth={1} />
        <rect x={20} y={54} width={30} height={3} rx={1.5} fill="var(--fg-faint)" />
        <rect x={20} y={62} width={22} height={3} rx={1.5} fill="var(--fg-faint)" />
      </g>
      {/* The string, from the card's top right corner to the tag's eyelet. */}
      <path d="M62 14 C 76 10, 82 28, 70 42" fill="none" stroke="var(--fg-faint)" strokeWidth={1.2} strokeLinecap="round" />
      {/* The tag: pointed end up-left at the eyelet, accent-tinted, carrying the check. */}
      <g transform="translate(-6 2) rotate(16 88 60)">
        <path
          d="M66 50 L76 40 L112 40 Q115 40 115 43 L115 77 Q115 80 112 80 L76 80 L66 70 Z"
          fill="color-mix(in srgb, var(--accent) 12%, var(--bg))"
          stroke="var(--accent)"
          strokeWidth={1.5}
          strokeLinejoin="round"
        />
        <circle cx={74} cy={60} r={2.6} fill="var(--bg)" stroke="var(--accent)" strokeWidth={1.2} />
        <path d="M86 61 L93 68 L106 52" fill="none" stroke="var(--accent)" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
      </g>
    </svg>
  );
}
