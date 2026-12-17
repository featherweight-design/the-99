# Readiness Review — Public deck link

**Verdict:** 🟡 Yellow
**Audited:** 2026-12-17
**Related ticket(s):** #3909 (R2 handoff, including the L12 link mark)
**Plan PR target:** TBD

## Summary

The handoff is complete from Design's side. Every call (L1–L12) is locked, Hugh answered all four questions on
2026-12-17, and every surface is drawn at phone 390 and desktop 1300: the ⋯ menu row (off and on), the step (off,
selected, copied, share sheet), both refusals, the public page in List and Cards view, the not-found after a link is
turned off, the OG image and its unfurl, and the link mark on the Decks tile, in the deck header and in the /decks key.
`proposal.diff` applies cleanly to current main (base 92558d45 is an ancestor, and the 5 commits since then touch none
of its files). The theme has every token the diff uses.

The open work is on the engineering side, and two items in it are large. First, the public read: README L11 puts the
loader "with the other public loaders", but `check:public-reads` holds `src/lib/public/**` to catalog tables. That
contradicts L11, so the guard has to be extended on purpose, with the decision recorded. Second, the drawn public page
cannot ship as written. With `proposal.diff` applied, `check:public-reads` goes from 0 findings to 595, because the page
reaches server actions through `CardDetailProvider`, `ReadOnlyCardTile` → `card-detail-provider` and
`DecklistGroup` → `DeckCardTile`. The plan has to split pure drawing halves out of those components, as the landing
demo did, and give rows a link-press mode for L8. Neither item needs Design. Next step: a plan PR that records each
clarification below as a decision.

## Per-dimension findings

### 🗺️ Scope clarity

- [✅] The boundary is clear: one menu row and its step, one public route `/d/[token]`, one OG image, one mark. L7
  lists every non-goal (no prices, buy tags, status, notes, lock, proxy or auto tags, Maybeboard, tokens, owner name).
  L5 rules out a separate Reset.
- [✅] Q1–Q4 are logged and answered (Hugh 2026-12-17). The README's "Not drawn and still to build" list names the
  backend scope: migration, reads, loader, action, route, OG route, not-found, registry rows.
- [🟡] There is no feature switch. The handoff does not say whether the menu row and `/d/*` ship behind
  `PUBLIC_PAGES_ENABLED` (plumbing, app-wide, `src/lib/flags/registry.ts:50`) or behind a new switch. See clarification 3.

### 🎭 State coverage

- [✅] Owner side, phone and desktop: menu off and on, step off, selected, copied, share-sheet variant, refused on,
  refused off (`Main.dc.html`, `Owner.dc.html`, `art/p1-*-close.webp`, `p1-*-390.webp`, `p1-on-1300.webp`).
- [✅] Public page, phone and desktop: list, cards, foot with basics line and signed-out block, link turned off, which
  is the existing public 404 (`Page.dc.html`, `p1-page-*`, `p1-cards-*`, `p1-gone-*`, `p1-foot-390`, `p1-full-1300`).
  The page is server-rendered and draws no loading state, which matches the card and commander pages.
- [✅] Mark: Decks tile at phone and desktop, the key, deck header at phone and desktop (`Mark.dc.html`, `p2-*`).
- [🟡] Some edges are not drawn, and the drawn patterns settle each one. A partner pair: the heading joins names with
  " + " in `deck-page.tsx`, the wash uses the first commander, and the commander-page link names the first. A draft
  with few or no cards beyond the commander (Q3 allows any deck). A double-faced commander. A clipboard refusal. See
  clarifications 6 and 7.
- [🟡] A signed-in reader gets the same page, signed-out block included (L9, "same page for everyone"). That is
  intended, but the plan should say so explicitly, because the block offers Sign in to someone already signed in. The
  card and commander pages do the same today.

### 🔌 Data contract

- [🟠→🟡] **The public read contradicts `check:public-reads`.** The guard (`docs/agents/guards.md` §public reads,
  `scripts/lib/public-reads.mjs` `ALLOWED_TABLES` / `FORBIDDEN_DIRS`) limits `src/lib/public/**` to catalog tables and
  forbids `src/lib/decks/` and `src/lib/social/`. A token read of `decks` and `deck_cards` is also a cross-user read,
  which AGENTS.md puts in `src/lib/social/` (`check:social-reads`). L11 places the loader "with the other public
  loaders", which the guard rules out as it stands. The backend can still meet the contract, so this is not a Design
  gap, but it needs a recorded ruling. See clarification 1.
