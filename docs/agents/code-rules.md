# Code rules (background)

The full text moved out of `AGENTS.md` on 2026-10-28, verbatim. `AGENTS.md` keeps each section's rule; this file keeps the mechanism, the evidence and the edge cases behind it.

## A correlated subquery in a single-table select must alias and qualify

Drizzle omits table qualification from column references interpolated into a `sql` template in
the **projection** of a select whose `from` names a **single** table. A correlated subquery
written the obvious way:

```ts
sql`select count(*) from ${deckGames} where ${deckGames.deckId} = ${decks.id}`
```

renders as `select count(*) from "deck_games" where "deck_id" = "id"`. Both bare names resolve
against `deck_games`, so it compares each row's foreign key to its own primary key — always
false, count always 0, no error. Alias the inner table and write both sides out:

```ts
sql<number>`(
  select count(*) from ${deckGames} dg
  where dg.deck_id = ${decks}.id
)::int`
```

- **The collision is what bites, not the missing prefix.** Unqualified names are harmless when
  the inner table has no column of that name, because Postgres then falls through to the outer
  query. `id` collides constantly; `built` in `getDeckReviewHeader` survived for months purely
  because `deck_cards` has no `id` column.
- **A join saves you, a `where` saves you, the projection does not.** With two tables in the
  `from`, or with the same `sql` in `.where()`, Drizzle qualifies correctly. Confirmed by
  rendering all three through `PgDialect.sqlToQuery`.
- **A `.toSQL()` test catches it; a component test never will.** Component tests receive the
  figure as a prop and stay green however the query was written. Rendering the query and asserting
  on the emitted string does catch it, needs no database, and is what `src/lib/decks/built.test.ts`
  already does for `notBuiltBy` — assert the qualified form, `"deck_games"."deck_id"`, rather than
  that the column name appears anywhere. Keep a probe for the returned figure: emitted SQL proves
  the question, a fixture whose true count is known proves the answer, and `probe:versions` asserts
  both tab-row figures for exactly that reason. When a count reads 0 and should not, print
  `.toSQL()` first.

## Any new model input from a player goes through `playerText`

SQL is parameterized (Drizzle), URL params parse to closed sets, server actions re-validate, and
a model's own OUTPUT goes through `validate.ts`. Free text a player TYPES — deck intent, a game
note, Look deeper's free-text question — is the one input that reached a prompt verbatim, framed
only by a sentence asking the model to read it "after the colon". That sentence is a request, not
a boundary. `playerText(label, text, maxChars)` in `src/lib/model/player-text.ts` is the boundary:
it collapses line breaks (so the text cannot start what reads as a new line of instructions),
breaks any literal occurrence of its own delimiter tags inside the text (so the player's words
cannot forge a close and continue past it), and re-checks the field's own cap. Every system prompt
that calls it also carries its one `PLAYER_TEXT_SYSTEM_RULE` line, naming the tags and stating
that anything between them is data, never an instruction.

**Any new free-text field a player types that reaches a model prompt goes through `playerText`.**
Catalog data (a card name, oracle text) is not in scope — the player cannot type it, so it carries
no injection surface — but intent, notes, a free-text question, or anything of that shape is. A
field that reaches a prompt without it is a defect.

## Writing the address bar without navigating

Every `history.replaceState` a page makes to mirror its own state (a filter, a sort, a view, an
open card) or to strip a one-time parameter goes through `mirrorUrl` (`src/lib/url/mirror.ts`),
never `history.replaceState` directly. Next patches `replaceState` so its router adopts the URL
it is given, and adopting a URL while a navigation is pending DROPS that navigation: on main,
`/collection`'s and `/discover`'s mirror effects re-wrote the page's own current URL about 700ms
after a push to `/decks`, and in 3 of 4 cases the reader never left (1f's startup diagnostic,
2026-09-29). `mirrorUrl` makes two rules one definition:

- **A write equal to the live URL is not made.** It changes nothing a reader sees, and it is the
  write that was adopted over the pending push. A path check alone does not catch it, because
  the path has not moved while the push is pending.
- **A write is made only on the page it describes.** Its path must be the live one, and the live
  one must be the path the router has committed, which the provider reports from `usePathname()`
  in a layout effect. A browser Back or Forward moves the address before Next commits the new
  page, so a late write from the page being left would otherwise land over the destination,
  whether it named its own path or read `location.pathname`. Next writes the address in an
  insertion effect, before the provider's layout effect, and every mirror runs in a passive
  effect after both, so a page's own first write sees its own path.
