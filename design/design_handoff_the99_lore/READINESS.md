# Readiness Review — Card of the week (Lore)

**Verdict:** 🟠 Orange overall. Each part has its own verdict (table below): Release 1 can start now; Release 2's reader-facing UI is 🟡; Admin › Lore needs a small Design addendum before its UI starts.
**Audited:** 2026-12-18
**Related ticket(s):** none yet
**Plan PR target:** TBD

## Summary

The handoff is approved (Hugh, 2026-12-18, R4) and well scoped. Its calls are numbered and its non-goals are stated, and every reader-facing surface it draws has both a phone and a desktop frame. The data it needs is mostly there: all four new catalog fields are in the Scryfall `default_cards` bytes the printings ingest already reads. The existing patterns settle most of the new feed kind: the catalog-family kinds, `feed_dismissals` and the catalog push flush. Two things are not covered.

- **Admin › Lore is not drawn.** It is on the critical path: the writer's weeks 1 and 2 must be pasted and previewed in early February. On this repo every admin tab has come drawn (Admin R1 to R3, and the flyer trial's Invites and Feedback tabs).
- **"Art by {artist}" has no destination a signed-out reader can reach.** Card search is signed-in only, an overlay with no address, and matches names only. The public card page's content cannot branch on the session.

Everything else is a 🟡 eng-side decision for the plan PR. The proposal diff is a sketch, not a starting branch: its five edited files still apply cleanly to main `21ddbfd0`, but it would not typecheck, and its links are `#` placeholders.

| Part | Calls | Verdict | Can start now? |
| --- | --- | --- | --- |
| R1 data: printings columns and ingest | C2 (columns) | ✅ Green (backend; needs no verdict) | Yes |
| R1 data: Magic Story post reader and set matching | C2 (story links) | 🟡 Yellow (backend) | Yes, with eng-side clarifications 3 and 4 |
| R1 public card page lines | C1 | 🟡 for the flavor line and The story box; 🟠 for the *Art by* press | Flavor line and story box: yes. *Art by* press: waits for Gap 2 (it can ship as plain text meanwhile) |
| R2 feed kind, Home lead and row, Settings row | H1–H3, S1 | 🟡 Yellow | Yes, behind the new switch |
| R2 `/lore/[slug]` and `/lore` | A1–A4, L1 | 🟡 Yellow (largest list of eng decisions) | Yes, once the storage model is decided (clarification 6) |
| R2 Admin › Lore | P5 | 🟠 Orange: not drawn | Backend (tables, actions) yes; UI waits for the addendum |
| In-app card details lines; set-page story row | Q5 | Out of scope (next round, not drawn) | No |

## Per-dimension findings

### 🗺️ Scope clarity

- ✅ Boundary and non-goals are explicit: README "Not drawn" lists Admin › Lore, the in-app card details lines, the set-page story row and a browse-by-artist page. Q5 parks the next round.
- ✅ The release split is stated (Y0): Release 1 in early January (C1, C2), Release 2 in late January (`/lore`, Admin › Lore, feed kind, behind a switch), first piece Mon Feb 15 2027.
- 🟡 Release 1's *The story* box partly depends on Release 2. Its Wizards row needs story posts matched to sets, and C2 says "an admin matches them". That admin surface is Admin › Lore, which is Release 2 and not drawn. The plan has to decide how Release 1 gets set↔story matches (clarification 4).
- 🟡 Scryfall's `story_spotlight` is in C2's column list, but no drawn surface reads it. Ingest it (it is free), and record that nothing reads it yet.
- 🟠 Admin › Lore is named as the place pieces are pasted, previewed and scheduled (P5), and is in Release 2's scope (Y0). It is not drawn (Gap 1).

### 🎭 State coverage

