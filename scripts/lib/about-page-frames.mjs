// The About pages' frames (plan `2026-10-27-about-visual.md`, PR 2, Task 2.2): where `scripts/capture-about.mjs` takes
// each capture `ABOUT_REGIONS` and `TOOL_REGIONS` name, at its width. Declarative, so a test holds the set whole: every
// capture a region or a tool crop names has a frame here, at the width its name says (`p-` 390x844, `d-` 1300x900).
//
// A frame is a route, or one of the fixture's decks (`pnpm fixtures:about`, by role) opened on a view:
//   - `deck`: `played` (whole, committed v1, a pending change after it, a stored analysis, one locked card) or `fresh`
//     (whole, never analyzed, no description: the Analyze press and the Describe field draw only on such a deck);
//   - `view`: the capture's `DECK_VIEW_STEPS` key (`your-deck`, `shopping`, `stats`, `notes`, `analysis`, `tuning`,
//     `games`, `versions`);
//   - `scroll`: `tabs` puts the deck's tab row under the header (the view leads, as the 390 set is shot); a selector
//     puts that element's top there instead (a deck's to-do card, Home's figures, the tuning hub); none leaves the page
//     at its top.
// `rearm` re-arms the feed's lead story before the frame. The Home frames without it (`p-home`, `p-home-in-use`,
// `d-home`) are Home with the feed on, shot for the sections the lead story does not box (Ready to build, the figures, the ?).

// `reveal` scrolls the page the least that brings that element fully above the frame's bottom chrome (Friends: the pod's
// Rule 0 check row, which otherwise sits half behind the phone's tab bar).
// `play` sets the life tracker's held game on the device before /play opens (`playEntry` in `capture-about.mjs`):
// `who` holds none (Who's playing opens), `game` a game in its second round, `over` the same game won.
// `inline` scrolls that element's own row sideways to its middle (a phone chip strip that runs past the frame's edge).
// `press` clicks that element (resolved from the page) once the frame is in place: the ⋯ menu, a call-out's Trade.
// A `path` may name `:friend` (Torin's public id, the cart stage's friend, `fixture().wishlistFriend`: those frames are shot
// with the cart frames, after `pnpm fixtures:about:cart`), `:fitSet` (the set with the most cards for Played) and `:played`.
// `press` may be a list, each clicked in turn once it is drawn; `bring` then scrolls that element to the top of the window the
// presses opened (`Guided build`'s setup and its example, which open over New deck). `fill` types into a field before the presses.
/** @typedef {{ width: "phone" | "desktop", path?: string, deck?: "played" | "fresh", view?: string, scroll?: string, reveal?: string, revealGap?: number, inline?: string, rearm?: true, play?: "who" | "game" | "over", fill?: { at: string, text: string }, press?: string | string[], bring?: string }} PageFrame */

/** The deck head's ⋯ (`DeckCardOverflow`, named for the deck it acts on). */
const DECK_MENU = "main button[aria-label^='Actions for']:visible";

/** New deck with the example's own commander picked (`src/lib/guided/example-build.json`), so the setup and the finished build are one deck. */
const NEW_DECK_THRANDUIL = "/decks/new?commander=4a5f76e7-40be-4b06-9935-4a3b2672e1c2";
/** With the commander already picked, both widths draw the build rows on the page, and Next stays unavailable until the deck has a name. */
const DECK_NAME = { at: "input[placeholder='My awesome deck']:visible", text: "Elvenking" };
const GUIDED_ROW = "label:has(input[value='guided']):visible";
const TO_SETUP = "button:visible:has-text('Next · Strategy')";
const THEMES = "body [role='dialog'] [data-testid='commander-read']:has(button)";
const SEE_EXAMPLE = "button:visible:has-text('See an example')";
const WINS = "body [data-guided-example] [data-testid='guided-win-conditions']";
/** A phone's win conditions fill its window alone, so it opens on the third of them, which leaves room for What we weighed below. */
const WINS_PHONE = `${WINS} li:nth-child(3)`;

