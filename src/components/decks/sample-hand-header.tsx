// Sample hand's place in the desktop deck header (handoff F2–F4), shared by the header and its loading mirror so the
// row never shifts when the page lands. Container widths are the header's own `@container` (window ≈ header + 62px).
// Measured every 4px from 768 to 1600 in design R4: the row never wraps sooner than it does without the button.
//   Sample hand worded: header ≥ 1238px, or 1010–1199px. Otherwise the 32px glyph square.
//   Update from a list in full: header ≥ 1302px, or 1074–1199px. Otherwise Update's short label.
// Tailwind's `@max-[N]` is `width < N`, so each boundary below is the first width that changes.

/** The worded label's span: hidden (still the accessible name) in the two tight bands. */
export const HAND_LABEL = "whitespace-nowrap @max-[1010px]:sr-only @min-[1200px]:@max-[1238px]:sr-only";
/** The button's box: a ghost pill, or a 32px square on its glyph in the tight bands. */
export const HAND_BUTTON =
  "flex h-[32px] items-center justify-center gap-[6px] px-[14px] text-[12.5px] @max-[1010px]:w-[32px] @max-[1010px]:px-0 @min-[1200px]:@max-[1238px]:w-[32px] @min-[1200px]:@max-[1238px]:px-0";
/** Update from a list, full: hidden where it would wrap the row. */
export const UPDATE_FULL = "@max-[1074px]:hidden @min-[1200px]:@max-[1302px]:hidden";
/** Update's short label ("Update"), shown exactly where the full one hides. */
export const UPDATE_SHORT = "hidden @max-[1074px]:inline @min-[1200px]:@max-[1302px]:inline";

/** The header button's mark: two cards, one behind the other. The back card is drawn only where it shows, ending
 *  2px short of the front card, so no stroke crosses another. Stroke follows the Export glyph (2px, --fg-faint). */
export function SampleHandGlyph({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="var(--fg-faint)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M7 17H5a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h7a2 2 0 0 1 2 2" />
      <rect x="11" y="8" width="10" height="14" rx="2" />
      {/* A pip on the front card, so the pair reads as cards rather than as Copy. */}
      <path d="M16 12.5l2 2.5-2 2.5-2-2.5z" />
    </svg>
  );
}