- [🟡] **The drawn page fails the public-surface walk.** Measured: `node scripts/check-public-reads.mjs` on current main
  reports 0 findings over 525 files. On a scratch copy with `proposal.diff` applied it reports 595 findings. The causes:
  `src/components/public/deck-page.tsx` imports `CardDetailProvider`, which imports `src/app/card-detail-action.ts`,
  `printing-actions` and `token-actions` and makes a dynamic import. `read-only-card-tile.tsx:19` imports from
  `card-detail-provider`. `decklist-group.tsx` statically imports `DeckCardTile`, which imports `removeCardFromDeck`
  and `setBasicQuantity` from `src/app/decks/actions`. `decklist-row.tsx` is already on `PUBLIC_SURFACE_COMPONENTS`.
  See clarification 2.
- [🟡] **L8 is not implemented in the mock.** L8 says a card press opens `/card/<slug>`. In `proposal.diff`, rows and
  tiles still press through `CardDetailTrigger` / `useCardDetailActions().open`. `PublicDeckCard` carries `slug`, but
  nothing uses it. See clarification 2.
- [✅] The schema gap is named and small. `decks` (`src/db/schema.ts:770`, not `src/lib/db/schema*`) has no
  `public_token`. One migration adds `public_token text null unique`; the next number after
  `drizzle/0300_collection_value_days.sql` is 0301. Every drawn state maps to that one column: null means off,
  non-null means on, and the mark shows when it is non-null.
- [🟡] The token is minted on the client (`mintToken` in `deck-share-mode.tsx`). The server action has to check that
  the caller owns the deck, check the token's shape (12 characters from the 56-character alphabet), and turn a unique
  collision into the L3 refusal. The comment says "71 bits", but 56¹² is about 69.7 bits, and `b % 56` on a byte is
  biased. Use rejection sampling. See clarification 4.
- [🟡] L9 says the page "caches per deck", L3 makes the list live, and L5 requires immediate death. The cache key has
  to include the token, or deselecting must invalidate the cache, so a revoked link 404s at once. Edits to the deck
  must also show on the page. The OG image is cached too (`src/lib/og/serve.ts`, keyed today on catalog generation and
  id). See clarification 5.
- [✅] Deletion ends the link. Deleting the deck removes its row, and `purgeAccount` deletes `decks`
  (`src/lib/account/purge.ts:55`).
- [🟡] `/d/(.*)` must be added to `isPublic` and the matcher in `src/proxy.ts` (lines 59 and 119), or a stranger is sent
  to sign-in. The card and commander routes model this.

### 🧱 Codebase fit

- [✅] Every token the diff uses exists in `src/app/globals.css` (`--surface-sunken`, `--border-dashed`,
  `--accent-text`, `--success`, `--fg-body`, `--border-strong`, `--elevated`, the five colour tokens). The OG image
  reuses `INK`, `OG_SIZE` and `Lockup` from `og-card-image.tsx`.
- [✅] Components are reused: `DeckCardOverflow`'s step pattern (as Move to), the friend link sheet's field, Copy and
  Share (`friend-link-sheet.tsx` `OwnLink`), `MutationError`, `PublicTopBar`, `SignedOutBlock`, `PublicCardArt`, the
  public `not-found`, `read-only-list.tsx` `BasicsLine`, and `HiddenFromFriendsGlyph`'s drawing grammar for the mark.
  Copy lives in `src/lib/copy/public-deck.ts`, marked DRAFT for copy-review. Wording goes to copy-review, not Design.
- [🟡] Copy handling differs from `OwnLink`. `ShareMode.copy()` sets ✓ Copied even when the clipboard refuses, and in
  the share-sheet layout the field is `hidden`, so a refusal leaves nothing to long-press. `OwnLink`
  (`friend-link-sheet.tsx` ~196) sets Copied only on success and unhides the field (`manual`). Follow `OwnLink`
  (clarification 7).
- [🟡] The mock reads the mark state through `(deck as { publicToken?: string | null })` casts. The build should add
  `publicToken` to the deck list and detail read types (`src/lib/decks/read`) and to `SpineBandProps`, and lift the
  optimistic token out of `DeckCardOverflow` so the tile, the header mark and the key change in the frame of the press.
  The README notes this. See clarification 8.
