import { revalidatePath } from "next/cache";
import { revalidateUserLists } from "../cache/user-lists";

/**
 * Every route that renders a figure read out of `collection_items`.
 *
 * A collection replace changes all of them at once, so the confirm has to invalidate all of
 * them. This list was assembled by reading and it was wrong three review rounds running, each
 * round naming a route the previous one had missed — so it is now a CHECKED list:
 * `pnpm check:collection-routes` walks every `page.tsx`, follows its imports, and fails when
 * what it finds disagrees with what is written here. Adding a route that reads the collection
 * therefore breaks CI until it is named here.
 *
 * `dynamic` is not decoration. `revalidatePath` needs its second argument for a route with a
 * `[param]` in it, and silently does nothing without one — which is exactly how a missing
 * invalidation hides.
 *
 * The literal list lives in `src/` rather than being computed, because computing it means
 * walking the filesystem, and a server action must not do that. The check is what keeps the
 * literal honest.
 */
export type CollectionRoute = { path: string; dynamic: boolean };

export const COLLECTION_ROUTES: CollectionRoute[] = [
  { path: "/", dynamic: false },
  // /about renders NOTHING out of the collection. It is here because
  // `check:collection-routes` answers by import reachability — the page reads
  // `user_prefs` through `db/schema`, and `collectionItems` is declared in that
  // same module — so the checker cannot tell the two apart without being taught
  // to look inside a barrel it deliberately treats as opaque.
  //
  // Listed rather than exempted, and the check left alone: it was wrong three
  // review rounds running when it was a hand-written list, and its conservative
  // answer costs one pointless revalidation of a static reference page. Making
  // it cleverer to spare that is the trade in the wrong direction.
  { path: "/about", dynamic: false },
  // /preview/landing renders NOTHING out of the collection (the signed-out landing, catalog reads only). Listed for the same
  // reason as /about: it reaches `db/schema` by import, where `collectionItems` is declared.
  { path: "/preview/landing", dynamic: false },
  // /announcements renders NOTHING out of the collection (public Wizards posts only, read per request). Listed for the
  // same reason as /about: it reaches `db/schema` by import, where `collectionItems` is declared.
  { path: "/announcements", dynamic: false },
  // /about/[area] (the six visual pages) is listed for the same reason, and is dynamic.
  { path: "/about/[area]", dynamic: true },
  // /about/rules (the Commander rules page) is listed for the same reason as /about: it reaches `db/schema` by import.
  { path: "/about/rules", dynamic: false },
  // /friends/table/[id]/play reaches the collection by import only (the table roster read), like the pages above.
  { path: "/friends/table/[id]/play", dynamic: true },
  // /play (life tracker entry) renders nothing out of the collection: it reads the viewer's decks for Who's playing,
  // and reaches `db/schema` by import. Listed for the same reason as /about.
  { path: "/play", dynamic: false },
  // The release page: its cells, deck fits and Your set count read the collection (the preview reads it uncached).
  { path: "/release/[code]", dynamic: true },
  { path: "/release/[code]/preview", dynamic: true },
  // /report renders nothing out of the collection either: its form is the shared Report a problem body, and the page reaches
  // `db/schema` (the switch read), the same import-reachability answer as /about. Listed for the same reason.
  { path: "/report", dynamic: false },
  // /unsubscribe renders NOTHING out of the collection (the launch email's unsubscribe page). Listed for the same reason as
  // /about: it reaches `db/schema` by import, where `collectionItems` is declared.
  { path: "/unsubscribe", dynamic: false },
  // /credits reads the collection's card count (`getCollectionStats`) for the Welcome cell's sheet: before a collection
  // the sheet draws the lock line, once cards are in Help me choose leads with Try it (welcome credits D2). So a replace
  // does change what it draws, and the listing is needed, not merely conservative.
  { path: "/credits", dynamic: false },
  // /admin is listed for the same reason as /about: it reads `model_calls` and the admin's own
  // settings, and reaches `db/schema` (and from there `collectionItems`) by import. The cost is one
  // pointless revalidation of a page only the admin opens.
  { path: "/admin", dynamic: false },
  // /admin/flags likewise draws nothing from the collection. It reads the switch overrides and,
  // when Clerk cannot answer, the stored user ids (`lib/admin/accounts.ts`), so it imports `db`, and
  // `db` imports the whole schema. The import cannot be cut, since the page must query; listed as
  // /about and /admin are, for one pointless revalidation of a page only the admin opens.
  { path: "/admin/flags", dynamic: false },
  // A switch's page, for the same schema import (admin plan 8b).
  { path: "/admin/flags/[name]", dynamic: true },
  // The Groups pages (admin plan 9a) read the same switch state and account list, for the same reason.
  { path: "/admin/groups", dynamic: false },
  { path: "/admin/groups/new", dynamic: false },
  { path: "/admin/groups/[id]", dynamic: true },
  // The Accounts pages (admin plan 9b) read the same switch state, the account list and model_calls.
  { path: "/admin/accounts", dynamic: false },
  { path: "/admin/accounts/[clerkId]", dynamic: true },
  // Models (admin plan 10) reads model_calls through the Costs reads, for the same schema import.
  { path: "/admin/models", dynamic: false },
  // The Invites tab (invites plan PR 6b) reads the account list and the invite tables, for the same schema import.
  { path: "/admin/invites", dynamic: false },
  // A flyer code's print page (flyer trial 4c) reads the flyer tables, for the same schema import.
  { path: "/admin/invites/flyers/[code]", dynamic: true },
  // The Payments tab (admin plan A2b) reads the Costs reads and the payment tables, for the same schema import.
  { path: "/admin/payments", dynamic: false },
  // The Feedback tab (flyer trial admin Feedback) reads the feedback table and the account list, for the same schema import.
  { path: "/admin/feedback", dynamic: false },
  // The Lore tab (Card of the week, Admin › Lore) reads the lore tables and the catalog, for the same schema import.
  { path: "/admin/lore", dynamic: false },
  { path: "/admin/lore/new", dynamic: false },
  { path: "/admin/lore/[id]", dynamic: true },
  { path: "/collection", dynamic: false },
  // Reads `getCollectionStats` for the current card count the replace flow quotes back.
  { path: "/collection/replace", dynamic: false },
  // The receipt for one import. Its money sections are frozen, but its contested rows are read
  // live against the claim model — so a later replace changes what an older receipt says about
  // who is short, and a cached one would keep answering for a collection that is gone.
  { path: "/collection/replace/summary/[uploadId]", dynamic: true },
  // Reads `getCollectionStats` twice over: for the subtitle's second clause and
  // for whether that clause renders at all. A replace changes both.
  { path: "/collection/proxies", dynamic: false },
  // The ledger's own list: every collection write adds an entry to it.
  { path: "/collection/history", dynamic: false },
  { path: "/collection/sets", dynamic: false },
  { path: "/collection/sets/[code]", dynamic: true },
  // The wishlist tab: each tile's `have` is the collection's count, and a write that reaches a want collects the
  // line, so the list and the one-time strip both move with the collection.
  { path: "/collection/wishlist", dynamic: false },
  { path: "/commanders", dynamic: false },
  { path: "/commanders/[slug]", dynamic: true },
  { path: "/decks", dynamic: false },
  { path: "/decks/[id]", dynamic: true },
  { path: "/decks/[id]/changes", dynamic: true },
  // `getDeckDetail`'s rows carry an `owned` flag per card.
  { path: "/decks/[id]/import", dynamic: true },
  { path: "/decks/import", dynamic: false },
  // The commander picker lists the legends the player owns.
  { path: "/decks/new", dynamic: false },
  // Help me choose ranks and badges commanders by what the player owns.
  // The Commanders place (menu and Home, PR 1): the same lists at their tab addresses.
  { path: "/commanders/choose", dynamic: false },
  { path: "/commanders/discover", dynamic: false },
  // The Hidden tab (hide-commander PR 4): each row says which list an Unhide puts it back in, by ownership.
  { path: "/commanders/hidden", dynamic: false },
  { path: "/decks/shopping", dynamic: false },
  { path: "/decks/precons", dynamic: false },
  { path: "/decks/precons/[fileName]", dynamic: true },
  // An early decklist (announcements UI 6) counts what the reader owns, as the open precon does.
  { path: "/decks/precons/early/[id]/[position]", dynamic: true },
  // A friend link's landing (Social R1) reads the link, never the collection; it imports `db` for that, and
  // `db` the whole schema. Listed as /about is, for one pointless revalidation.
  { path: "/friend/[token]", dynamic: true },
  // The newcomer's pages (Invites PR 5) read an invite's row and the sender's profile, never the collection; they reach
  // the schema through `db` (`/join`) and through the friend card's type import (`/sign-up`). Listed as the friend link is.
  { path: "/join/[token]", dynamic: true },
  // /sign-up also draws the in-app sign-up by invitation (Small items 11 A2, Q1), the same card the same way. /sign-up/new is
  // a `next.config.ts` redirect to /sign-up, with no page, so it is not listed.
  { path: "/sign-up", dynamic: false },
  // The in-app sign-in (Small items 11 A2) and its Google return draw the same newcomer's card, so they reach the schema
  // through the friend card's type import as /sign-up does. Listed as it is. /sign-in/new is a `next.config.ts` redirect to
  // /sign-in, with no page, so it is not listed.
  { path: "/sign-in", dynamic: false },
  { path: "/sso-callback", dynamic: false },
  // /friends (Social R1) reads profiles, friends and links, never the collection; the picker's deck read imports
  // the schema through `db`, so it is listed as the friend link is.
  { path: "/friends", dynamic: false },
  // Request history (#2984) reads spare requests, friends and cards, never the collection; listed for the same import as /friends.
  { path: "/friends/requests", dynamic: false },
  // A friend's page (Social R2 P2) reads the FRIEND's collection, to leave out a line it already reaches; this
  // reader's replace moves nothing there, and the page is dynamic. Listed for the import, as /about is.
  { path: "/friends/[publicId]", dynamic: true },
  // The friend page's other tabs (menu and Home PR 7) read the same friend's collection (their wishlist, their spares and the
  // status of their decks), never this reader's; listed as the page above is.
  { path: "/friends/[publicId]/wishlist", dynamic: true },
  { path: "/friends/[publicId]/spares", dynamic: true },
  // A friend's deck, read-only (friend decks G1), marks what THIS reader owns of it: a replace moves its dots and its
  // own band, so it is listed for the figure, not only for the import.
  { path: "/friends/[publicId]/decks/[deckId]", dynamic: true },
  // A Rule 0 table (plan PR 3) reads each seated deck's list and reading, never this reader's collection; its
  // loader imports the schema through `db`, so it is listed as /about is.
  { path: "/friends/table/[id]", dynamic: true },
  // Settings (menu and Home PR 3): Kept back draws the reader's own collection rows, counts included, so a replace
  // moves what it shows.
  { path: "/settings", dynamic: false },
  // The card-scan lab (staging only) never reads the collection: its "What card was it?" step searches
  // `cards` and labels a `scan_lab_results` row, through `db` and so the whole schema. Listed as /about is.
  { path: "/lab/scan", dynamic: false },
];

/**
 * Retires every cached reading of `userId`'s collection: the per-user list payloads and every
 * route above. One definition, because every collection write calls it after it commits — the
 * upload's confirm and each ledger action — and a copy per caller drifts a route at a time.
 *
 * The second argument is load-bearing for a `[param]` route: without it `revalidatePath`
 * silently does nothing, which is how a missing invalidation hides.
 */
export function invalidateCollectionReaders(userId: string): void {
  revalidateUserLists(userId);
  for (const route of COLLECTION_ROUTES) {
    if (route.dynamic) revalidatePath(route.path, "page");
    else revalidatePath(route.path);
  }
}