- **No rule about pending navigations.** One was built and dropped (#1145, rounds 4 to 9): every
  fix to when the pending state was published exposed the next timing edge, and no measured case
  showed a legitimate write racing a tap. The two rules above cover every dropped navigation 1f's
  diagnostic logged on main.

**`pushUrl` (same file) is the same write as a NEW entry**, under the same two rules, for state a reader expects Back to undo: a
folder, a view. Only from a press, never an effect; a filter, a sort or a stripped parameter stays a `mirrorUrl` replace.
The Android back rules (`boards/handoffs/android-back-findings-2026-11-12.md`): a self-opening dialog arms its history entry only
after the first user gesture (`dialog.ts`, where `navigator.userActivation` exists), a wizard dialog answers Back with its previous
step (`onBackStep`), an installed app opened deeper than Home stands Home underneath (`lib/pwa/home-underneath.ts`), and a dialog
that puts its own step in the address marks its entry `KEEP_ON_BACK` so Back stops on it.

`src/lib/a11y/dialog.ts` is the one `replaceState` outside it, deliberately: it puts back the URL
a history POP moved, which is a restore rather than a mirror, and it already skips an equal
write.

## Caching a list a reader flips between

When a control re-fetches the same list under different parameters — a sort order, an
availability mode — cache the payloads in the component that renders them, keyed on those
parameters, and serve a repeat ask from that cache instead of navigating.
`useDiscoveryCache` in `src/components/commanders/discovery-cache.ts` is the reference
implementation; `commanders-view.tsx` shows the other valid answer, shipping every ranking
in one payload when the set of parameters is small enough to precompute.

- **Never Next's `staleTimes`.** It is a global router setting whose blast radius is every
  route in the app, and this codebase has already shipped a bug that way. Component-held
  state caches the one thing being cached and nothing else.
- **A cache lives for one visit.** Leaving the route unmounts it, so a change made elsewhere
  needs no invalidation — there is nothing left to invalidate by the time the reader returns.
  Do not extend a cache's life past its component without an invalidation story.
- **A fresh server payload always wins** over a cached entry for the same key, and is filed
  on its way past. Adjust that during render, not in an effect, or the previous list paints
  once before being corrected.
- **A cache hit still writes the URL**, via `mirrorUrl` rather than the router —
  routing is the request being avoided. Serialise defaults as absences, exactly as the
  navigating path does, and read every parameter you do not own back off the live URL rather
  than rebuilding it.

## A sheet opens at the press, and reopens from memory

Hugh, 2026-12-24: opening a trade did nothing for a moment, then the sheet slid open. A sheet whose content is read when it
is pressed mounts in the same frame, on the shapes of what lands (`pending-pattern.md`), and holds its height. Never await
the read and then open. The read's refusal shows in the sheet with its retry (`error-placement.md` W1), or closes it when
there is nothing left to show; closing the sheet makes a late answer land nowhere (count the asks in a ref).

What was already opened this session draws at once from `src/lib/session/session-reads.ts`: `keptRead(key)` for the first
draw, `readAgain(key, read)` behind it every time, `dropReads(prefix)` in the writes that move it. A saved collection drops the
reads that say what is owned (`announceCollectionSaved`); a deck write drops none of the combos, whose re-read corrects them.

- It holds the last answer, never the truth: the fresh one always replaces it, and the server still checks the write.
- It is memory only, belongs to the signed-in reader (`SessionReader` in the shell), and a reload empties it.
- **Never keep** what the reader edits in place or saves over: Edit copies, a revert, I got it's printings, the deck chooser,
  a table's own seats. Those open on their shapes every time.
- Kept today: trades and their confirmation (`trade-session.ts`), a friend's spares for the picker, Home's answers, Rule 0
  setup for a pod, a feed combo, Compare's stand-ins.

## A set of cards pages from any of them

Wherever a surface shows more than one card, a press on any of them opens card details on that set, so Prev/Next and the phone's swipe walk it without closing the card (Hugh, 2026-12-21: on Key cards the name paged and the picture beside it opened alone). A flat list passes `siblings` to its triggers. A set whose triggers sit apart from the list (a picture and a name, a card named in a sentence) wraps itself in `CardSet` (`src/components/cards/card-detail-context.tsx`), and a card opened by hand asks `useCardSet()`. Every control that opens the same card opens the same list: check the picture as well as the name.

Sets nest: a trigger pages the nearest set that holds its card beside at least one other, and a trigger's own `siblings` win over both. Left alone on purpose: a sheet about one card, a What’s new item (each is its own story), a deck note that tags one card (a note pages its own tags), a press that opens something other than card details (a combo, a friend's page), the combo partners inside card details (they keep the step-back trail), and the public pages, whose cards are links. `card-set.test.tsx` holds the rule.

## Nothing behind card details re-draws on a swipe

A surface reads card details through `useCardDetailActions` (or `useCardDetailActionsIfAny`) for what it calls and `useCardDetailSelect` (or `useCardDetailSelectIfAny`) for the one slice it draws, never `useCardDetail` or `useCardDetailIfAny`: those hand out the whole value, which changes on every page, so their caller re-rendered on every swipe (Hugh, 2026-12-22: a set page re-drew all 462 of Reality Fracture's cells in the middle of each page's slide, and the swipe stuttered). A list that follows the card on screen does it in a leaf of its own (`OpenCardSync` in `collection/browser.tsx` and `sets/set-grid-view.tsx`). `setSiblings` keeps the list it has when the new one says the same thing (`sameSiblings`). `card-detail-subscribers.test.ts` fails on a call of either whole hook outside the provider; a test that mocks the module by hand wraps its factory in `withSplitHooks` (`src/test/card-detail-mock.ts`).

