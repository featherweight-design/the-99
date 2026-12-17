// Public deck link R2 (2026-12-17): a deck with a live link. The Hidden from friends mark's sibling: the same 20-unit
// stroke drawing at 1.6, a link in place of the struck Friends glyph. ONE drawing for the deck header's mark, the /decks
// tile's glyph and the /decks key, drawn beside the hidden mark where both apply (the two are separate, Q2).

import { publicDeckCopy } from "../../lib/copy/public-deck";

export function PublicLinkGlyph({ size }: { size: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      data-public-link-glyph
      className="flex-none"
    >
      <path d="M8.4 11.6a3.3 3.3 0 0 0 4.7 0l2.9-2.9a3.3 3.3 0 0 0-4.7-4.7l-1.1 1.1" />
      <path d="M11.6 8.4a3.3 3.3 0 0 0-4.7 0L4 11.3a3.3 3.3 0 0 0 4.7 4.7l1.1-1.1" />
    </svg>
  );
}

/** The deck header's mark, in its chips row after the hidden mark: the glyph and its words. A mark, not a press. */
export function PublicLinkMark() {
  return (
    <span data-public-link className="inline-flex h-[24px] flex-none items-center gap-[6px] font-mono text-[11px] text-[color:var(--fg-muted)]">
      <PublicLinkGlyph size={14} />
      {publicDeckCopy.menu.mark}
    </span>
  );
}