/** @type {Record<string, PageFrame>} */
export const PAGE_FRAMES = {
  // ---- 390x844 -----------------------------------------------------------------------------------------------------
  "p-home": { width: "phone", path: "/" },
  "p-home-in-use": { width: "phone", path: "/", scroll: "[data-commitments]" },
  "p-home-feed": { width: "phone", path: "/", rearm: true },
  "p-home-tracker": { width: "phone", path: "/", scroll: "[data-testid='home-tracker-idle']" },
  "p-collection": { width: "phone", path: "/collection" },
  "p-collection-tokens": { width: "phone", path: "/collection?quick=token", inline: "[data-quick-chip='token']:visible" },
  "p-history": { width: "phone", path: "/collection/history", scroll: "#value" },
  "p-upload": { width: "phone", path: "/collection/replace" },
  "p-commanders": { width: "phone", path: "/commanders" },
  "p-discover": { width: "phone", path: "/discover" },
  "p-decks": { width: "phone", path: "/decks" },
  "p-guided-setup": { width: "phone", path: NEW_DECK_THRANDUIL, fill: DECK_NAME, press: [GUIDED_ROW, TO_SETUP], bring: THEMES },
  "p-guided-ready": { width: "phone", path: NEW_DECK_THRANDUIL, press: SEE_EXAMPLE, bring: WINS_PHONE },
  "p-deck-top": { width: "phone", deck: "played", view: "your-deck", scroll: "[data-todo-card]" },
  // About refresh R2: the deck head unscrolled (Sample hand's button), and the deck ⋯ pressed open (Share a link's row).
  "p-deck-head": { width: "phone", deck: "played", view: "your-deck" },
  "p-deck-share": { width: "phone", deck: "played", view: "your-deck", press: DECK_MENU },
  // A set page with the played deck picked in Deck ▾ (`:fitSet`, the fixture's set with the most cards for it).
  // Revealed so the picked deck's box is whole above the tab bar: clipped at the foot, its pin fell off the picture.
  "p-set-deck": { width: "phone", path: "/collection/sets/:fitSet?deck=:played", reveal: "[aria-labelledby^='set-deck-']" },
  "p-deck-your-deck": { width: "phone", deck: "played", view: "your-deck", scroll: "[data-decklist-row]:has([data-testid^='card-fact-'])" },
  "p-deck-maybe": { width: "phone", deck: "played", view: "your-deck", scroll: "[data-maybe-box]" },
  "p-deck-analysis": { width: "phone", deck: "fresh", view: "analysis", scroll: "#deck-description-field" },
  // The findings lead: the bracket card sits above them on an analyzed deck.
  "p-deck-analysis-read": { width: "phone", deck: "played", view: "analysis", scroll: "[data-testid='findings-block']" },
  "p-analysis-tuning": { width: "phone", deck: "played", view: "tuning", scroll: "[data-tool-tile='suggested']" },
  "p-deck-versions": { width: "phone", deck: "played", view: "versions", scroll: "tabs" },
  "p-deck-games": { width: "phone", deck: "played", view: "games", scroll: "tabs" },
  "p-deck-stats": { width: "phone", deck: "played", view: "stats", scroll: "[data-stats-card='curve']" },
  "p-deck-notes": { width: "phone", deck: "played", view: "notes", scroll: "tabs" },
  "p-deck-shopping": { width: "phone", deck: "played", view: "shopping", scroll: "tabs", reveal: "[data-testid='other-ways']:has([data-testid='standin-glyph'])" },
  // The all-decks cart in By friend, at its top (Small items 7, item 6): the fixture's six decks and four friends.
  // At 390 the first friend's first row sits under the tab bar at the top of the page: the least scroll that brings its
  // buy tag above it keeps the total in frame, so all five labels share the one shot as the board draws them.
  "p-cart": { width: "phone", path: "/decks/shopping?view=friend", reveal: "[data-friend-line] button[aria-label^='Bought ']" },
  // /friends at its top (your signature card, Add a friend): the pod's Rule 0 row sits a screen below them at 390.
  "p-friends-head": { width: "phone", path: "/friends" },
  "p-friends": { width: "phone", path: "/friends", reveal: "[data-testid='pod-rule-zero']" },
  "p-friend": { width: "phone", path: "/friends/:friend/wishlist", reveal: "[data-testid='have-callout']" },
  "p-friend-trade": { width: "phone", path: "/friends/:friend/wishlist", press: "main [data-testid='have-callout'] button:has-text('Trade')" },
  // The life tracker last: a game held on the device turns Home's Start card into Resume.
  "p-play-who": { width: "phone", path: "/play", play: "who" },
  "p-play-table": { width: "phone", path: "/play", play: "game" },
  "p-play-turn": { width: "phone", path: "/play", play: "game", press: "[data-testid='strip-menu']" },
  "p-play-after": { width: "phone", path: "/play", play: "over" },

  // ---- 1300x900 ----------------------------------------------------------------------------------------------------
  "d-home": { width: "desktop", path: "/" },
  "d-home-feed": { width: "desktop", path: "/", rearm: true },
  "d-home-tracker": { width: "desktop", path: "/", reveal: "[data-testid='home-tracker-idle']" },
  "d-collection2": { width: "desktop", path: "/collection" },
  "d-collection-tokens": { width: "desktop", path: "/collection?quick=token" },
  // Revealed so the Value box ends above the foot: run off it, its bracket rounded past the picture's edge.
  "d-history": { width: "desktop", path: "/collection/history", reveal: "#value", revealGap: 32 },
  "d-upload": { width: "desktop", path: "/collection/replace" },
  "d-commanders": { width: "desktop", path: "/commanders" },
  "d-discover": { width: "desktop", path: "/discover" },
  "d-decks2": { width: "desktop", path: "/decks" },
  "d-guided-setup": { width: "desktop", path: NEW_DECK_THRANDUIL, fill: DECK_NAME, press: [GUIDED_ROW, TO_SETUP], bring: THEMES },
  "d-guided-ready": { width: "desktop", path: NEW_DECK_THRANDUIL, press: SEE_EXAMPLE, bring: WINS },
  "d-deck-top": { width: "desktop", deck: "played", view: "your-deck" },
  "d-deck-share": { width: "desktop", deck: "played", view: "your-deck", press: DECK_MENU },
  "d-set-deck": { width: "desktop", path: "/collection/sets/:fitSet?deck=:played" },
  "d-deck-maybe": { width: "desktop", deck: "played", view: "your-deck", scroll: "[data-maybe-box]" },
  "d-deck-list": { width: "desktop", deck: "played", view: "your-deck", scroll: "tabs", reveal: "[data-decklist-row]:has([data-testid^='card-fact-'])" },
  "d-analysis": { width: "desktop", deck: "played", view: "analysis", scroll: "tabs" },
  "d-analysis-tuning": { width: "desktop", deck: "played", view: "tuning", scroll: "[data-tool-tile='suggested']" },
  "d-analysis-describe": { width: "desktop", deck: "fresh", view: "analysis", scroll: "tabs" },
  "d-versions-precon": { width: "desktop", deck: "played", view: "versions", scroll: "tabs" },
  "d-games": { width: "desktop", deck: "played", view: "games", scroll: "tabs" },
  "d-stats": { width: "desktop", deck: "played", view: "stats", scroll: "tabs", reveal: "[data-stats-card='curve']" },
  "d-notes": { width: "desktop", deck: "played", view: "notes", scroll: "tabs" },
  "d-shopping": { width: "desktop", deck: "played", view: "shopping", scroll: "tabs" },
  "d-cart": { width: "desktop", path: "/decks/shopping?view=friend" },
  "d-friends": { width: "desktop", path: "/friends" },
  "d-friend": { width: "desktop", path: "/friends/:friend/wishlist" },
  "d-friend-trade": { width: "desktop", path: "/friends/:friend/wishlist", press: "main [data-testid='have-callout'] button:has-text('Trade')" },
  "d-play-who": { width: "desktop", path: "/play", play: "who" },
  "d-play-table": { width: "desktop", path: "/play", play: "game" },
  "d-play-turn": { width: "desktop", path: "/play", play: "game", press: "[data-testid='strip-menu']" },
  "d-play-after": { width: "desktop", path: "/play", play: "over" },
};

