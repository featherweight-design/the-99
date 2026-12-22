// The card grid's column tracks, shared by `/collection`'s grid and the set page's, so the two
// draw the same number of columns at the same width (Hugh, 2026-10-13, bug batch C item 4).
//
// The phone is an explicit 3-up: auto-fill would collapse a 178px floor to one column there.
// From `md` the track is a TILE FLOOR rather than a column count (card-captions readiness,
// erratum 5): six at the 1300px reference width, three at 768. `auto-fill`, never `auto-fit`,
// which would stretch a filtered-down row across the whole width.
export const CARD_GRID_TRACKS = "grid-cols-3 md:grid-cols-[repeat(auto-fill,minmax(178px,1fr))]";

/**
 * Tiles whose art the server HTML asks for. The server cannot know the width, so this is a fixed
 * count rather than columns times rows. The track is `minmax(178px, 1fr)` with a 20px gap beside
 * the 62px rail and 34px of padding a side, so it holds 6 columns at 1300px, 7 at 1536 and 9 at
 * 1920, and a first screen is about 18 tiles at 1300x900 and 27 at 1920x1080; on a phone it is
 * three columns. Every eager tile is art downloading beside the page's scripts,
 * so the count is a trade between first art and time to interactive. Measured on the slow profile
 * (list payload plan, PR 4): 4 eager tiles hydrate as fast as bare `/collection` at 1300 and 390
 * and paint first art 10.5s and 4.3s sooner than none; 12 cost ~4.7s of hydration at 1300.
 */
export const GRID_EAGER_TILES = 4;
