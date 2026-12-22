// The deck address a guided build lands on. A leaf with no imports: the shell reads it to pick a deck's loading screen, and the
// shell is imported by every route, so an import of `sheet.ts` there would make every route read the collection
// (`check:collection-routes`).

/** Where the parameter is written, and what `refused` means: `landingAfterCreate` in `sheet.ts`. */
export const GUIDED_REFUSED_PARAM = "guided";

/**
 * A drafted (v2) run that started lands with `?guided=building`: the deck's loading screen reads it and draws the wait's shape, so the
 * deck never shows before the build page (Hugh, 2026-12-21, staging). The gate drops it once the page is up (`GuidedGate`).
 */
export const GUIDED_BUILDING_VALUE = "building";
