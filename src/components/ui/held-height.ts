// The heights a modal or sheet holds while its content changes (Hugh, 2026-12-21; docs/agents/sheet-height.md, S2).
// `ModalChrome` takes them through `hold`; a hand-built dialog puts the class on its own box. Whole literal strings, so
// Tailwind sees each one. A box that holds a height takes no `md:h-auto` and needs no max-height beside it.

/** Desktop, a sheet 700px wide and up. */
export const HELD_WIDE = "md:h-[min(760px,85dvh)]";
/** Desktop, a narrower sheet. */
export const HELD_NARROW = "md:h-[min(640px,85dvh)]";
/**
 * Phone: 52px below the top of the VISIBLE window, so an open keyboard shortens the sheet instead of covering its foot.
 * For a box whose shell follows the visual viewport (`ui/visual-viewport.ts`); where it does not, `--vv-h` is unset and
 * this reads the layout viewport. `ModalChrome`'s own phone box is the same 52px.
 */
export const HELD_PHONE = "max-md:h-[calc(var(--vv-h,100dvh)-52px)]";

/**
 * The least any sheet stands (Hugh, 2026-12-22; docs/agents/sheet-height.md, M1): 360px, and never more than three
 * quarters of the visible window, so it stays under the maximum of every box that takes it, with a keyboard up too. A
 * box that fits its content takes both. `ModalChrome` and `SocialModal` write theirs against their own maximums, and on
 * desktop a small question takes only the phone's.
 */
export const FLOOR_PHONE = "max-md:min-h-[min(360px,calc(var(--vv-h,100dvh)*0.75))]";
export const FLOOR_DESKTOP = "md:min-h-[min(360px,75dvh)]";
