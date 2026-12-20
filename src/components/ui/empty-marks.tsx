// The empty-state marks (empty states with a graphic R2, Hugh 2026-12-20: "We should always have empty states that are
// visually appealing/representative versus just simple text"). One family with the Notes mark (`NotesMark`) and the
// Shopping mark (`ShoppingMark`): the back piece raised and outlined, the front piece accent-tinted with an accent stroke,
// faint rules for text. Tokens only, so every theme redraws them. All decorative: the heading beside a mark says the same
// thing in words, so each is `aria-hidden`.
//
// Each draws on a 120 x 100 grid scaled to `size`, so `size` 100 is the Notes mark's desktop footprint and 64 its phone one.
// Panel boxes (a dashed box under a section head) take `PanelMark` at 64/80 beside their words.

import type { ReactNode } from "react";

const BACK = { fill: "var(--elevated)", stroke: "var(--border-strong)", strokeWidth: 1.5 } as const;
const FRONT = { fill: "color-mix(in srgb, var(--accent) 12%, var(--bg))", stroke: "var(--accent)", strokeWidth: 1.5 } as const;
const RULE = "var(--fg-faint)";

function Frame({ size, name, children }: { size: number; name: string; children: ReactNode }) {
  const k = size / 100;
  return (
    <svg data-empty-mark={name} width={120 * k} height={100 * k} viewBox="0 0 120 100" aria-hidden focusable="false" className="block flex-none">
      {children}
    </svg>
  );
}

/** A card face: outlined art window and two text rules. */
function CardFace({ x, y }: { x: number; y: number }) {
  return (
    <>
      <rect x={x + 6} y={y + 7} width={40} height={30} rx={2.5} fill="none" stroke="var(--border-strong)" strokeWidth={1} />
      <rect x={x + 6} y={y + 44} width={30} height={3} rx={1.5} fill={RULE} />
      <rect x={x + 6} y={y + 52} width={22} height={3} rx={1.5} fill={RULE} />
    </>
  );
}

/** Past runs: two stacked run slips, the front one carrying the History tool's clock. Tuning, Upgrade and Help me choose history. */
export function RunsMark({ size = 100 }: { size?: number }) {
  return (
    <Frame size={size} name="runs">
      <g transform="rotate(-6 64 40)">
        <rect x={34} y={8} width={72} height={52} rx={6} {...BACK} />
        <rect x={44} y={22} width={44} height={3} rx={1.5} fill={RULE} />
        <rect x={44} y={31} width={30} height={3} rx={1.5} fill={RULE} />
      </g>
      <rect x={12} y={34} width={78} height={56} rx={6} {...FRONT} />
      <circle cx={34} cy={62} r={12} fill="none" stroke="var(--accent)" strokeWidth={2.5} />
      <path d="M34 55 L34 62 L39 66" fill="none" stroke="var(--accent)" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />
      <rect x={52} y={54} width={28} height={3} rx={1.5} fill={RULE} />
      <rect x={52} y={64} width={20} height={3} rx={1.5} fill={RULE} />
    </Frame>
  );
}

/** Two cards that go together, joined by the combo loop. Collection › Combos. */
export function ComboPairMark({ size = 100 }: { size?: number }) {
  return (
    <Frame size={size} name="combo">
      <g transform="rotate(-10 36 46)">
        <rect x={10} y={8} width={52} height={74} rx={5} {...BACK} />
        <CardFace x={10} y={8} />
      </g>
      <g transform="rotate(10 84 46)">
        <rect x={58} y={8} width={52} height={74} rx={5} {...BACK} />
        <CardFace x={58} y={8} />
      </g>
      <circle cx={60} cy={74} r={16} {...FRONT} />
      <path
        d="M60 74 C 56 68, 49 68, 49 74 C 49 80, 56 80, 60 74 C 64 68, 71 68, 71 74 C 71 80, 64 80, 60 74 Z"
        fill="none"
        stroke="var(--accent)"
        strokeWidth={2.4}
        strokeLinejoin="round"
      />
    </Frame>
  );
}

/** A page sent in: a card behind, and the upload mark's page in front with its arrow. Collection › History. */
export function UploadMark({ size = 100 }: { size?: number }) {
  return (
    <Frame size={size} name="upload">
      <g transform="rotate(-8 40 50)">
        <rect x={14} y={10} width={52} height={74} rx={5} {...BACK} />
        <CardFace x={14} y={10} />
      </g>
      <path d="M58 22 L88 22 L104 38 L104 90 Q104 93 101 93 L61 93 Q58 93 58 90 Z" {...FRONT} strokeLinejoin="round" />
      <path d="M88 22 L88 38 L104 38" fill="none" stroke="var(--accent)" strokeWidth={1.5} strokeLinejoin="round" />
      <path d="M81 80 L81 56 M72 65 L81 56 L90 65" fill="none" stroke="var(--accent)" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
    </Frame>
  );
}

