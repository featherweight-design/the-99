/**
 * A sticky page head's `top` on the phone: it rides under a returned header, which publishes the room it takes as
 * `--header-offset` (0 while the header is in the page or away, and on desktop, where there is no header).
 * There is no `top` transition. The offset jumps in the commit that moves the header, and `useQuickReturn` hands every
 * `RIDES_HEADER` head the difference back as a compositor `translate` on the header's own length and curve, so their
 * edges stay together both ways (shell motion handoff, H3). Every class spelled whole so Tailwind sees it.
 */
export const UNDER_HEADER = "top-[var(--header-offset,0px)]";

/**
 * Spread on every sticky head whose `top` sits on `--header-offset` (alone or inside a `calc`): the marker
 * `useQuickReturn` finds the heads to move with the header by.
 */
export const RIDES_HEADER = { "data-rides-header": "" } as const;
