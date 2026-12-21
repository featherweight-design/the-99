/**
 * The Shopping mark: a long receipt with its total line, stamped with an accent check, because a Shopping list with
 * nothing on it means the bill is settled: every card is already yours (R3 pick 1B, Hugh 2026-12-20). Same family as the
 * Notes mark (`NotesMark`): the back piece raised and outlined, the front piece accent-tinted with an accent stroke.
 * Drawn from tokens only, so it follows every theme. Decorative: the heading beside it says the same thing in words.
 */
export function ShoppingMark({ size = 100 }: { size?: number }) {
  // Drawn on a 120 x 100 grid, scaled to `size` (the empty-state marks' grid, `ui/empty-marks.tsx`).
  const k = size / 100;
  return (
    <svg
      data-shopping-mark=""
      width={120 * k}
      height={100 * k}
      viewBox="0 0 120 100"
      aria-hidden
      focusable="false"
    >
      <path
        d="M28 8 H86 V84 L80 90 L74 84 L68 90 L62 84 L56 90 L50 84 L44 90 L38 84 L32 90 L28 86 Z"
        fill="var(--elevated)"
        stroke="var(--border-strong)"
        strokeWidth={1.5}
      />
      <rect
        x={38}
        y={20}
        width={36}
        height={3}
        rx={1.5}
        fill="var(--fg-faint)"
      />
      <rect
        x={38}
        y={30}
        width={26}
        height={3}
        rx={1.5}
        fill="var(--fg-faint)"
      />
      <rect
        x={38}
        y={40}
        width={32}
        height={3}
        rx={1.5}
        fill="var(--fg-faint)"
      />
      <path
        d="M38 54 H76"
        fill="none"
        stroke="var(--border-strong)"
        strokeWidth={1.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect
        x={38}
        y={62}
        width={18}
        height={3}
        rx={1.5}
        fill="var(--fg-faint)"
      />
      <g transform="rotate(-14 82 66)">
        <circle
          cx={82}
          cy={66}
          r={17}
          fill="color-mix(in srgb, var(--accent) 12%, var(--bg))"
          stroke="var(--accent)"
          strokeWidth={1.5}
        />
        <circle
          cx={82}
          cy={66}
          r={12.5}
          fill="none"
          stroke="var(--accent)"
          strokeWidth={1.2}
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeDasharray="4 3"
        />
        <path
          d="M75 66 L80 71 L89 60"
          fill="none"
          stroke="var(--accent)"
          strokeWidth={3}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>
    </svg>
  );
}