- [🟡] The `ShareMode` checkbox row, Copy, Share and Open the page have no `focus-visible:` ring classes. Apply the
  F3/F4 ring per `docs/agents/focus-rule.md`: on the drawn box or words, not the 50px hit row. The step focuses the
  checkbox on mount. Per F5 that rings only after a keyboard press.

### ♿ Cross-cutting

- [✅] The checkbox is `role="checkbox"` with `aria-checked`. The menu row's aria label carries the on/off state. The
  tile's spoken status gains "public link" (L12). The glyphs are `aria-hidden`.
- [🟡] Press registry: two rows to add, select and deselect, both Instant (L3, L11). They join the "Deck overflow
  ticks" row (`docs/agents/press-registry.md:18`) or get a row of their own. Copy and Share are local Instant presses,
  like "Copy the list" (row 39). A 2 s held-reply probe is owed (AGENTS.md press rule). Refusal placement is W1, inside
  the panel or sheet, as drawn. The plan must also settle a second press while the first save is in flight: a fast
  select-then-deselect must not leave the server holding a token the screen does not show. Serialise the writes, as the
  Fits picker does.
- [🟡] Privacy and analytics: the deck name is drawn raw on a public page, in `<title>`, and in the OG image. Under
  `src/lib/social/`, a friend's `decks.name` is treated as a third-party name (`docs/agents/social.md` line 49,
  `named()`, `ph-no-capture`). The plan must decide whether the public page loads PostHog, and if so mark the deck name
  `ph-no-capture`. The owner chose to publish it, but autocapture would still record a stranger's view of it. No
  analytics expectation is stated (link minted, link opened). Decide whether any event is wanted.
- [🟡] SEO: noindex per L9 via `metadata.robots`. Also consider `Referrer-Policy` / `rel="noreferrer"` on outbound
  links from `/d/*`, so the token does not leak in a Referer header. The page's own links go to `/card` and
  `/commander`, which are first-party. Scryfall in the top bar is external. Check the security headers in
  `docs/agents/ops.md`.
- [✅] Performance: a server-rendered page over one deck, cached, with the hover art following the existing
  `HoverPreviewProvider`.

### ⏰ Drift from reality

- [✅] Base 92558d45 is an ancestor of HEAD. The 5 commits since it touch none of the diff's files (price history,
  collection value, push), and `git apply --check proposal.diff` passes.
- [✅] Every file the brief named exists: `deck-card-overflow.tsx`, `deck-card.tsx`, `spine-desktop.tsx`,
  `spine-mobile.tsx`, `decks-mark-key.tsx`, `hidden-from-friends-mark.tsx`, `decklist-group.tsx`, `decklist-row.tsx`,
  `read-only-card-tile.tsx`, `read-only-list.tsx`; `src/lib/social/deck-visibility-rule.ts`; `loadFriendDeck` (used by
  `src/app/friends/[publicId]/decks/[deckId]/page.tsx`); `src/components/public/{commander-page,top-bar,signed-out-block,og-commander-image,og-card-image,not-found}.tsx`;
  `src/app/card/[slug]`, `src/app/commander/[slug]` (each with `opengraph-image.tsx` and `not-found.tsx`);
  `src/app/not-found.tsx`.
- [🟡] Naming drift: the schema lives at `src/db/schema.ts`, not `src/lib/db/schema*`. `src/app/d/` does not exist
  yet. That is expected, because the route is new.
- [✅] The friend deck view's read-only list, which L7 builds on, still matches the friend page the handoff describes
  (`docs/agents/social.md` line 263).

### 📝 Decision log

- [✅] L1–L12 are locked. Tentative: none. Approved R2 by Hugh 2026-12-17. The copy rule (selected/deselected, never
  ticked) is recorded. Q1–Q4 are answered and dated.
- [✅] The build notes separate what is drawn (`proposal.diff`) from what is still to build, and mark
  `public-link-actions.ts` as a stub that always refuses.

## Gaps requiring a Design round-trip (Orange/Red only)

None.

## Eng-side clarifications (Yellow only)