/** The two widths' viewports, and the device scale each is shot at. */
export const PAGE_VIEWPORTS = {
  phone: { width: 390, height: 844, scale: 2, isMobile: true },
  desktop: { width: 1300, height: 900, scale: 1.5, isMobile: false },
};

/**
 * A desktop tool card's crop around its control, in CSS px of the 1300x900 frame: 3:2, at least `MIN_W` wide and at
 * least `PAD` clear of the control on each side where the frame allows, kept inside the frame.
 */
export function toolCrop(rect, view = PAGE_VIEWPORTS.desktop, { MIN_W = 650, PAD = 24 } = {}) {
  // Wide enough for the control's width AND, at 3:2, its height, so a tall control is not cut top and bottom.
  const width = Math.min(view.width, Math.max(MIN_W, Math.ceil(rect.width + 2 * PAD), Math.ceil(((rect.height + 2 * PAD) * 3) / 2)));
  const height = Math.min(view.height, Math.round((width * 2) / 3));
  const cx = rect.x + rect.width / 2;
  const cy = rect.y + rect.height / 2;
  const left = Math.round(Math.min(Math.max(0, cx - width / 2), view.width - width));
  const top = Math.round(Math.min(Math.max(0, cy - height / 2), view.height - height));
  const clamp = (n) => Math.min(1, Math.max(0, n));
  const x0 = clamp((rect.x - left) / width);
  const y0 = clamp((rect.y - top) / height);
  const x1 = clamp((rect.x + rect.width - left) / width);
  const y1 = clamp((rect.y + rect.height - top) / height);
  return { left, top, width, height, halo: [x0, y0, x1 - x0, y1 - y0] };
}