- ✅ Phone and desktop are drawn for every reader-facing surface: Home quiet day (lead) and busy day (row), the piece, `/lore`, Settings › Notifications, and the public card page before and after.
- 🟡 Signed out, the piece is described (A1: it drops *You own* and the artist count) but drawn only signed in. The same goes for `/lore`: its phone frame has the signed-in tab bar. The nearest pattern is the public card page's signed-out shell (wordmark bar, `SignedOutBlock`, Fan Content footer) (`art/lw-card-390.webp`).
- 🟡 A signed-in reader who owns none of the card, or none by the artist, is not drawn. Pattern: hide the line, as `Yours` already does when `owned` is null in the proposal.
- 🟡 *The story* box with only one of its two rows is not drawn: a card with a piece but no matched set story, or the reverse. The box with neither row is also not drawn. Pattern from the proposal: the box hides when both are empty, and each row is independent.
- 🟡 A card with no flavor text or no artist, and two-faced cards (flavor text and artist can differ per face), are not drawn. Pattern: the line is absent; for two faces, take face 0 as `illustration_id` does in `src/lib/scryfall/transform-printings.ts:262`. Record that as a decision.
- 🟡 `/lore` is drawn only at launch, with one arc. The list after several arcs ("newest arc first", L1) is not drawn. Pattern: repeat the drawn `ArcStrip` per arc, newest first.
- 🟡 An off week (Y3) is not drawn on `/lore`: "This week" with no piece this week. Pattern: the large card is the latest published piece, and its kicker drops "This week".
- 🟡 A six-week arc strip is not drawn (Kamigawa and Zhalfir are six weeks in Year). Five tiles are drawn on desktop. The strip needs a 6-up or wrap rule.
- 🟡 404 cases: an unknown slug, a piece scheduled but not yet published, and the Release 2 switch off. Pattern: `src/app/card/[slug]/page.tsx` (switch off → `notFound()`, never a sign-in redirect).
- 🟡 Loading and error states for the two new server routes are not drawn. Pattern: the app's route `loading.tsx` and `error.tsx` conventions.

### 🔌 Data contract

**Release 1: printings (C2).**
- ✅ `printings` in `src/db/schema.ts:105` has none of the four fields. All four are in Scryfall's `default_cards`: `flavor_text`, `artist`, `artist_ids`, `story_spotlight`.
- ✅ Adding them follows exactly the shape of `illustrationId`:
  - the type and the read in `src/lib/scryfall/transform-printings.ts` (top level, else `card_faces[0]`; `flavor_text` is per face on two-faced cards);
  - the upsert's `set:` list in `src/lib/scryfall/seed-printings.ts:234`;
  - a contract check in `scripts/check-scryfall-contract.ts`;
  - one Drizzle migration with nullable columns, so a row written before the refresh under-claims, as the schema comments require.
- ✅ The daily catalog refresh backfills the new columns. Printings are built per database from the same bytes (`docs/agents/catalog-copy.md`, `catalog-ingest-quirks.md`: dispatch `job=all`, not `job=printings` alone).
- 🟡 The flavor text and artist C1 names come from "the printing" the public card page pictures. That is `cards.scryfall_id`, one arbitrary printing per oracle (`src/lib/public/card.ts:30-35`). `loadPublicCard` must read the new columns from `printings` where `scryfall_id = cards.scryfall_id`, and fall back to null when that row is missing.