function Person({ cx, cy, r, you = false }: { cx: number; cy: number; r: number; you?: boolean }) {
  const ink = you ? "var(--accent)" : RULE;
  const id = `p-${cx}-${cy}`;
  return (
    <>
      <circle cx={cx} cy={cy} r={r} {...(you ? FRONT : BACK)} />
      <clipPath id={id}><circle cx={cx} cy={cy} r={r - 1} /></clipPath>
      <g clipPath={`url(#${id})`}>
        <circle cx={cx} cy={cy - r * 0.2} r={r * 0.3} fill={ink} />
        <ellipse cx={cx} cy={cy + r * 0.78} rx={r * 0.6} ry={r * 0.5} fill={ink} />
      </g>
    </>
  );
}

/** Two players and an open seat. Friends list and Pods. */
export function PeopleMark({ size = 100 }: { size?: number }) {
  return (
    <Frame size={size} name="people">
      <Person cx={32} cy={44} r={22} />
      <Person cx={62} cy={60} r={22} />
      <circle cx={92} cy={42} r={20} fill="color-mix(in srgb, var(--accent) 12%, var(--bg))" stroke="var(--accent)" strokeWidth={1.5} strokeDasharray="4 3" />
      <path d="M92 34 L92 50 M84 42 L100 42" stroke="var(--accent)" strokeWidth={2.5} strokeLinecap="round" />
    </Frame>
  );
}

/** You across from two opponents. Games › Matchups. */
export function MatchupsMark({ size = 100 }: { size?: number }) {
  return (
    <Frame size={size} name="matchups">
      <Person cx={30} cy={52} r={22} you />
      <path d="M58 30 L58 74" stroke="var(--border-strong)" strokeWidth={1.5} strokeDasharray="3 3" />
      <Person cx={88} cy={30} r={18} />
      <Person cx={88} cy={74} r={18} />
    </Frame>
  );
}

/** A card frame with its art window still open and a quote mark: the week's card to come. Lore. */
export function LoreMark({ size = 100 }: { size?: number }) {
  return (
    <Frame size={size} name="lore">
      <g transform="rotate(-8 40 50)">
        <rect x={14} y={10} width={52} height={74} rx={5} {...BACK} />
        <CardFace x={14} y={10} />
      </g>
      <g transform="rotate(6 84 52)">
        <rect x={56} y={14} width={52} height={74} rx={5} {...FRONT} />
        <rect x={62} y={21} width={40} height={30} rx={2.5} fill="none" stroke="var(--accent)" strokeWidth={1.2} strokeDasharray="4 3" />
        <path d="M66 62 q0 -6 6 -7 M66 62 l0 6 l6 0 l0 -6 z M78 62 q0 -6 6 -7 M78 62 l0 6 l6 0 l0 -6 z" fill="var(--accent)" stroke="var(--accent)" strokeWidth={1.4} strokeLinejoin="round" />
        <rect x={62} y={76} width={34} height={3} rx={1.5} fill={RULE} />
      </g>
    </Frame>
  );
}

/** Two empty card slots, dashed and hatched: Wishlist's ghost cards, for a list that holds decks or cards to come. */
export function GhostCards({ small = false }: { small?: boolean }) {
  const ghost =
    (small ? "h-[64px] w-[46px] md:h-[81px] md:w-[58px]" : "h-[81px] w-[58px] md:h-[103px] md:w-[74px]") +
    " flex-none rounded-[7px] border border-dashed border-[color:var(--border-dashed)] [background:repeating-linear-gradient(135deg,var(--surface)_0_3px,var(--surface-rail)_3px_6px)]";
  return (
    <span aria-hidden data-empty-mark="ghosts" className="flex flex-none items-center gap-[10px]">
      <span className={ghost} />
      <span className={`${ghost} rotate-[4deg]`} />
    </span>
  );
}

/** A mark at the panel size: 64 on the phone, 80 from md. For dashed boxes under a section head. */
export function PanelMark({ mark }: { mark: (size: number) => ReactNode }) {
  return (
    <span className="flex-none">
      <span className="md:hidden">{mark(64)}</span>
      <span className="hidden md:block">{mark(80)}</span>
    </span>
  );
}

/** A mark at the page size: 64 on the phone, 100 from md, as the Notes and Shopping empty states. */
export function PageMark({ mark }: { mark: (size: number) => ReactNode }) {
  return (
    <span className="flex flex-none justify-center">
      <span className="md:hidden">{mark(64)}</span>
      <span className="hidden md:block">{mark(100)}</span>
    </span>
  );
}
