# Readiness Review — Public pages aligned (R1b)

**Verdict:** 🟡 Yellow
**Audited:** 2026-12-19
**Related ticket(s):** Pre-launch plan part D; inherits `design_handoff_the99_public_pages/`, `design_handoff_the99_public_deck_link/`, `design_handoff_the99_unreleased_out_date/` (O3) and `design_handoff_the99_lore/` (C1)
**Plan PR target:** TBD

## Summary

The handoff can be built. The calls S1–S9 are clear and locked, and Hugh approved R1b on 2026-12-19. Phone (390) and desktop (1300) are drawn for every page: card, card not out yet, commander, commander not out yet (absent EDHREC), and the deck link. `proposal.diff` still applies cleanly to the current HEAD (`fa48a212`). No commit since its base `86d3a404` touches the files it changes. The backend gaps are small catalog-only additions, and the README names them: `outOn` and the pictured printing on the commander read, plus the per-request `readCardStory` on the commander route. Each table they need is already on the `check:public-reads` allowlist. Nothing needs a Design round-trip. The plan PR has to fix one real defect in the proposal (a function prop passed to a client component) and record the eng-side decisions listed below. Several of them concern putting the S8 focus ring on what is drawn, not on the hit area.

## Per-dimension findings

### 🗺️ Scope clarity

- [✅] The boundary is stated: three routes, one shared shell (`page-shell.tsx`), and S9 lists what stays unchanged (top bar, signed-out block, phone order, flip control, printing chips, no price).
- [✅] Non-goals are stated. The signed-out block's invite-only copy stays as it is (Q3). The deck page is drawn through the shared parts and should look the same as today.
- [✅] The open questions Q1–Q3 are logged and answered.

### 🎭 State coverage

- [✅] Phone and desktop are drawn for the card, card-not-out, commander, commander-not-out (absent) and deck boards, with "today" frames beside them.
- [✅] The signed-out state is the only state these pages have (they read no session). The signed-in view is the same page, and the Card board says so.
- [🟡] The commander **degraded** state is not drawn. S7 places The story only in the ok and absent states, and the proposal's `Sections` returns `DegradedNote` without it. See clarification 3.
- [🟡] A **long cost in the head** is not drawn: a ten-symbol cost such as Progenitus, or a split or adventure card whose `ManaCost` draws both halves. The cost now sits at the title's right in a 384px column. The old card page put the cost beside the title only from `xl` because a ten-pip cost is about 305px wide. See clarification 2.
- [🟡] No two-faced card or commander head is drawn. `PublicHead` supports `back`, but the commander page passes none. See clarification 6.
- [✅] Loading and error: these are server-rendered pages. A failed story read already draws the page without the box (card route). Not-found and off are 404s, which are unchanged.

### 🔌 Data contract

- [✅] The card page needs nothing new. `outOn`, `printings` and `manaCost` already exist on `PublicCard`.
- [🟡] The commander read needs `outOn` and `printing`. Its row already selects the full `cards` row (`scryfallId`, `unreleased`), so this is a `printings` lookup plus the card read's `outOnQuery` (`src/lib/public/card.ts`, not exported today). The diff types both as optional (`?:`). The plan should make them `string | null`, as on `PublicCard`. See clarification 4.
- [🟡] The commander route calling `readCardStory` needs the pictured printing's raw `setCode`, not only the drawn `SOC · 10` string, and it needs `loreEnabled(env)`, which the card route already passes. See clarification 4.
- [✅] `PublicCommander` already has `manaCost`. `similar` and `signature` already carry `slug` and `imageUri`, which is everything `PublicLinkCard` needs.
- [✅] The cached commander read is keyed on the deployment, so the new fields cannot be served from a stale shape.

### 🧱 Codebase fit

- [✅] The proposal reuses shipped parts: `DecklistGroupHeader` (`diamond`, `headingId`), `ROW_SHELL`, `TILE_*`, `CardTileCaption`, `FadingImg`, `HoverPreviewProvider`/`usePreviewRow`, `ManaCost` (`components/cards/mana-pips.tsx`), `ARROW_CLASS`, `guildLabel` and `identityGradient`. All of them exist under the names used.
- [✅] Tokens are the theme's own (`--surface-rail`, `--elevated-hover`, `--accent-text`, `--fg-*`, `--border*`). Copy goes in `src/lib/copy/public-pages.ts` (`card.kicker`, `card.factsHead`).
- [🔴→🟡] **This defect breaks a build or render, but the fix stays inside the plan.** `deck-list.tsx` is `"use client"`. The server-rendered `commander-page.tsx` passes `hrefOf={cardPagePath}` / `hrefOf={commanderPagePath}`, and functions can't be passed to Client Components. The boards render from a client entry (`scratch-gen/entry-pub.tsx`), so the drawings could not catch it. See clarification 1.
- [🟡] Copy and test fallout. The diff stops using `card.asCommanderSub`, `card.facts.identity`, `card.colorName` and the local `identityLabel`/`identityDot`, and drops `data-testid="public-card-back-name"`, which `card-page.test.tsx:136` asserts. The card identity also changes from `B/R`-style to the guild name (`Rakdos`). That change is intended by S2, but tests and any copy-sheet rows have to follow it. See clarification 5.

### ♿ Cross-cutting