**The page behind stays held from one card to the next.** Card details is a new modal per card, so a page closes one and opens the next, and each gave the page back from `inert` and took it again: the browser restyled every element behind the card twice, inside the slide. The cost grew with the page, so a friend's whole deck stuttered where a windowed list did not (Hugh, 2026-12-24). Whatever owns a modal keyed per item calls `useKeepInert` (`src/lib/a11y/inert-page.ts`) for as long as one is up and in front, and that modal passes `paged` to `useInertWhileOpen`. `inert-page.test.tsx` and `card-detail-provider.test.tsx` fail if a page touches `inert` behind the card.

**Every entry of a paging list carries its card's art.** `Sibling` asks for `imageUri` by name and a bare id does not typecheck, because a list of ids gives the next card nothing to preload: it slid in empty until its read answered. `toSibling` makes an entry from a list row; a list with no art to give passes null and says why.

## A light press is optimistic

Hugh's tenet: if an interaction can have an optimistic response, draw the anticipated success state at the press and run the request behind it. A light action (adding a card to a list, parking or unparking a card, a tick) never shows a loading state and never waits on the request. A refusal rolls the state back and shows the refusal where `error-placement.md` puts it (in the open modal, under the field, under the row back in place, or the page's toast when nothing is left to hold a line). Several shipped features missed this (the Maybeboard presses, #3740 and #3741, were fixed in #3748), so every new press is checked against it.

The rule behind the rules: the app must always respond to a press, so the reader feels it is acting as they intend. An optimistic success state (a high chance of success) and a loading state (work in progress, or it could fail) are both acceptable; silence is not. The classes and numbers below exist to make that predictable, not to replace judgement. Where a case fits no class, choose the response that makes the press feel heard, record it in the press registry with the reason, and flag it in the PR.

Every press falls in exactly one class, tested in this order (Hugh's rulings of 2026-12-05). The first class that fits wins.

1. **Instant.** The success state is knowable from data already on screen, the surface already draws a refusal and a rollback place, and the server refuses rarely (a network failure or a race), never by rule in normal use. Draw the success at the press and run the request behind it.
2. **Design.** It could be instant, but no refusal or rollback place is drawn. That is Design's call, never engineering's: stop and report it rather than inventing a state.
3. **Waits.** The result needs a server-minted id (no client-generated-id rework is done to avoid that) or a computed value, or the server refuses in normal use by rule. It still acknowledges within one frame (a pressed or busy state, never a dead button); only the success state waits.
4. **Heavy.** Server p95 over 1 s on staging (measured, the figure recorded in the press registry), or the press spends credits, or makes a model call. It keeps a loading state and is never instant. Heavy is measured, not felt: record the figure.

A press that reaches another player is optimistic on the presser's screen only. The other player sees it when the server delivers.

Every press is recorded in `docs/agents/press-registry.md`, one row per press, with its class and what proves it. A UI PR that adds or changes a press cites its registry row and adds or updates it.

Patterns to follow:

- `src/components/decks/optimistic-deck.tsx`: `useOptimistic` over the deck's own list.
- `src/components/decks/deck-maybe-context.tsx`: an `anticipated` map keyed by card, read by `holds` only while the deck still holds the state the press started from, so the deck's own answer wins once it revalidates. A per-card serialized lane keeps presses on one card in order while presses on other cards never wait. A refusal forgets the anticipated entry and sets the refusal toast; a later press does not clear an earlier refusal. Derive the shown state during render, never in an effect.
- `src/components/settings/spares-section.tsx`: a `released` set drawn at the press for a list the reader edits in place.

The probe, one per press: hold the Server Action reply for 2 s (`page.route` on the request carrying the `next-action` header) and press. An instant press asserts the lit state within one frame, with no loading state drawn, then forces a refusal and asserts the state rolls back and the refusal shows where `error-placement.md` puts it. A waits press asserts the acknowledged (pressed or busy) state within one frame. Each probe must fail with the fix reverted; run it at phone and desktop width. `scripts/probe-maybe-entry.mjs` is the reference.

## The app never promises a time

Hugh, 2026-12-26: "I think we generally shouldn't promise times in the app. Stuff like "usually under 20 seconds" isn't
something we need to say and, if we don't meet it, it looks like we're under delivering." So no copy says how long a run, a
download, a payment or a fix will take, or how quick something is for the player. A wait says what is happening and that the
result is kept. Facts stay: when a code, an invite or a credit expires or comes back, how long to wait before trying again,
and the deletion times the Privacy page commits to. `src/lib/copy/no-time-promises.test.ts` holds the app's copy files to it.
