// The heights a modal or sheet holds while its content changes (Hugh, 2026-12-21; docs/agents/sheet-height.md, S2).
// `ModalChrome` takes them through `hold`; a hand-built dialog puts the class on its own box. Whole literal strings, so
// Tailwind sees each one. A box that holds a height takes no `md:h-auto` and needs no max-height beside it.

/** Desktop, a sheet 700px wide and up. */
export const HELD_WIDE = "md:h-[min(760px,85dvh)]";
/** Desktop, a narrower sheet. */
export const HELD_NARROW = "md:h-[min(640px,85dvh)]";