- [🟡] S8 is the focus ring on every link, and it is not drawn. The proposal's `RING` sits on the focused element in three places that break focus-rule F4, F6 or the class table:
  - `PublicHeadLink` rings its 44px `min-h` box. That box is the hit area, not the words, and the deck page has the same bug today.
  - `PublicLinkTiles` rings the `<a>` that clips the card art. The ring should go on the tile's edge (`has-[…:focus-visible]` on the shell) and never on art.
  - `PublicLinkRows` rings only the name. Under the Row class the ring is the row (radius 6), and the whole row should be the link, as the deck list's rows open the card.

  See clarification 7.
- [✅] Section heads keep `aria-labelledby` through `PublicSectionHead`'s `headingId`. Decorative dots stay `aria-hidden`. The deck name keeps `ph-no-capture`.
- [✅] Performance: the commander page gains a client island (hover rows) and lazy tile art. The README keeps the page a server component. The per-request story read is the one the card route already makes.
- [✅] `check:public-reads`: `page-shell.tsx` imports only already-walked pure parts (`decklist-group-header.tsx` is in `PUBLIC_SURFACE_COMPONENTS`). `magic_story_posts` and `lore_pieces` are allowlisted. `lib/lore/flag` is already imported by the card route.
- [✅] Analytics: nothing new. The page view stays as it is.
- [✅] Presses: every new control is a plain `<a>` navigation, and the public pages' exits are already registered as plain links. There is no Server Action and no pending state.

### ⏰ Drift from reality

- [✅] Every file, component and route named in the handoff exists. `git apply --check` of `proposal.diff` succeeds on HEAD `fa48a212`, and no commit since `86d3a404` touches the changed files.
- [✅] `PUBLIC_PAGES_ENABLED` is still the plumbing switch (`lib/flags/registry.ts`). The inherited handoffs (public_pages, public_deck_link, unreleased_out_date, lore) are all present.
- [🟡] The Main board's S2 says "the same mana symbols as today", and the README's R1b says `ManaCost`. Both describe the same thing, the shipped `ManaCost`. The README is authoritative.

### 📝 Decision log

- [✅] Locked: S1–S9 and Q1–Q2. R1b (the cost is `ManaCost` mana symbols, never cost pips) was approved by Hugh on 2026-12-19 at 8:41 AM CT.
- [✅] The build notes separate what is drawn (`proposal.diff`) from what is still to build (the commander read fields, the story read, tests, S8).

## Eng-side clarifications (Yellow only)

1. **Hrefs, not a function, across the client boundary.** `PublicLinkRows` and `PublicLinkTiles` take a precomputed `href` on each `PublicLinkCard` (built in `commander-page.tsx` with `cardPagePath` / `commanderPagePath`) in place of `hrefOf`. The README's own build note already says to keep the page a server component that renders the client list parts.
2. **A long cost wraps under the title.** In `PublicHead`, a cost that does not fit beside the title wraps to its own line under the name. Use `flex-wrap`, or give the title a minimum width so it is never squeezed. This follows the shipped card head, which stacked the cost under the title below `xl`. Pin it with a ten-symbol cost (Progenitus) and a two-half cost (`{1}{B} // {5}{B}{R}`) at 384px and 390px.
3. **The story in the degraded state.** Draw The story after `DegradedNote`, as S7 does after the absent note. The visitor arrived from a Card of the week piece either way, and the box is a catalog read independent of EDHREC.
4. **Commander read fields.** Add `outOn: string | null` (only when `cards.unreleased`, reusing an exported `outOnQuery`) and the pictured printing (`setCode`, `collectorNumber`) to `PublicCommander`. Derive the `SOC · 10` label in the component, as the card page does. The commander route reads `readCardStory({ oracleId, setCode, loreOn: loreEnabled(env), now })` per request, with the card route's `.catch` → `null` and `captureServerError("card-story", …)`. The cached read stays catalog-only.
5. **Retire dead copy and update tests.** Remove `card.asCommanderSub`, `card.facts.identity` and `card.colorName` if nothing else reads them, through the copy-sheet round trip. Keep `data-testid="public-card-back-name"` on `PublicHead`'s back line, or move the test. Update the identity assertions to guild names. Add tests for the new section order (The story second on the commander page) and the heads, as the README lists.
6. **Two-faced heads.** The commander page passes `back` for a two-faced commander, the way the card page does, so the three heads match. This follows the card page's existing `//` back line.
7. **S8 ring placement (focus-rule F4 and F6, class table):**
   - The head link rings its words: radius 3, with the 44px hit moved to `TOUCH_HIT`/an `after:`. Fix the deck page's copy of the link in the same PR, since it now draws through the shared part.
   - Tiles ring the tile shell through `has-[a:focus-visible]`, outside the art.
   - Most played rows make the whole row the link (a stretched anchor), and the ring is the row at radius 6.
   - Story rows, the Scryfall link-out, theme chips (if they link), printing chips and the flip control follow their classes in `focus-rule.md`.

## Decisions inherited

- S1–S9 and Q1–Q2 are locked. R1b: the head's cost is `ManaCost`, never cost pips.
- Every public page's content is the same for every visitor. No session, cookie or per-reader switch is read, and `check:public-reads` holds the surface (F3 handoff). There is no price anywhere.
- The O3 Out date stays in the card's In Commander box. A commander not out yet shows it on its identity line instead.
- The signed-out block's invite-only copy is unchanged (Q3). Sign-up work changes it.
- `design/` is reference only. Never import from `scratch-gen/` or copy `art/` into `public/`.
- Phone and desktop parity ship in the same PR, and the design-review skill runs before `gh pr create`.
