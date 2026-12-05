import type { PageTour } from "./page-tours";
import { TOUR_HREF, TOUR_PARAM } from "../copy/discovery";

/**
 * The routes each page tour is mounted on, by the layout or page that draws it. Keyed by `PageTour`, so a sixth tour does
 * not type-check until its routes are named here; `tour-route.test.ts` walks `src/app` and fails when a route that
 * mounts a tour is missing from this table, or one listed here does not mount it. Static siblings of a dynamic segment
 * (`/decks/new`, `/friends/requests`) win over it in the router, so they are excluded here too.
 */
export const PAGE_TOUR_ROUTES = {
  // `collection/(list)/layout.tsx`, which also wraps a set's own page (`sets/[code]`).
  collection: /^\/collection(?:\/(?:history|proxies|sets(?:\/[^/]+)?|wishlist))?$/,
  // `commanders/(list)/layout.tsx`.
  commanders: /^\/commanders(?:\/(?:choose|discover|hidden))?$/,
  // `decks/[id]/page.tsx` alone: its changes and import screens draw no tour.
  deck: /^\/decks\/(?!(?:import|new|precons|shopping)$)[^/]+$/,
  // `friends/page.tsx`.
  friends: /^\/friends$/,
  // `friends/[publicId]/(tabs)/layout.tsx`.
  friendPage: /^\/friends\/(?!(?:requests|table)$)[^/]+(?:\/(?:decks|spares|wishlist))?$/,
} as const satisfies Record<PageTour, RegExp>;

/** The page tour this pathname draws, or null: Home's tour is the menu's fallback. */
export function pageTourAt(pathname: string): PageTour | null {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  for (const [tour, route] of Object.entries(PAGE_TOUR_ROUTES) as [PageTour, RegExp][]) {
    if (route.test(path)) return tour;
  }
  return null;
}

/**
 * Where the account menu's `Take the tour` goes from `pathname` (Hugh, 2026-11-30): a page with its own tour asks for it
 * there (`?tour=1` on the same route, keeping its other parameters, so a press on that page restarts its tour), and
 * every other page goes to Home's tour.
 */
export function tourHrefFrom(pathname: string, search = ""): string {
  if (pageTourAt(pathname) === null) return TOUR_HREF;
  const params = new URLSearchParams(search);
  params.set(TOUR_PARAM, "1");
  return `${pathname}?${params.toString()}`;
}