- Item 1: **Where the public deck read lives.** Choose one: (a) extend `check:public-reads` so that one named loader
  file may read `decks` and `deck_cards`, keyed by `public_token` only, projecting only L7's fields (no `user_id`,
  `notes`, prices, ownership, intent), with a test pinning the projection; or (b) put the read in `src/lib/social/` as a
  token-granted read, with the `/d` route as a new public-surface dir that imports only its payload type. The
  guards.md text says that adding a table is "a deliberate, reviewed diff". Record the ruling, and ask Hugh if it
  changes the guard's stated purpose. The pattern to follow is `loadFriendDeck`'s field-by-field cut to
  `FriendDeckCard`.
- Item 2: **Make the drawn page pass the public-surface walk, and implement L8.** Split pure drawing halves out of
  `read-only-card-tile.tsx` and `decklist-group.tsx`, or give `/d` its own group that never imports `DeckCardTile`.
  Drop `CardDetailProvider` from the public page. Give the row and tile an href mode that links to
  `/card/<slug>` (`src/components/public/links.ts`). The landing demo's split rule in guards.md is the pattern
  (`PUBLIC_SURFACE_COMPONENTS`, `PURE_MODULES`, `deck-row-wiring`). Add `src/app/d` (and any new component dir) to
  `PUBLIC_SURFACE_DIRS`.
- Item 3: **Switch.** Gate the menu row (per reader, `requestFlags`) and `/d/*` (app-wide, because the page reads no
  session, as `PUBLIC_PAGES_ENABLED` does for `/card`) behind one named switch. Default off in production until
  acceptance.
- Item 4: **The action.** `setDeckPublicLinkAction(deckId, token|null)`: check that the caller owns the deck, validate
  the token's shape, map a unique-violation to a refusal (the L3 line), and leave `last_edited_at` untouched (as hiding
  does, G4). Fix `mintToken`'s modulo bias and its bit-count comment.
- Item 5: **Cache and revocation.** Key the page and OG caches so that deselecting 404s at once and the live list stays
  live, for example by keying on the token plus the owner's `user_data_stamps`. A probe should prove that a revoked
  token 404s on the next request.
- Item 6: **Undrawn deck shapes.** Partners: name both in the heading and title, as drawn with " + ". Wash and card use
  the first commander, and the commander-page link uses the first, following `deck-page.tsx`. Empty or short drafts:
  draw only the Commander group. The count line carries the real count. Double-faced commander: `PublicCardArt` faces,
  as the commander page does.
- Item 7: **Copy refusal.** Follow `OwnLink`: ✓ Copied only on success. On refusal, show the field (unhide it in the
  share layout) so a long press works.
- Item 8: **Mark follows the optimistic token.** Lift the share state out of `DeckCardOverflow`, or feed it back
  through the existing optimistic deck context, so the tile glyph, the header `PublicLinkMark` and `DecksMarkKey`
  appear and disappear in the frame of the press. Add `publicToken` to the read types instead of casts.
- Item 9: **Press rows and the in-flight race.** Register select and deselect (Instant), plus Copy and Share (Instant,
  local). Serialise a second toggle behind the first save, and prove it with the 2 s held-reply probe.
- Item 10: **Privacy and telemetry.** Decide PostHog on `/d/*` (no autocapture, or `ph-no-capture` on the deck name)
  and whether to send any events. Set the page's referrer policy.
- Item 11: **Proxy.** Add `/d/(.*)` to `isPublic` and the matcher in `src/proxy.ts`. Add `robots: { index: false }` to
  the page metadata and to the OG route as applicable.

## Decisions inherited

- L1–L12 are locked as drawn (R2, approved by Hugh 2026-12-17).
- Q1: no owner name anywhere (page, title, preview image).
- Q2: the link is independent of Hidden from friends and Settings. It works until it is deselected.
- Q3: any deck can have a link, drafts included, and the page reads the live list.
- Q4: a link mark appears after the Hidden from friends mark on the tile, the header and the /decks key (L12).
- Deselecting kills the link, and the dead link gets the same public 404 as a typo. Selecting again mints a new token.
  There is no Reset.
- The token is minted in the browser, so selecting is Instant. A refusal shows under the row, in the panel or sheet
  (W1).
- The page is noindex, reads no session, and shows the same page signed in or out.
- Copy rule: a checkbox is *selected* / *deselected*, never ticked (Hugh 2026-12-17). Copy is DRAFT and goes to
  copy-review.
- `design/` is reference only: build from `proposal.diff`'s intent, never by importing from the handoff.
