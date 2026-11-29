# Walkthroughs: plan

Four page tours built on Home's shipped first-run tour, plus the three catch-up stops. Lane 02, orchestrator `the-99-orchestrator`. In the launch set Hugh locked on 2026-11-28.

Handoffs, all on main:
- `design/design_handoff_the99_collection/addendum-tour/` (the Collection tour)
- `design/design_handoff_the99_deck_details_refresh/addendum-tour/` (the deck tour)
- `design/design_handoff_the99_social_r3/addendum-tour/` (the Friends tour and a friend's page tour), with `CATCH-UP.md` (#3486)

Each addendum's `READINESS.md` carries Design's self-read and, below it, the engineering audit. The audits are Yellow for Collection and the deck, and Yellow for the social addendum once #3486 answered its one Orange question. Every Yellow item is decided below. There is no model call, no spend, no new route, no new strip tab, no feature switch and no About entry (About is image pages).

## What ships

- **Collection** (`/collection`): six stops (Cards, Sets, Proxies, History, Wishlist, Add cards), the first time the reader opens Collection with cards in.
- **A deck** (`/decks/[id]`, the reader's own deck only): six stops (next step, Recommended mix, Your deck, Analysis, Tuning, Games), the first time the reader opens any of their decks.
- **Friends** (`/friends`): five stops (the head, Add a friend, the requests box, the friends list, Pods), the first Friends visit, friends or not.
- **A friend's page** (`/friends/[publicId]` and its tabs): three stops on the strip (Decks, Wishlist, Spares), the first time any friend's page opens.
- **Catch-ups**: a stop whose section is not on the page when its tour runs is skipped, then plays once alone (the lone card) the first time its section appears. This covers Friends' Pods and a friend's Decks and Spares. Collection and the deck have none.
- **Taking a tour again**: each About area page gains a head press. About › Collection and About › Decks get `Take the tour →`. About › Friends gets `Take the tour →` and `Tour a friend's page →`. The account menu's `Take the tour` row stays Home's.

Every tour shows once per account, including accounts that already took Home's tour (Q1, Hugh 2026-11-28). It is spent on stop 1 however it ends, and it opens once the page settles (+600ms, no sheet open), as Home's does.

## Decisions this plan records

From the engineering audit of the three addenda (readiness for #3479) and of `CATCH-UP.md` (readiness for #3486). Where the two audits differ, the later one, or the orchestrator, decides, and the item says so.

| # | Item | Decision |
|---|---|---|
| 1 | Reuse of `FirstRunTour` | PR A extracts `TourCard` and a generic run that takes a tour definition (stops, copy, picture rule, claim). Home keeps its own definition with its Credits, Install and Note stops. Home's tests pass unchanged. |
| 2 | Stops never navigate | A stop lights a control on the page the tour opened on. The Collection tabs, the deck tabs and the friend strip are lit, never entered. |
| 3 | Stop list | Decided once, at run start, from the targets actually registered (as Home does for Credits and Install). A stop with no target is dropped, and the count follows. On Collection, Sets and History drop this way. On the deck, the next-step box (`TodoCard`, absent on a finished deck) and the mix box drop this way. |
| 4 | The counted foot | Stop 1's foot is counted and spelled out, `One` to `Six` stops. It is written as a full string per count, never an optional clause inside `${}` (the copy-sheet hole ratchet). The last-stop foot is unchanged. |
| 5 | Add cards, no scan | Withdrawn. The layout passes `scan` as always on, so there is one body (see Copy). |
| 6 | Deck Tuning stop | Lights the Tuning tab. No tab switch. |
| 7 | Press with nothing to tour | Absent, never greyed, as About does for a switched-off section. Collection's needs cards, About › Decks needs a deck, and `Tour a friend's page →` needs a friend. |
| 8 | The deck tour's retake label | `About › Decks` (the shipped area name, `ABOUT_AREA_IDS`), not `About › Your deck`. |
| 9 | The friend's name | A `ThirdPartyName`, drawn only by `PersonName` or `PersonText`. The card's title and the live-region announce are built as elements, never from a string. This is a change to the shared run, made in PR A so later PRs only pass elements. |
| 10 | First friend, for `Tour a friend's page →` | A new read in `src/lib/social/`, joined to the friendship on the viewer, returning `public_id` only. |
| 11 | Latest deck, for About › Decks | An own-deck read: id only. |
| 12 | Credits wording | The Tuning stop names no figure (see Copy), so no price can drift and it reads nothing from `creditsCopy`. |
| 13 | Phone strips | Each stop scrolls its target into view, including sideways inside a horizontally scrolling strip. |
| 14 | Stale cached page | Server claim plus the per-tab `sessionStorage` spent mark, as Home does. |
| 15 | The deck tour's scope | Only on the reader's own deck. Never on `/friends/[publicId]/decks/[deckId]` or anyone else's. It waits out the post-build welcome states through the existing `overPageCount` wait. |
| 16 | Where "seen" lives | One nullable timestamptz per tour and per catch-up on `user_prefs`, written once while null. All seven columns are in one migration, 0282 (orchestrator, 2026-11-29). This supersedes the audits' 0281 and 0282 split. |
| 17 | Owed | A catch-up is owed when its tour is spent and its stop's mark is null. Accounts that have not run the tour yet are owed nothing, because the tour itself carries the stop. |
| 18 | The claim | One server action per spend writes the tour's column and the mark of every catch-up-able stop it showed, each `setWhere isNull`. A retake that plays the stop stamps it too. A failed call opens anyway (Home's rule). |
| 19 | When a catch-up stop is skipped | Pods: `PodsPane` draws nothing (no friends and no pods). A friend's Decks: the strip's Decks figure is 0. A friend's Spares: its Spares figure is 0 (none, shared but empty, or not shared with the reader, #3475). The strip draws both tabs at 0, so the skip is decided by the figure, not by a missing target. |
| 20 | A friend's Wishlist | The Wishlist tab always draws: `loadFriendWishlist` returns an array, so the strip gets a figure (0 when empty). The stop is never absent, and it is not a catch-up. This corrects the #3486 audit's items 4 and 9, which assumed it could be missing. |
| 21 | Zero-stop friend page | Unreachable today, because Wishlist always draws (decision 20). The run still guards it: a tour with no stops neither opens nor is spent. |
| 22 | A lone stop inside a tour | The friend shares only a wishlist: the tour is one stop. It draws as the lone card (K3): kicker `Wishlist` with no `New`, ✕ labelled `Close`, Finish alone, the last-stop foot. |
| 23 | Lone mode | A mode of the one `TourCard`, chosen when the run has one stop or is a catch-up: a kicker with no count, ✕ labelled `Close`, the diamond row hidden (it keeps its `Step 1 of 1` label for screen readers), Finish alone. Never a second component. |
| 24 | Two catch-ups due | One per page open, strip order, so Decks first. Spares waits for the next friend's-page open that has spares (Q1, approved). |
| 25 | Pictures | A lit section that is empty carries a picture of it filled, as Home's do. Friends draws the requests box and the friends list empty, and Pods plays empty when it catches up, so G1 is three pictures. A friend's Wishlist can draw empty (decision 20), so G2 is one picture. Decks and Spares never play empty, so their pictures are never built. Every picture is a capture per theme through `scripts/capture-about.mjs`, of a fixture friend, never a real name. Nothing in `design/` ships. |
| 26 | Stale board | `Main.dc.html` still draws Q1 as open. `CATCH-UP.md` is the truth. |
| 27 | Spares stop and #3475 | The stop's body stays true for a friend who shares with the reader alone, so copy review passed it. It is re-read in PR F against the shipped share box. |
| 28 | No switch | None. The handoffs ask for none, and a new switch needs Hugh first. Exposure is controlled by PR order: A and B ship nothing visible. |

## Storage (PR B, migration `0282_user_prefs_walkthroughs.sql`)

The journal on main ends at `0281_spare_share_asks`. 0282 is reserved for this lane.

```sql
ALTER TABLE "user_prefs" ADD COLUMN "collection_tour_seen_at" timestamp with time zone;
ALTER TABLE "user_prefs" ADD COLUMN "deck_tour_seen_at" timestamp with time zone;
ALTER TABLE "user_prefs" ADD COLUMN "friends_tour_seen_at" timestamp with time zone;
ALTER TABLE "user_prefs" ADD COLUMN "friend_page_tour_seen_at" timestamp with time zone;
ALTER TABLE "user_prefs" ADD COLUMN "pods_stop_seen_at" timestamp with time zone;
ALTER TABLE "user_prefs" ADD COLUMN "friend_decks_stop_seen_at" timestamp with time zone;
ALTER TABLE "user_prefs" ADD COLUMN "friend_spares_stop_seen_at" timestamp with time zone;
```

- Nullable, no default: no table rewrite and no back-fill. They follow the `tour_seen_at` (0145), `choose_intro_seen_at` (0271) and `tuning_intro_seen_at` (0279) precedent, one column per mark, so each keeps its own first date and a read is a plain column.
- Write-once while null (`onConflictDoUpdate ... setWhere isNull`), because `user_prefs` carries the `user_data_touch` stamp trigger (0123), and any UPDATE would retire the cached Home and `/decks`.
- **Purge.** `user_prefs` is already in `purgeAccount`'s table list (`src/lib/account/purge.ts`) and is keyed on `user_id`, which `ACCOUNT_COLUMNS` in `purge.test.ts` already names. The seven columns are on a row the purge already deletes, and none is an account id, so neither list changes. PR B's body says so, and its review checks it.
- Read: `src/lib/discovery/page-tours.ts` reads all seven in one select. Each surface makes that read beside its existing early reads (the deck page's `early()` pattern), so it adds no waterfall. Write: `src/app/page-tour-actions.ts`, `spendPageTourAction(tour, stopsShown)` returning `{claimed}`.
- `drizzle/meta/0282_snapshot.json` is generated (about 10k lines). It is excluded from the line count, and the body says so.
- Production applies it in the Vercel build (`MIGRATE_DATABASE_URL`). The scratch branch for the PR's checks is made from local-dev at 0.25 CU, listed in the body, and deleted after.

## Copy

The handoff strings were run through `/copy-review` (propose mode) before this plan. Every claim was checked against the shipped code. The changes below land with the PR that builds each tour, verbatim. A string not listed here ships as the handoff has it.

Voice and vocabulary come from `.claude/fwd/copy-review.md`. Every claim was checked against the code on main at 66acec14d. All the tour strings are Teaching class, captions are Chrome, and the presses are Chrome.

| Tour, stop | Handoff string | Verdict | Ships as | Why |
|---|---|---|---|---|
| Collection, Cards (body) | …The Quick row finds the ones in no deck, two-card combos and game changers. | RENAME | …The Quick filters find the ones in no deck, two-card combos and game changers. | The strip is labeled `Quick:` and is a row of filters (`quick-filters.ts`). There is no "Quick row". |
| Collection, Wishlist (body) | Cards you want that no deck is asking for. Friends see it, their spares list it first, and you hear when one gets cheaper. | STALE | Friends see it, their spares list its cards first, and you can hear when one gets cheaper. | "No deck is asking for" is false: the Shopping sync can add cards a deck needs. Price alerts are opt-in, so "can hear". The title already says what the list is. |
| Collection, Add cards (body) | Search any card by name, or scan it with your camera… | KEEP | unchanged | The layout passes `scan` as always on, so the no-scan body the audit asked for has no reader. Decision 5 is withdrawn (below). |
| Deck, Recommended mix (body) | …Press consider under a short one to find cards for it. | STALE | Ramp, draw, removal, wipes and land against a common starting point, with cards to fill a short one. | The press reads `consider →` only when owned cards fill the gap, and `suggest swaps →` otherwise. The new wording is true for both. |
| Deck, Analysis (body) | Counts the game changers… and shows the bracket that puts the deck in. Describe the deck here too: Suggested changes reads it. | TIGHTEN | Counts the game changers, mass land denial, extra turns, two-card combos and tutors, each opening to its cards, and the bracket they put the deck in. | 40 words, over the two-sentence teaching cap in effect. The description field is on this tab only before the first analysis, and after that it is on the header's pencil, so the second sentence is false half the time. |
| Deck, Tuning (body) | Consider and Mana Balance are free. Suggested changes and Proposed cuts cost 1–2 credits. The tab takes you through it step by step. | STALE | Consider and Mana Balance are free, and Suggested changes costs credits. The tab takes you through each one. | Proposed cuts counts for free and costs 1 credit only to name cards, and it is offered only past 100 cards. "1–2" is Suggested changes' price alone. With no figure in the string, nothing drifts when a price changes, so decision 12 needs no `creditsCopy` read. |
| Deck, Games (body) | …Matchups and Suggested changes read them. | STALE | Log a game in seconds: who sat down, who won, what worked. Suggested changes reads them. | Matchups sits behind `SOCIAL_GAMES_ENABLED`. A per-reader clause would need a second key for one word, and Suggested changes alone carries the reason to log. |
| Friends, pods (body) | …Tick one to share your spares with it… | RENAME | …Select one to share your spares with it… | `select` replaced `tick` app-wide in #3467. |
| Friend's page, spares (body) | …Ask for one, or trade for it from both sides… | TIGHTEN | Cards none of Colin's decks need. Ask for one, or offer a trade for it. Cards on your wishlist come first. | "From both sides" does not say anything a reader can act on. The tab's own line is "ask for it or trade for it". |
| Friends, requests (body) | …it lands here with its next step… | KEEP, re-check | unchanged | Each row's action is re-read in PR E. If a row has no press, the clause becomes "it lands here". |
| Every stop-1 foot | `Six stops · …` and siblings | SUPERSEDED | `Close to skip` on stop 1 only, no count | Hugh's walkthrough feedback, 2026-11-29 (tour copy batch). |
| Captions, lone keys, presses | as the handoff has them | KEEP | unchanged | No em dash, US spelling, inside the caps. |

Two small mechanical rules apply to all of them. Apostrophes follow the receiving copy file's convention, and the handoff's curly quotes are not copied blindly. Captions for pictures that are never built (a friend's Decks and Spares) are not added.

Decisions 5 and 12 change with this review. 5: one Add cards body, since every reader has scan. 12: the Tuning stop names no figure, so it reads no `creditsCopy`.

## PR split

One open PR at a time, each cut from fresh main after the last merges. No stacking. Every PR stays under about 20 files, except the picture PRs, whose files are binary captures.

| PR | What | Files (about) | Review |
|---|---|---|---|
| 0 | This plan and the three READINESS appends. Docs only, so Vercel skips it. | 4 | none (doc) |
| A | Extract `TourCard` and a generic run from `first-run-tour.tsx` (`tour-steps.ts`, `targets.ts`, `home-tour.tsx`). Home becomes one definition. Lone mode. Element-built title and announce (decision 9). The counted-foot and lone copy keys in a new `src/lib/copy/tours.ts`. No behavior change on Home: `first-run-tour.test.tsx`, `home-tour.test.tsx` and `tour-steps.test.ts` pass unchanged. `pnpm probe:tour` reruns at 390 and 1300. | 8 to 10 | Claude review, plus design-review for lone mode against K1 to K6 |
| B | Migration 0282 (all seven columns), `schema.ts`, `page-tours.ts`, `page-tour-actions.ts`, tests including a `.toSQL()` pin of the write-once `setWhere`. No UI. | 7 | risky: `/code-review medium` plus the checklist pass, `## Copilot off` |
| G1 | Friends pictures: requests, friends, pods, in all six themes (18 captures), the `Picture` union and `PICTURE_FOCUS` widened, the coverage test scoped to registered pictures. | 21 (18 binary) | Claude review |
| G2 | A friend's Wishlist picture in all six themes (6 captures). | 8 (6 binary) | Claude review |
| C | Collection tour: `collection-tour.ts` copy, six targets (`PlaceStrip` registration, so the friend strip gets it too, and the Add button), the layout mount and its read, `?tour=1`, and the shared About head press in `area-page.tsx` with its snapshot. | 12 | Claude review, design-review, contact sheet, probe |
| D | Deck tour: `deck-tour.ts`, targets on `TodoCard`, the mix box and the deck tabs, the deck page mount and read, the About › Decks press with the latest-deck read. | 12 | Claude review, design-review, contact sheet, probe |
| E | Friends tour and the Pods catch-up: `friends-tour.ts`, targets on the head, Add a friend, the requests box, the list and Pods, the `/friends` mount and read, the About › Friends `Take the tour →` press. Uses G1. | 12 | Claude review, design-review, contact sheet, probe |
| F | A friend's page tour and the Decks and Spares catch-ups: `friend-page-tour.ts`, strip targets, the name-safe title, the first-friend read in `src/lib/social/`, the second About › Friends press. Uses G2. Zero-stop guard. | 12 | Claude review, design-review, contact sheet, probe, `check:social-reads`, `check:third-party-names` |

Order: 0, A, B, G1, G2, C, D, E, F. A and B touch different files, but they still go one at a time.

Every UI PR (A, C to F) carries a `## Design review` table, a contact sheet at 390 and 1300 on every route it touches, `pnpm check:tokens`, and a ui-probe proven to fail with the fix reverted. Each tour's probe proves:
- every stop's cutout sits on its real control (within 2px of the control's box plus its room);
- the page is inert under the scrim;
- the tour is spent once as stop 1 appears (its column is written, and a reload shows nothing);
- a dropped stop changes the count;
- a catch-up plays alone once and stamps its mark.

Probes that write marks run on a scratch branch made from local-dev, never on local-dev itself or staging.

## Routes and viewports

Phone 390, desktop 1300. Friends also checks the 1180 break, where Pods moves to the right column.

| Surface | Route | 390 | 1300 | Shares with |
|---|---|---|---|---|
| Home tour, after A | `/` | ☐ | ☐ | origin of `TourCard` |
| Lone card, after A | probe fixture on `/friends` | ☐ | ☐ | `TourCard` |
| Collection tour | `/collection` (the layout mount covers its tabs) | ☐ | ☐ | `TourCard` |
| Collection retake | `/about/collection`, then `/collection?tour=1` | ☐ | ☐ | the About head press |
| Deck tour, draft deck | `/decks/[id]` | ☐ | ☐ | `TourCard` |
| Deck tour, finished deck | `/decks/[id]` (next step dropped) | ☐ | ☐ | `TourCard` |
| Deck retake | `/about/decks`, then `/decks/<latest>?tour=1` | ☐ | ☐ | the About head press |
| Friends tour, new account | `/friends` (Pods skipped, four stops) | ☐ | ☐ | `TourCard` |
| Friends tour, filled | `/friends`, plus 1180 | ☐ | ☐ | `TourCard` |
| Pods catch-up | `/friends`, after a first friend | ☐ | ☐ | lone `TourCard` |
| Friend's page tour | `/friends/[publicId]` | ☐ | ☐ | `TourCard` |
| Friend's page, wishlist only | `/friends/[publicId]` (one stop, K3) | ☐ | ☐ | lone `TourCard` |
| Decks and Spares catch-ups | `/friends/[publicId]`, `/friends/[publicId]/spares` | ☐ | ☐ | lone `TourCard` |
| Friends retakes | `/about/friends` (two presses) | ☐ | ☐ | the About head press |

The shared component is `TourCard`. An import-equality check (`check:shared`, its inventory at `docs/superpowers/inventories/walkthroughs.json`) requires every tour mount to import it, so no second card exists. The close-out walk at the end of F loads every row against the briefs.

## Inherited

- Every account sees each tour once. Take the tour stays Home's, and page tours are retaken from About. There is no trade-sheet tour. One string set serves empty and filled sections (Hugh, 2026-11-28).
- Skip, then catch up. Each stop is marked seen separately. One catch-up per open, in strip order, always the lone card (Hugh's ruling and Q1, `CATCH-UP.md`).
- No new feature switch without Hugh.
