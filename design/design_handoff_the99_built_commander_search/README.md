# Built commanders in search (approved R2, 2026-12-21)

Hugh's report (2026-12-21): searching *Asmoranomardicadaistinaculdacar* found nothing on Commanders › For you or Discover. He has a deck around it, so both lists leave it out (`notBuiltBy`). Discover's held state said *A filter is holding it back* and offered *Switch to your commanders*, which led to a list that doesn't show it either; For you said *it's on Discover instead*, which was false. `/commanders/[slug]` 404'd for any built commander. Hugh picked "Say why, open its page", gave R1 notes, and approved R2 on 2026-12-21 ("This LGTM").

- `R1.dc.html` (calls B1–B6) and `R2.dc.html` (calls C1–C4, which amend B3/B6) are the boards. Art is in `art/`: `b1-base-*` is main today, `b1-prop-*` R1, `b2-*` R2.
- Canvas: https://claude.ai/artifact/2384FbScrP5MbzyU2KXsCN
- Every frame is the real screen rendered from main `f840f2a` at 390 and 1300.
- `proposal.diff` is the render code against `f840f2a`, with tests. It is the build, less the review fixes.

## Calls (approved)

- **B1 Heading names the cause.** A built commander is in neither list (For you = owned and not yet built, Discover = unowned and not yet built). A search naming one says *{name} is here. You built a deck around it* (`planeCopy.search.heldBuiltHeading`), never *A filter is holding it back*: a deck isn't a filter.
- **B2 Body:** *It matches, but you have already built a deck around it, so it stays out of your lists.* (`heldBuilt`).
- **B3 The press opens its commander page:** *Open its page* (the hide's `hiddenCta`), to `/commanders/{slug}` with `avail=all`. *Switch to your commanders* is gone, with `heldScope`, `scope`, `scopeAlso` and `scopeCta`.
- **B4 The commander page opens for a built commander,** unranked (no rank line, like a hidden one), scored against everything owned. Slug resolution: stored scores, then built (`loadBuiltSlugRows` = `assignDiscoverySlugs` over the built set), then the owned ranking, then discovery. A built commander in `free` mode draws canonically.
- **B5 For you asks too** (`findOwnedExcludedMatches`, after the first run) for owned commanders built around, so it stops saying *it's on Discover instead* about them. An unowned built one stays Discover's to report.
- **B6 Several built matches count:** *N matches are here. You built decks around them* (`heldBuiltHeadingMany`); mixed causes use the existing `heldHeadingMany`. Above a live list it is the existing aside.

## R2 (Hugh's R1 notes: count under the press on desktop; several matches with one press is bad UX)

- **C1 The match count sits under the presses at every width.** `ZeroState` gains an optional `foot`, drawn under the presses row. Every held state uses it (colour, floor, hidden, built).
- **C2 Several built or hidden matches get one press each,** outline (`GhostButton`), stacked, *Open {name}*. A single match keeps the one solid *Open its page*. (`HeldPagePresses`, from `report.pages`.)
- **C3 At most 3 presses.** Past that the foot reads *N more matches. Keep typing to narrow them down.* (`pagesMore`, `heldFoot`) in place of the count.
- **C4 Same for hidden commanders,** and the aside above a live list names each page link (up to 3) instead of one.

## Surfaces

- `src/lib/commanders/built-matches.ts` (new): `loadBuiltNameMatches`, `loadBuiltSlugRows`, `loadBuiltSlugs`.
- `src/lib/discovery/resolve-slug.ts`, `src/app/commanders/[slug]/page.tsx`: B4.
- `src/app/commanders/actions.ts`: slugs for built matches; owned built matches for For you.
- `src/lib/commanders/excluded-report.ts`: built heading/body/CTA/slug, `pages`.
- `src/components/ui/zero-state.tsx`: `foot`.
- `src/components/commanders/excluded-match.tsx`: `HeldPagePresses`, `heldFoot`, aside links.
- `src/components/commanders/discovery-view.tsx`, `commanders-view.tsx`: wire the above.
- Copy: `src/lib/copy/commanders-plane.ts` (new keys above; `control.scope` kept for mixed causes).

Presses are all navigations (links to the commander page); no new press-registry class.
