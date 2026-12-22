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

/**
 * A deck's address from a tile or Home's resume row: a deck whose drafted (v2) run is still going opens on the wait's shape too, as
 * Create does, so the deck never shows before the build page (Hugh, 2026-12-21). Structural, so this file stays a leaf.
 */
export function deckOpenHref(deckId: string, guided?: { status: string; draft?: boolean } | null): string {
  const building = guided?.status === "running" && guided.draft === true;
  return building ? `/decks/${deckId}?${GUIDED_REFUSED_PARAM}=${GUIDED_BUILDING_VALUE}` : `/decks/${deckId}`;
}
