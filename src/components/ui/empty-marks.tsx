// The empty-state marks (empty states with a graphic R2, Hugh 2026-12-20: "We should always have empty states that are
// visually appealing/representative versus just simple text"). One family with the Notes mark (`NotesMark`) and the
// Shopping mark (`ShoppingMark`): the back piece raised and outlined, the front piece accent-tinted with an accent stroke,
// faint rules for text. Tokens only, so every theme redraws them. All decorative: the heading beside a mark says the same
// thing in words, so each is `aria-hidden`.
//
// Each draws on a 120 x 100 grid scaled to `size` (120 x 100 at 100, 76.8 x 64 at 64), the same sizes the Notes mark is
// drawn at (100 desktop, 64 phone).
// Panel boxes (a dashed box under a section head) take `PanelMark` at 64/80 beside their words.

import type { ReactNode } from "react";

const BACK = {
  fill: "var(--elevated)",
  stroke: "var(--border-strong)",
  strokeWidth: 1.5,
} as const;
const FRONT = {
  fill: "color-mix(in srgb, var(--accent) 12%, var(--bg))",
  stroke: "var(--accent)",
  strokeWidth: 1.5,
} as const;
const RULE = "var(--fg-faint)";

function Frame({
  size,
  name,
  children,
}: {
  size: number;
  name: string;
  children: ReactNode;
}) {
  const k = size / 100;
  return (
    <svg
      data-empty-mark={name}
      width={120 * k}
      height={100 * k}
      viewBox="0 0 120 100"
      aria-hidden
      focusable="false"
      className="block flex-none"
    >
      {children}
    </svg>
  );
}

/** Past runs: an hourglass, sand gone into the lower bulb. Tuning, Upgrade and Help me choose history. */
export function RunsMark({ size = 100 }: { size?: number }) {
  return (
    <Frame size={size} name="runs">
      <rect x={30} y={8} width={60} height={7} rx={3} {...BACK} />
      <rect x={30} y={85} width={60} height={7} rx={3} {...BACK} />
      <path
        d="M38 15 C38 38,55 42,55 50 C55 58,38 62,38 85 H82 C82 62,65 58,65 50 C65 42,82 38,82 15 Z"
        {...BACK}
      />
      <path d="M45 26 H75 C73 35,65 40,60 45 C55 40,47 35,45 26 Z" {...FRONT} />
      <path
        d="M60 47 V72"
        fill="none"
        stroke="var(--accent)"
        strokeWidth={1.5}
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeDasharray="4 3"
      />
      <path d="M43 85 C48 72,72 72,77 85 Z" {...FRONT} />
    </Frame>
  );
}

