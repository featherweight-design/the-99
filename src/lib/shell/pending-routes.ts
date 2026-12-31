import type { shellCopy } from "../copy/shell";

export type LoadingKey = keyof typeof shellCopy.loading;

/**
 * Which screen a route shows while it loads: the words the navigation-pending overlay draws when a
 * press is still pending at 400ms, and the words the shell's page-load fallback streams on a direct
 * load or refresh (navigation-pending escalation addendum, E4). It is exactly what the retired
 * `loading.tsx` files resolved: each route's nearest boundary.
 *
 * KEPT routes keep their own `loading.tsx`, so their screen commits at press, and they get no
 * overlay (addendum, "Files and tests"), bar the two `pendingRouteFor` names. `choose` is Help me choose's own screen (`ChooseLoading`),
 * which picks the form or the results skeleton by address, never the crown screen.
 */
export type PendingRoute =
  | { kind: "overlay"; key: LoadingKey; atPress?: true; soon?: true; shape?: "stats" | "deck" }
  | { kind: "kept"; screen: LoadingKey | "choose" | "precons" | "credits" };

/** The path a link or push goes to, without its query or hash. */
export function pathOf(href: string): string {
  const path = href.split(/[?#]/)[0] || "/";
  return path.length > 1 ? path.replace(/\/+$/, "") : path;
}

/**
 * `from` is the page the press leaves, when there is one (the navigation provider has it; a direct load has none). It
 * matters for two routes. Help me choose keeps its own `loading.tsx`, which commits at press only while the
 * Commanders place's layout is already mounted. From a page outside the place that layout is new, it awaits the place
 * counts, collection stats and tour stamp, and no boundary below it can paint until it resolves: the old page stays up
 * and then jumps (#3656). Such a press takes the overlay's form screen at 400ms like every other route, and the
 * route's own boundary still covers the wait once the layout is in.
 *
 * Inside the place the layout is mounted, but the boundary still commits only when the router can paint it: from a
 * live prefetch entry, or from the server's first byte. A reader who has sat on For you past the entry's life (or
 * presses before it lands) saw the tab highlight move and the old page stay up for the whole server wait, because a
 * kept route draws no overlay. A press on the form address (no results) therefore takes the form screen at PRESS
 * (`atPress`), confined under the strip like every in-place run; the boundary's identical screen takes over beneath it
 * when it commits. A results address keeps its own boundary: its screen is a header and rows the overlay cannot draw.
 *
 * A deck (`/decks/<id>`) has the same gap: its `loading.tsx` commits at once from a live prefetch entry, but Next drops that
 * entry about five minutes after the list was drawn, and the next press then showed nothing for the whole server wait. Its
 * overlay is `soon` (the 120ms every navigation mark waits), not `atPress`: a hovered tile's whole page is often already
 * here, and a screen painted at the press would flash over a deck that has landed. A building guided deck's address
 * (`?guided=building`, `deckOpenHref`) takes the same overlay, which reads the address and draws the wait, never the deck.
 */
export function pendingRouteFor(href: string, from?: string): PendingRoute {
  const route = routeFor(href);
  if (route.kind === "kept" && route.screen === "choose" && from !== undefined && !inCommandersPlace(from)) {
    return { kind: "overlay", key: "deckNew" };
  }
  if (route.kind === "kept" && route.screen === "choose" && from !== undefined && !isResultsAddress(href)) {
    return { kind: "overlay", key: "deckNew", atPress: true };
  }
  if (from !== undefined && isDeckPage(href)) {
    return { kind: "overlay", key: "decks", soon: true, shape: "deck" };
  }
  return route;
}

function queryOf(href: string): URLSearchParams {
  return new URLSearchParams(href.split("#")[0]!.split("?")[1] ?? "");
}

/** `/decks/<id>` itself: not one of its sub-routes, and not a named route under `/decks`. */
function isDeckPage(href: string): boolean {
  const route = routeFor(href);
  return route.kind === "kept" && route.screen === "decks" && pathOf(href).split("/").filter(Boolean).length === 2;
}

/**
 * Whether a Help me choose address opens a read's results rather than the form (`ChooseLoading` draws by the same test:
 * `parseChooseParams` reads `v=results`). The parser is not imported: its module reaches the collection-reading graph,
 * and the shell is imported by every route, which would ship that graph to every route.
 */
function isResultsAddress(href: string): boolean {
  return queryOf(href).get("v") === "results";
}

/** The `?view=` a `/decks` address asks for (`page.tsx` reads the same parameter). */
function viewOf(href: string): string | null {
  return queryOf(href).get("view");
}

/** The four routes under `commanders/(list)/layout.tsx`: `/commanders/[slug]` is a sibling outside the group. */
function inCommandersPlace(href: string): boolean {
  const [top, second] = pathOf(href).split("/").filter(Boolean);
  return top === "commanders" && (second === undefined || second === "discover" || second === "choose" || second === "hidden");
}

function routeFor(href: string): PendingRoute {
  const seg = pathOf(href).split("/").filter(Boolean);
  const [top, second, third] = seg;
  switch (top) {
    case undefined:
      return { kind: "overlay", key: "home" };
    case "about":
    case "ai":
    case "new":
    case "privacy":
    case "terms":
      return { kind: "overlay", key: "about" };
    case "collection":
      // Decks for your new cards keeps its own boundary: the boxes' shapes. A direct load streams the collection screen first.
      if (second === "new-cards") return { kind: "kept", screen: "collection" };
      if (second === "proxies") return { kind: "overlay", key: "proxies" };
      if (second === "sets") return { kind: "overlay", key: third ? "setGrid" : "sets" };
      return { kind: "overlay", key: "collection" };
    case "commanders":
      // Help me choose, a tab of the Commanders place, keeps the loading screen it had at /decks/new/choose.
      if (second === "choose") return { kind: "kept", screen: "choose" };
      // Discover keeps the loading screen it had at /discover, not the owned list's.
      if (second === "discover") return { kind: "overlay", key: "discover" };
      return { kind: "overlay", key: "commanders" };
    // The public card and commander pages (launch epic F3). The app never routes a member to either (Locked 3) and a stranger
    // gets the bare shell, which draws no loading screen, so these only name what a member's direct load would stream: the
    // commander page under the commanders screen, as its signed-in twin, and the card page under the root's.
    case "card":
      return { kind: "overlay", key: "home" };
    case "commander":
      return { kind: "overlay", key: "commanders" };
    case "credits":
      return { kind: "kept", screen: "credits" };
    case "release":
      return { kind: "overlay", key: "release" };
    case "discover":
      return { kind: "overlay", key: "discover" };
    case "decks":
      // Stats loading R1 (L1): `/decks?view=stats` draws the Stats view's own shape (`StatsLoading`), not the crown screen. Its words
      // stay the decks screen's, for anything that reads the key alone.
      if (second === undefined) return viewOf(href) === "stats" ? { kind: "overlay", key: "decks", shape: "stats" } : { kind: "overlay", key: "decks" };
      // `/decks/import` inherited the /decks boundary (audit correction 5).
      if (second === "import") return { kind: "overlay", key: "decks" };
      // `/decks/shopping` (the all-decks cart) is a list route like `/decks`, not a deck id.
      if (second === "shopping") return { kind: "overlay", key: "decks" };
      // `/decks/precons` and an open precon are list routes too, never a deck id.
      // The LIST keeps its own boundary (`precons/(list)/loading.tsx`: tiles, not the crown) and so gets no overlay; an open
      // precon sits outside that route group and keeps the decks screen.
      if (second === "precons") return third === undefined ? { kind: "kept", screen: "precons" } : { kind: "overlay", key: "decks" };
      if (second === "new") return third === "choose" ? { kind: "kept", screen: "choose" } : { kind: "overlay", key: "deckNew" };
      if (third === "import") return { kind: "kept", screen: "deckUpdate" };
      return { kind: "kept", screen: "decks" };
    default:
      // A route with no boundary of its own showed the root's.
      return { kind: "overlay", key: "home" };
  }
}