**Release 1: Magic Story links (C2).**
- 🟡 `src/lib/announcements/sitemap.ts` only matches `/en/news/announcements/<slug>` (`POST_URL`). Story posts live at `/en/news/magic-story/<slug>` (the proposal's sample sources).
- 🟡 A sitemap entry has only `url` and `lastmod`, and `lastmod` is not a publish date (the file's own header). Title and date need the page fetch that `post.ts` does for Announcements. Author is drawn in the A4 rows ("Lauren Bond and Laurel Pratt") but is not in C2's "title, link and date". Decide whether the reader keeps it or the admin types it.
- 🟡 Two drawn source rows cannot come from the sitemap at all: "the main story" (`/en/story`) and the podcast (`magic-story.transistor.fm`). The piece's Wizards box is therefore admin-entered per piece; the sitemap reader only supplies candidates.
- 🟡 Story posts should not go into `wizards_announcements`: its `kind` is a feed kind read by the Announcements feed and push branches. They need their own table (url, slug, title, published_at, author?, first_seen_at) and a set↔post match table.

**Release 1: public card page.**
- 🟡 `check:public-reads` (`scripts/lib/public-reads.mjs`, `docs/agents/guards.md` §check:public-reads) holds `src/lib/public/**` to a table allowlist. The story-post, match and lore-piece tables must join `ALLOWED_TABLES` in a deliberate, reviewed diff.
- 🟡 The card read is cached on the catalog generation and the deployment for 24 h (`src/lib/public/cached-card.ts`). The loader has "no clock". A piece that publishes on Monday, or a match an admin adds, does not reach a cached card page until the generation moves. Clarification 5.
- 🟠 *Art by {artist}*, "opens card search for that artist" (C1, README Not drawn), cannot be met as written:
  - Card search (`src/app/card-search-actions.ts`, `src/lib/card-search/search.ts`) is name-only (`nameSearch`), signed-in (`requireUserId`), capped at 20, and an overlay with no URL to deep-link.
  - There is no artist data anywhere in `src/` today.
  - The public card page draws the same content for every visitor (`src/app/card/[slug]/page.tsx` header; `check:public-reads` fails on a session read), so it cannot send members to card search and strangers elsewhere.
  - The proposal's `href="#artist"` is a placeholder.
  - The piece's *See every card by…* (A3) has the same problem on a public route.
  - See Gap 2.

**Release 2: feed kind (H1–H3, S1).**
- 🟡 The kind's family is unstated, and the proposal puts `lore` in `FEED_KINDS` only, with no family. `src/lib/feed/kinds.ts` requires one. It is a CATALOG kind:
  - one row per published piece, read at read time, nothing per account, like the Announcements kinds;
  - so it joins `CATALOG_KINDS`, gets a branch in `catalogBranch` (`src/lib/feed/read.ts:66`) keyed `lore:<id>` at its publish moment, and passes through `kindEnabledAt` as default-on.
  - Pushes come for free via `PUSH_CATALOG_KINDS = CATALOG_KINDS` (`src/lib/push/catalog-rule.ts:25`) and `src/lib/push/catalog.ts`.
- 🟡 Other places that need `lore` added:
  - `PUSH_OUTBOX_KINDS`, appended at the end so the constraint text only grows. This needs a migration for `push_outbox_kind_check` (`src/db/schema.ts:5064`).
  - `src/lib/push/message.ts` and `to-push-item.ts`: push wording and route.
  - `feedKindAvailable` (`src/lib/feed/flag.ts`): an exhaustive switch, and the place the new Release 2 switch gates it.
  - The ✕ (H3): the catalog-key pattern in `src/lib/social/feed-dismiss.ts:18` is `^(set|precon|post|drop):`, so `lore:` must join it.
- ✅ H2: "Last in `LEAD_PRIORITY`" is reachable. `leadStory` already sorts unknown kinds last; add it explicitly, because `kinds.test.ts` holds "every kind once here or in `NEVER_LEADS`".
- ✅ P6, "in the reader's morning": the push hold already waits out 21:00–09:00 in the reader's zone (`src/lib/push/hold.ts`). The feed item itself appears at one global publish moment. Decide the UTC publish hour, for example Monday 06:00 UTC.
- 🟡 Drawing it needs a `lore` payload on the drawn view: card image, art crop, title, hook, href. `FeedView` and `toFeedItem` (`src/lib/feed/read.ts:236`) have none; the proposal's `item.lore?.title` reads a field that does not exist. `LeadStory` already draws `item.card.image`/`art` (`src/components/home/lead-story.tsx:126-155`), so filling `card` covers the drawn lead.

**Release 2: the piece and `/lore` (A1–A4, L1).**
- 🟡 No storage exists. `src/lib/lore/sample.ts` (stand-in) gives the shape: arcs (name, line, kind, weeks, parts with date, college or theme, colours), pieces (slug, week, publish_at, writer, title, hook, body, card printing, art note, then-and-now printings, sources with title, by, date, url, read/listen).
- 🟡 The body format is unstated ("an admin pastes"). It must carry paragraphs, the pull quote and "a credited, linked line or two" (P5): plain paragraphs plus links, or limited Markdown rendered without raw HTML.
- 🟡 Per-reader lines on a public page are a new pattern: *You own N · in {deck}*, *N of their cards are in your collection*, and *Open the card* (card details for members). Every public route today draws the same content for all and is walked by `check:public-reads`. Clarification 7.
- 🟡 The artist count needs a rule. `collection_items.scryfall_id` is nullable (the exact printing is often unknown), and artist is per printing. Count only rows whose printing is known, or count oracle-level by any printing's artist. Say which, and which wording fits.
- 🟡 `/lore` and `/lore/(.*)` must join `isPublic` in `src/proxy.ts:61`.

### 🧱 Codebase fit

- ✅ Every token the proposal uses exists in `src/app/globals.css`: `--accent`, `--accent-text`, `--border`, `--fg`, `--fg-body`, `--fg-faint`, `--fg-muted`, `--surface-rail`, `--surface-sunken`. Fonts are the theme's display, sans and mono.
- ✅ It reuses shipped components: `FeedItemRow` and `LeadStory` with no new Home block (H1), `NewsSection` rows (S1), `DeckBox`/`DeckBoxBand`/`DeckBoxFoot`, `IdentityPips`, `PrimaryButton`/`GhostButton`, `LinkOutLabel`, the public card shell and the Fan Content notice. All exist on main.
- 🟡 Copy is hard-coded in `lore-index.tsx` and `lore-piece.tsx` ("Lore", "How we pick", "Not out yet", "Painted this week's card…"). It belongs in `src/lib/copy/` (a new `lore.ts`, plus `feed.ts`), so the copy sheet and `check:copy-drift` see it.
- 🟡 `src/lib/copy/feed.ts` needs `lore` in all four `satisfies Record<FeedKind, …>` maps. The proposal fills `news.kinds` and `kicker` but misses `tease` and `quietName`, so it will not typecheck.
- 🟡 Wording is not a Design gap: all new strings go to `copy-review`. That includes "Card of the week", "Read the story", the Settings line and the push words.
- 🟡 `DeckBox` lives in `src/components/decks/`. Check that the `check:public-reads` surface walk accepts it from a public route, or move the shell out (guards.md, `PURE_MODULES`).
- 🟡 External links (Wizards, podcast) use `LinkOutLabel` (A4). They also need the app's link-out attributes (new tab, `rel`), which the proposal's `<a>` tags lack.
- 🟡 Wide art: the only frame-free art the catalog stores is Scryfall's 626×457 `art_crop`. The piece draws it about 734×357 CSS px on desktop (about 1470 device px on 2×), so it will upscale soft. Accept that (as the lead's blurred `ArtLayer` does), or narrow the figure. This is an eng note, not a Design gap: the frame is drawn from the same crop.

### ♿ Cross-cutting

- 🟡 Accessibility is not addressed in the README. Patterns to apply:
  - decorative art `alt=""`, and the card image `alt={card name}` (as proposed);
  - the pull quote as `<blockquote>` with `<cite>`;
  - "Not out yet" arc tiles are not links, so they are not focusable and do not dim (pending-pattern);
  - the focus ring follows `docs/agents/focus-rule.md`, never on art.
- 🟡 Performance: the public card page's cache key (clarification 5); `/lore/[slug]` per-reader reads kept off the cached path (clarification 7); the new catalog branch in the feed union is one indexed read on `publish_at`.
- 🟡 Analytics are not stated. Recommend PostHog events for piece view (signed in or out), *Read the story* from Home, and link-outs to Wizards. A page-view-only default is acceptable if Hugh prefers.
- ✅ Legal and policy are addressed: Wizards named and linked, never reposting story text (P4, P5), free and never behind credits (P6), the Fan Content notice on every page (A4).

### ⏰ Drift from reality

- ✅ The frames were rendered from main `92558d45`, which this shallow clone cannot resolve. `git apply --check` of `proposal.diff` against main `21ddbfd0` (2026-12-18) applies cleanly for all five edited files: `feed-item.tsx`, `card-page.tsx`, `copy/feed.ts`, `feed/kinds.ts`, `public/card.ts`. The three new files fail only because the diff writes them with `a/` headers instead of `/dev/null`.
- ✅ Every file, component and route the handoff names exists as named: `kinds.ts`, `copy/feed.ts`, `feed-item.tsx`, `lead-story.tsx`, `news-section.tsx`, `card-page.tsx`, `public/card.ts`, `announcements/sitemap.ts`, `src/app/admin/*`, `LinkOutLabel`, `LEAD_PRIORITY`, `DEFAULT_ON_KINDS`.
- 🟡 The proposal is unverified, as the README says. Known defects:
  - `item.lore` does not exist on `FeedView`;
  - copy maps are missing `lore`;
  - no kind family;
  - no `push_outbox` constraint change;
  - `feedKindAvailable` has no case for `lore`;
  - placeholder `#card`/`#artist` hrefs;
  - sample `art/*.jpg` paths.

  Treat it as a picture of intent, not a starting branch.
- ✅ Public card page: the Commander-legality change just merged (#3927, "Mark cards that are not legal in Commander") did not move the C1 insertion point. The hunk still applies under `RulesText`.

### 📝 Decision log

- ✅ Calls are numbered (P1–P6, H1–H3, S1, A1–A4, L1, C1–C2, Y0–Y3), with R2/R4 revisions marked. Approved by Hugh on 2026-12-18 (R4). Q1–Q4 are drawn with their recommendations, and approval takes them as drawn.
- 🟡 Small inconsistencies between boards, to settle in the plan:
  - Main P2 says "Three kinds of arc"; README P2 has four (adds Theme). Take README.
  - Main's README P2 example theme, "dragons across the planes", is dropped in Y0. Example only.
  - Main calls the first arc (*Back to Strixhaven*) a set story; Year relabels it CHARACTER in Mar–Apr 2027 after Y0 moved launch to Nauctis. Take Year.
  - The 2027 set dates come from a fan calendar (Y1, stated).
- 🟡 Not recorded anywhere: the Release 2 switch's name and kind (feature switch, per `docs/agents/feature-flags.md`). Y0 asks for "behind a flag", so adding it is sanctioned. Also not recorded: whether Release 1's card lines sit behind a switch. They are already behind the `PUBLIC_PAGES_ENABLED` plumbing switch, so they reach players only where public pages are on.

## Gaps requiring a Design round-trip (Orange/Red only)

- **Gap 1: Admin › Lore is not drawn** (P5; Release 2; critical path, because the writer needs weeks 1 and 2 previewed in early February).
  - Precedent: every admin tab so far came drawn (`design/design_handoff_the99_admin` R1–R3; the flyer trial's Invites and Feedback tabs).
  - Question for Design: one addendum board, phone and desktop per Admin R3, covering:
    - the tab's place in the strip (`adminCopy.tabs`);
    - the arc list and arc editor (name, line, kind, weeks, upcoming parts by college or theme);
    - the piece editor (paste body, title, hook, writer, card printing, then-and-now printings, sources rows, publish date and time);
    - preview (is it the real `/lore/[slug]` render?);
    - scheduled, published and draft states, and unpublish;
    - the Magic Story post list with set matching (C2);
    - validation and error placement per `error-placement.md`.
  - Backend (tables, server actions behind `requireAdmin`) can start before the board lands.
- **Gap 2: Where *Art by {artist}* goes** (C1, and *See every card by…* on the piece, A3).
  - Card search cannot take an artist query today. It is signed-in only and an overlay with no address. The public card page and the public piece cannot branch on the session.
  - Question for Design, pick one:
    - (a) plain text on public pages; the link only inside the app (next round, Q5);
    - (b) a link out to Scryfall's artist search (`a:"{artist}"`), matching the page's existing *Search Scryfall ↗* and *Rulings… on Scryfall ↗* link-outs;
    - (c) a new artist query in card search, plus a signed-out answer.
  - Recommendation: (b) for public pages now, and (c) with the in-app card details addendum (Q5).
  - Release 1 can ship *Art by* as unlinked text until this is answered; the rest of C1 does not wait.

## Eng-side clarifications (Yellow only)

1. **Printings columns.** `flavor_text text`, `artist text`, `artist_ids uuid[]`, `story_spotlight boolean`, all nullable. Read top level, else `card_faces[0]`, as `illustrationId` does. Add the upsert `set:` entries in `seed-printings.ts` and the upstream checks in `check-scryfall-contract.ts`. Backfill with the next `job=all` refresh. No index needed for Release 1: the card page reads by primary key.
2. **Public card read.** `loadPublicCard` reads `flavorText` and `artist` from the pictured printing (`printings.scryfall_id = cards.scryfall_id`), null when that row is absent. The two-faced rule is face 0 (as `illustrationId`). The line is absent when the value is null (the drawn conditional).
3. **Magic Story reader.** Extend `sitemap.ts` with `isMagicStoryPostUrl` for `/en/news/magic-story/<slug>`. Fetch each new post once for title, date (and author, if the A4 author stays automatic); never store body or excerpt. Write to a new `magic_story_posts` table, not `wizards_announcements`, which is feed-kind keyed. Run it under the Announcements ingest's existing cron.
4. **Set↔story matches before Admin › Lore exists.** Either Release 1 ships *The story* box with only the Card of the week row (none exist until February, so the box is hidden everywhere), or the matches for the sets that matter are seeded by a reviewed data file or script. Recommendation: the data file, so Release 1's box is visible on day one. This changes Release 1's visible content, so confirm with Hugh.
5. **Public card cache and lore.** Add the new tables to `ALLOWED_TABLES` (`scripts/lib/public-reads.mjs`). Pick one way for the story box to see a piece as it publishes and a match as it is made:
   - (a) a lore stamp joins `publicCardKey` (`cached-card.ts`), moved by the publish job and by admin saves; or
   - (b) the story row is read outside the cached card read.

   Recommendation: (a), mirroring how `catalog_refreshes` moves the generation. The loader stays clock-free by reading `published` rows that the publish job flips, not by comparing against `now()`.
6. **Lore storage.** Tables for arcs, pieces and piece sources, shaped like `src/lib/lore/sample.ts`, with `publish_at` and a published flag set by a cron at the publish hour. The card reference is a `printings.scryfall_id`, and the card image and art crop are read from the catalog, never stored. The body is plain paragraphs plus links (or a restricted Markdown subset), rendered with no raw HTML. The writer's name is plain text on the piece. It is not an account, so it is not a `ThirdPartyName`.
7. **The piece's per-reader lines on a public route.** `/lore/[slug]` and `/lore` follow the public card page pattern: cached, the same for every visitor, walked by `check:public-reads`, in `isPublic`. The signed-in extras come from a client island that calls a signed-in server action, handed down from the page entry as the landing's launch panel is (guards.md, "the landing's two seams"):
   - *You own N · in {deck}*;
   - *N of their cards are in your collection*;
   - *Open the card* opening card details.

   Signed out, the island draws nothing, which matches A1. *Open the card* signed out goes to `/card/[slug]`. If the island is ruled out, the fallback is a signed-in-only variant route, which needs a ruling.
8. **Feed kind.** `lore` is a CATALOG kind:
   - lists: `FEED_KINDS` (Settings order: last, as drawn), `CATALOG_KINDS`, `DEFAULT_ON_KINDS` (S1), `LEAD_PRIORITY` (last, H2), `PUSH_OUTBOX_KINDS` (appended, with a migration);
   - read: a `catalogBranch` arm keyed `lore:<piece id>` at `publish_at`;
   - the ✕: `lore` in `feed-dismiss.ts`'s `CATALOG` prefix (H3);
   - availability: `feedKindAvailable` returns the Release 2 switch;
   - push: words in `push/message.ts`, the route in `to-push-item.ts`;
   - copy: entries in all four `feed.ts` maps.

   `FeedView` gains `lore: { title, hook, href }` plus `card` (image, art), and the drawn lead and row are the shipped ones. Push stays the reader's pick (Q2), and its timing rides the shipped 21:00–09:00 hold.
9. **Release 2 switch.** One new `feature` switch in `src/lib/flags/registry.ts`, resolved per reader via `requestFlags`. It gates the `/lore` routes (404 when off, never a sign-in redirect), the feed kind (`feedKindAvailable`) and the card page's Card of the week row. Admin › Lore follows `requireAdmin`, not the switch.
10. **Arc strip at six weeks and many arcs.** Use a 6-up row from `md` and the drawn one-column list on the phone. `/lore` repeats the strip per arc, newest first, and the "This week" card shows the latest published piece (on an off week it reads as the latest, without "This week").
11. **Artist count.** Count the reader's `collection_items` whose `scryfall_id` is known and whose printing's `artist_ids` contains the artist's id. Unknown printings do not count. Record that the figure under-claims.
12. **Copy and accessibility.** All strings go in `src/lib/copy/lore.ts` and `feed.ts`, then `/copy-review`. The pull quote is a `<blockquote>` with `<cite>`. External links carry the app's link-out attributes. Future arc tiles are non-interactive.
13. **Analytics.** Record the events, or "page views only", in the plan for Hugh to confirm.

## Decisions inherited

- Approved by Hugh, 2026-12-18 (R4, "this LGTM"). Q1–Q4 are taken as drawn:
  - the names *Card of the week* (item) and *Lore* (pages);
  - in app on by default, push the reader's choice;
  - weekly, with a week off between arcs;
  - upcoming weeks named by college or theme only.
- P5: every piece is written by a person, never a model, with a byline under the hook and in the foot line. Wizards' story text is never reposted: only the card's flavor text and a credited, linked line or two. Media plays only in Wizards' players.
- P4: Wizards is the source, by name and by link. No Universes Beyond story arcs.
- P6 and A1: free and public, signed in or out, never behind credits. Signed out drops the per-reader lines.
- H1–H3: no new Home block; the shipped row and lead draw it; last in `LEAD_PRIORITY`; the ✕ hides this week's item.
- S1: a Settings › Notifications row; off means no Home item and no push, and the pages stay reachable.
- L1: no nav tab for `/lore`.
- Y0: Release 1 (C1, C2) in early January needs no writer. Release 2 (`/lore`, Admin › Lore, feed kind) ships dark behind a switch in late January. The first piece goes out Mon Feb 15 2027 with *Into Nauctis*.
- Non-goals: the in-app card details lines and the set-page story row (Q5, next round, one addendum); a browse-by-artist page.
- Repo rules that apply: no UI without this verdict; phone and desktop in the same PR; the design-review skill before each UI PR; `design/` is never imported or copied (`proposal.diff` and `sample.ts` are reference only); an About label only if Hugh picks one.