/**
 * True when two decoded images are the same picture: same size, and no pixel differs by more than `tolerance` in any
 * channel. The tolerance absorbs encoder noise; there is no share of pixels allowed to differ, because one changed digit
 * at 2x is only 100 to 250 pixels, and a picture judged unchanged keeps a stale image beside a fresh manifest. A re-capture is written only when this is false (d9's weight rule: decode-compare,
 * never byte-compare, so an unchanged screen adds nothing to the repository).
 */
export function samePixels(a, b, { tolerance = 8, share = 0 } = {}) {
  if (!a || !b || a.width !== b.width || a.height !== b.height || a.channels !== b.channels) return false;
  const { data: x } = a;
  const { data: y } = b;
  if (x.length !== y.length) return false;
  const ch = a.channels;
  const limit = Math.floor((x.length / ch) * share);
  let off = 0;
  for (let i = 0; i < x.length; i += ch) {
    for (let c = 0; c < ch; c += 1) {
      if (Math.abs(x[i + c] - y[i + c]) > tolerance) {
        off += 1;
        if (off > limit) return false;
        break;
      }
    }
  }
  return true;
}

/**
 * How much of a region the photograph actually shows (the coordinator's fix round, finding 4): `rect` sampled on a
 * `grid`×`grid` lattice, a point counting only when it is inside the frame AND under none of `occluders`, the fixed or
 * sticky chrome drawn over the page (the phone's tab bar, the deck's add dock, a sticky header). Returns the visible
 * share of the region, the bounding box of what is visible (CSS px, or null), and whether that is enough to label:
 * `MIN_SHARE` of the region, or, for a region taller or wider than the frame can hold, `MIN_FRAME` of the frame's area.
 * A sliver at the frame's edge or behind the tab bar is NOT in frame.
 */
export function visibleRegion(rect, view, occluders = [], { grid = 20, MIN_SHARE = 0.6, MIN_FRAME = 0.25 } = {}) {
  if (!rect || !(rect.width > 0) || !(rect.height > 0)) return { share: 0, box: null, ok: false };
  const inside = (o, x, y) => x >= o.x && x <= o.x + o.width && y >= o.y && y <= o.y + o.height;
  let seen = 0;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const dx = rect.width / grid, dy = rect.height / grid;
  for (let i = 0; i < grid; i += 1) {
    for (let j = 0; j < grid; j += 1) {
      const x = rect.x + (i + 0.5) * dx;
      const y = rect.y + (j + 0.5) * dy;
      if (x < 0 || y < 0 || x > view.width || y > view.height) continue;
      if (occluders.some((o) => inside(o, x, y))) continue;
      seen += 1;
      x0 = Math.min(x0, x - dx / 2);
      y0 = Math.min(y0, y - dy / 2);
      x1 = Math.max(x1, x + dx / 2);
      y1 = Math.max(y1, y + dy / 2);
    }
  }
  const share = seen / (grid * grid);
  if (seen === 0) return { share, box: null, ok: false };
  const box = {
    x: Math.max(0, x0),
    y: Math.max(0, y0),
    width: Math.min(view.width, x1) - Math.max(0, x0),
    height: Math.min(view.height, y1) - Math.max(0, y0),
  };
  const ok = share >= MIN_SHARE || share * rect.width * rect.height >= MIN_FRAME * view.width * view.height;
  return { share, box, ok };
}