/** The combo loop, all in accent, a piece at each end. Collection › Combos. */
export function ComboLoopMark({ size = 100 }: { size?: number }) {
  return (
    <Frame size={size} name="combo">
      <path
        d="M60 50 C48 30,24 30,24 50 C24 70,48 70,60 50 C72 30,96 30,96 50 C96 70,72 70,60 50"
        fill="none"
        stroke="var(--accent)"
        strokeWidth={5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx={24} cy={50} r={9} {...FRONT} />
      <circle cx={96} cy={50} r={9} {...FRONT} />
    </Frame>
  );
}

/** A cut gem for a set’s symbol, all in accent, its top facet brightest, a spark beside it. Collection › Sets and the set page. */
export function SetGemMark({ size = 100 }: { size?: number }) {
  return (
    <Frame size={size} name="set">
      <polygon
        points="30,34 46,16 74,16 90,34 60,88"
        fill="color-mix(in srgb,var(--accent) 12%,var(--bg))"
        stroke="var(--accent)"
        strokeWidth={1.2}
        strokeLinejoin="round"
      />
      <polygon
        points="46,16 60,34 74,16"
        fill="color-mix(in srgb,var(--accent) 40%,var(--bg))"
        stroke="var(--accent)"
        strokeWidth={1.2}
        strokeLinejoin="round"
      />
      <path
        d="M30 34 H90 M46 16 L40 34 L60 88 L80 34 L74 16 M60 34 L60 88"
        fill="none"
        stroke="var(--accent)"
        strokeWidth={1.4}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <polygon
        points="30,34 46,16 74,16 90,34 60,88"
        fill="none"
        stroke="var(--accent)"
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <polygon
        points="100,8 101.76,14.24 108,16 101.76,17.76 100,24 98.24,17.76 92,16 98.24,14.24"
        fill="var(--accent)"
        stroke="var(--bg)"
        strokeWidth={2}
        paintOrder="stroke"
      />
    </Frame>
  );
}

/** Your collection box with an upload rising out of it. Collection › History. */
export function UploadMark({ size = 100 }: { size?: number }) {
  return (
    <Frame size={size} name="upload">
      <path d="M24 50 L14 36 H54 L60 50 Z" {...BACK} />
      <path d="M96 50 L106 36 H66 L60 50 Z" {...BACK} />
      <path
        d="M60 70 V14 M47 28 L60 14 L73 28"
        fill="none"
        stroke="var(--accent)"
        strokeWidth={4}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect x={24} y={50} width={72} height={40} rx={3} {...BACK} />
      <rect x={50} y={66} width={20} height={3} rx={1.5} fill={RULE} />
    </Frame>
  );
}

/** Two speech bubbles, the accent one adding someone. Friends list. */
export function PeopleMark({ size = 100 }: { size?: number }) {
  return (
    <Frame size={size} name="people">
      <path
        d="M20 14 H66 C72 14,76 18,76 24 V46 C76 52,72 56,66 56 H34 L24 66 V56 H20 C14 56,10 52,10 46 V24 C10 18,14 14,20 14 Z"
        {...BACK}
      />
      <rect x={20} y={28} width={38} height={3} rx={1.5} fill={RULE} />
      <rect x={20} y={38} width={26} height={3} rx={1.5} fill={RULE} />
      <path
        d="M54 40 H100 C106 40,110 44,110 50 V74 C110 80,106 84,100 84 H96 V94 L86 84 H54 C48 84,44 80,44 74 V50 C44 44,48 40,54 40 Z"
        {...FRONT}
      />
      <path
        d="M77 52 V72 M67 62 H87"
        fill="none"
        stroke="var(--accent)"
        strokeWidth={3}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Frame>
  );
}

/** A pod: an accent play table from above with four chairs round it, the chairs in the faint ink so they read on the
 * panel. Pods (Friends keeps the talk bubbles; Hugh 2026-12-20). */
export function PodMark({ size = 100 }: { size?: number }) {
  return (
    <Frame size={size} name="pod">
      <g transform="rotate(45 86.2 23.8)">
        <rect
          x={76.2}
          y={15.8}
          width={20}
          height={16}
          rx={5}
          fill="var(--elevated)"
          stroke="var(--fg-faint)"
          strokeWidth={2}
        />
        <path
          d="M79.2 26.8 H93.2"
          fill="none"
          stroke="var(--fg-faint)"
          strokeWidth={2}
          strokeLinecap="round"
        />
      </g>
      <g transform="rotate(135 86.2 76.2)">
        <rect
          x={76.2}
          y={68.2}
          width={20}
          height={16}
          rx={5}
          fill="var(--elevated)"
          stroke="var(--fg-faint)"
          strokeWidth={2}
        />
        <path
          d="M79.2 79.2 H93.2"
          fill="none"
          stroke="var(--fg-faint)"
          strokeWidth={2}
          strokeLinecap="round"
        />
      </g>
      <g transform="rotate(225 33.8 76.2)">
        <rect
          x={23.8}
          y={68.2}
          width={20}
          height={16}
          rx={5}
          fill="var(--elevated)"
          stroke="var(--fg-faint)"
          strokeWidth={2}
        />
        <path
          d="M26.8 79.2 H40.8"
          fill="none"
          stroke="var(--fg-faint)"
          strokeWidth={2}
          strokeLinecap="round"
        />
      </g>
      <g transform="rotate(315 33.8 23.8)">
        <rect
          x={23.8}
          y={15.8}
          width={20}
          height={16}
          rx={5}
          fill="var(--elevated)"
          stroke="var(--fg-faint)"
          strokeWidth={2}
        />
        <path
          d="M26.8 26.8 H40.8"
          fill="none"
          stroke="var(--fg-faint)"
          strokeWidth={2}
          strokeLinecap="round"
        />
      </g>
      <circle cx={60} cy={50} r={25} {...FRONT} />
      <circle
        cx={60}
        cy={50}
        r={18}
        fill="none"
        stroke="var(--accent)"
        strokeWidth={1.5}
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeDasharray="4 3"
      />
    </Frame>
  );
}

/** Two crossed swords: your blade (accent) and an opponent’s. Game matchups. */
export function MatchupsMark({ size = 100 }: { size?: number }) {
  return (
    <Frame size={size} name="matchups">
      <g transform="rotate(-38 60 52)">
        <path d="M56 66 H64 V18 L60 8 L56 18 Z" {...BACK} />
        <rect x={46} y={66} width={28} height={6} rx={3} {...BACK} />
        <rect x={57} y={72} width={6} height={14} rx={2} {...BACK} />
        <circle cx={60} cy={90} r={4} {...BACK} />
      </g>
      <g transform="rotate(38 60 52)">
        <path d="M56 66 H64 V18 L60 8 L56 18 Z" {...FRONT} />
        <rect x={46} y={66} width={28} height={6} rx={3} {...FRONT} />
        <rect x={57} y={72} width={6} height={14} rx={2} {...FRONT} />
        <circle cx={60} cy={90} r={4} {...FRONT} />
      </g>
    </Frame>
  );
}

/** A book lying open, its accent ribbon marking the page. Lore. */
export function LoreMark({ size = 100 }: { size?: number }) {
  return (
    <Frame size={size} name="lore">
      <path d="M60 28 C48 20,28 20,12 24 V82 C28 78,48 78,60 86 Z" {...BACK} />
      <path d="M60 28 C72 20,92 20,108 24 V82 C92 78,72 78,60 86 Z" {...BACK} />
      <rect x={20} y={34} width={30} height={3} rx={1.5} fill={RULE} />
      <rect x={20} y={43} width={26} height={3} rx={1.5} fill={RULE} />
      <rect x={20} y={52} width={30} height={3} rx={1.5} fill={RULE} />
      <rect x={70} y={34} width={30} height={3} rx={1.5} fill={RULE} />
      <rect x={70} y={43} width={22} height={3} rx={1.5} fill={RULE} />
      <path d="M84 22 V62 L90 56 L96 62 V22" {...FRONT} />
    </Frame>
  );
}

/** A shelf of deck boxes with a dashed accent gap where a deck goes. A shelf with no decks, and Unfiled. */
export function ShelfMark({ size = 100 }: { size?: number }) {
  return (
    <Frame size={size} name="shelf">
      <rect x={8} y={84} width={104} height={6} rx={2} {...BACK} />
      <rect x={8} y={10} width={6} height={80} rx={2} {...BACK} />
      <rect x={106} y={10} width={6} height={80} rx={2} {...BACK} />
      <rect x={20} y={40} width={20} height={44} rx={3} {...BACK} />
      <rect x={42} y={34} width={20} height={50} rx={3} {...BACK} />
      <rect
        x={66}
        y={38}
        width={20}
        height={44}
        rx={3}
        fill="none"
        stroke="var(--accent)"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeDasharray="4 3"
      />
      <g transform="rotate(10 96 84)">
        <rect x={86} y={44} width={16} height={40} rx={3} {...BACK} />
      </g>
    </Frame>
  );
}

/** A hand of cards fanned out, the middle one missing: a dashed accent gap. New cards with nothing to place. */
export function FanMark({ size = 100 }: { size?: number }) {
  const at = (deg: number) => `rotate(${deg} 60 118)`;
  return (
    <Frame size={size} name="fan">
      {[-26, -13, 26, 13].map((deg) => (
        <g key={deg} transform={at(deg)}>
          <rect x={43} y={23} width={34} height={49} rx={3.5} {...BACK} />
          <rect x={47.5} y={28} width={25} height={18} rx={1.5} fill={RULE} opacity={0.45} />
          <rect x={47.5} y={52} width={25} height={2.5} rx={1.25} fill={RULE} opacity={0.7} />
          <rect x={47.5} y={59} width={17} height={2.5} rx={1.25} fill={RULE} opacity={0.7} />
        </g>
      ))}
      <rect x={43} y={12} width={34} height={49} rx={3.5} fill="var(--bg)" stroke="var(--accent)" strokeWidth={2} strokeLinecap="round" strokeDasharray="4 3.5" />
    </Frame>
  );
}

/** Two empty card slots, dashed and hatched: Wishlist's ghost cards, for a list that holds decks or cards to come. */
export function GhostCards() {
  const ghost =
    "h-[81px] w-[58px] md:h-[103px] md:w-[74px] flex-none rounded-[7px] border border-dashed border-[color:var(--border-dashed)] [background:repeating-linear-gradient(135deg,var(--surface)_0_3px,var(--surface-rail)_3px_6px)]";
  return (
    <span
      aria-hidden
      data-empty-mark="ghosts"
      className="flex flex-none items-center gap-[10px]"
    >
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
