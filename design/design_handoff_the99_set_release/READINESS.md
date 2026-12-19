# Readiness Review — Set release (Nauctis first)

**Verdict:** 🟠 Orange (one narrow gap; everything else 🟡 Yellow)
**Audited:** 2026-12-18
**Related ticket(s):** design handoff `design/design_handoff_the99_set_release/` (R1–R18, T1–T6, G1–G8; approved by Hugh 2026-12-18, Q2/Q3 as drawn)
**Plan PR target:** TBD (`docs/superpowers/plans/` per the fwd stack)

## Summary

The handoff can be built on today's main. It draws Release day and Day 14 at 390 and 1300, the Home card, Settings, the
push, the buy links, the preview bar and the takeover. Its pieces are shipped components that still exist under the
names it gives (DeckBox, WishlistBoxBand, SetCell, PreconTile, HomeSectionHead, SegmentedSwitch, StoreDoor,
ExternalLink, ArtLayer, `requireAdmin`). The feed kind follows the `lore` kind that merged today (#3947, migration 0307)
almost line for line.

One thing is not drawn. The preview bar offers an **Announced** stage, but no screen shows what the release page (or the
preview of it) looks like before the street date (Gap 1). That gap stops only the Announced stage and the R15 door. All
backend work (record, feed kind, push, flag, migration 0308, seen-state column) can start now. For Release day and Day 14,
the plan PR can record the clarifications below as decisions. Twenty-nine clarifications follow. Most come from drift:
the boards and `proposal.diff` were made on `ea1d35e6`, 17 commits back, before Lore. Others come from rules the handoff
names as "shipped" that work differently in the code (the release-day colour rule, the set page's `?deck=` filter).

## Parts

| Part | Verdict | Notes |
| --- | --- | --- |
| Backend: release record, feed kind `release` + push, `RELEASE_ENABLED`, migration 0308 | 🟡 | C1–C6. The lore kind is the template. The migration needs three checks changed plus the seen column, not just the one G2 names. |
| Backend: preview route `/release/{code}/preview` | 🟠 / 🟡 | Release day and Day 14 stages are 🟡 (C7). The Announced stage is Gap 1. |
| Release page `/release/{code}` | 🟡 | C8–C19. The release-day fit rule is new code, the set-page "N more" link needs a release-day rule, and EDHREC rank isn't stored. |
| Home card + What's new row + Settings + push | 🟡 | C20–C22. The lead rule only leads *unseen* items, so "7 days in the lead slot" needs a rule change. |
| Buy links (precon page + release page) | 🟡 | C23–C24. The sealed URLs are unverified drafts (G8). Precon pages have no StoreProvider. |
| E look + takeover | 🟡 | C25–C29. App-wide mount in Shell, seen state in a new `user_prefs` column, G7 overrides some prototype layers. |
| R15 "Decklists are out ›" door (Announced stage) | 🟠 | Gap 1. |

## Per-dimension findings

### 🗺️ Scope clarity

- [✅] The boundary is clear: one signed-in page per main set with Commander decks, doors, push, takeover, buy links, preview. Non-goals are stated: no public release page (L12 "later"), no admin editor (R18), no affiliate tags (R14).
- [✅] Open questions are logged and closed: Q1 settled in R2, Q2 and Q3 approved as drawn.
- [🟠] The **Announced** stage is named twice (R15, R17's stage switch) but is never scoped as a page: no board shows it. See Gap 1.
- [🟡] R2 says "an admin can override" the headliner, while R18 says there is no admin editor. These agree if an override means a PR that edits the record (C1).

### 🎭 State coverage

- [✅] Release day and Day 14 are drawn at 390 and 1300 (`art/sr-day0-*`, `sr-day14-*`). Home at both widths, Settings at both, the preview bar at both, the takeover at 390 per set and 1300 at rest, buy lines at both.
- [✅] Empty states are covered by the handoff's own rule: a block with nothing for this reader is not drawn (R8 Friends; the sketch's page comment). A deck with no EDHREC picks drops out (R4). A precon with no art gets the shipped plate (R6). A reader with no fitting deck gets the push without the deck clause, and the hero line has a no-decks form in `releaseCopy.heroLine`.
- [🟡] **Signed out:** R1 sends signed-out readers to "the public set page", but no such page exists. The set page is `src/app/collection/(list)/sets/[code]/page.tsx` and calls `requireUserId`, and there is no `/sets/{code}` route. See C8.
- [🟡] Loading and error states are not drawn. The app's patterns cover them: route `loading.tsx` and `error.tsx`, and the set page's cached fits read that is left out when it fails (C10).
- [🟡] Before the street date, an unknown code, or a reader with the flag off: not drawn. Resolved as a 404 (C9), apart from the Announced stage (Gap 1).
- [🟡] The What's new **Release row** (after the 7-day lead, and an R1 door) is not drawn. It follows the shipped new-set row (C20).
- [🟡] The set page's *See the release* line (an R1 door) is not drawn. It follows the set page's mono store line (C19).

### 🔌 Data contract

- [🟡] **Release record (G1, R18):** a typed data file, the same pattern as `src/lib/lore/arcs.ts`. Nothing in the DB holds a headliner or story URL. No admin editor is needed (C1).
- [🟡] **Feed kind (G2):** a catalog kind can be read from code-held data. `loreBranch` in `src/lib/feed/read.ts` already binds `LORE_ARCS` as one `text[]` parameter. Push goes through `src/lib/push/catalog.ts` / `catalog-rule.ts` without new machinery (C2).
- [🟡] **"9am local" push:** quiet hours are per device, 21:00–09:00 (`src/lib/push/hold.ts`). The item's moment decides when the push leaves. A single instant can't be 9am everywhere, so the plan picks one (C2).
- [🟡] **Lead for 7 days:** `leadStory` in `src/lib/feed/kinds.ts` leads only *unseen* items (or open asks). Once Home is seen, a release would drop out of the lead the same day (C4).
- [🟡] **Release-day fit (R3):** the handoff calls it "the shipped new-in rule", but `src/lib/decks/new-in.ts`, `src/lib/sets/deck-fits.ts` and `src/lib/feed/new-set-fits.ts` all match on EDHREC's `newcards` / commander pages. A colour-only rule doesn't exist yet. **EDHREC rank is not stored** anywhere (no `edhrec_rank` on `cards`), so "EDHREC rank then price" (Q2) needs a column or reduces to price (C11).
- [🟡] **"N more in the set ›"** links to `/collection/sets/{code}?deck=…`. That filter (`src/lib/sets/filters.ts`, `deck-fits.ts`) is EDHREC-based, so on release day it shows nothing for the deck (C12).
- [✅] The Day 14 EDHREC picks have a read: `src/lib/feed/new-set-fits.ts` (cached `edhrec_cache`, `newcards` order). Consider's *New in {set}* shelf ships (`new-in.ts`, `?tab=consider` still opens it via `src/lib/decks/builder-view.ts`).
- [✅] New commanders: a commander-eligibility rule exists (`src/lib/decks/commander-picker.ts`). Guided build accepts `/decks/new?commander=`. "1–2 credits" is already shipped copy (`src/lib/copy/decks-builder.ts` `askNewSetCost`).
- [✅] Precons: `twin_of` already folds Premium editions into one tile. Owned counts come on `PreconRow`.
- [✅] Lore: the `into-nauctis` arc exists in `src/lib/lore/arcs.ts` (starts 2027-02-15). Pieces come from `lore_pieces`, behind `LORE_ENABLED`.
- [🟡] Friends' spares link: the route is `/friends/{publicId}/spares` (a tab segment), not the sketch's `?tab=spares` (C18).
- [🟡] Store sealed URLs are drafts (G8): unverified (C23).

### 🧱 Codebase fit

- [✅] The page is built entirely from shipped components (listed in the summary). `CARD_GRID_TRACKS` lives in `src/components/ui/card-grid.ts` (the sketch imports it correctly).
- [✅] The admin gate pattern exists: `requireAdmin()` and `adminMetadata()` in `src/lib/admin/access.ts` (404 to everyone else), as used by `src/app/preview/landing/page.tsx`.
- [✅] The flag pattern exists: `src/lib/flags/registry.ts`, `flags.ts`, the per-feature `flag.ts`, and the `flag_overrides_switch_check`.
- [🟡] The E look and takeover use per-set colours (`prototype/fx.css`, `fx.js`) that are not theme tokens. G6 makes them part of each release's theme. They stay scoped to the set's layers, and the app chrome keeps tokens (C25).
- [🟡] The prototype breaks G7 in places: `fx.css` `.fx-rift` uses `filter: blur`, `.fx-sheen` uses `mix-blend-mode: screen`, and `fx.js:275` animates `filter: blur` on cards. G7 governs (C25).
- [🟡] The sketch's `BuyPrecon` set name is `view.name.split(":")[0]`. That gives "Marvel" for *Marvel: Darkhold Destiny*. Use a record field instead (C24).
- [🟡] Copy: the takeover board's kicker reads *RELEASE · OUT TODAY*, but the copy table has *Out now*. Fixture words (*four*, *Into Nauctis*) are hard-coded in the sketch's `releaseCopy` (G3). All of this goes to `/copy-review`, not Design.

### ♿ Cross-cutting

- [🟡] Accessibility: the takeover is a full-screen modal. It needs a dialog role, a focus target, an inert background (`src/components/shell/covered-layer.ts`, `src/lib/a11y/inert-exempt`), Esc, and focus return. None of this is spelled out, but T2/T3 imply it (C28). Hero and fan cards are decorative (`aria-hidden`, as sketched), and the set name is the heading.
- [✅] Reduced motion is ruled: E draws the still frame and the takeover opens settled (R12, T5). The repo enforces reduced-motion blocks in `src/app/globals.css` with `motion-tokens.test.ts` (C26).
- [✅] Performance is ruled: compositor-only motion, measured at 4× throttle (G7). Loops should pause offscreen and in hidden tabs (C25).
- [🟡] Analytics: G4 names four events. `src/lib/analytics/engagement-events.ts` forbids free `string` properties, so the release code and the dismiss source are closed sets (C29).
- [🟡] Caching: "cached per reader for the fits block only" (G4) matches the set page's `cacheForUser(userId, ["set-deck-fits-1", code], …)` pattern (C10).

### ⏰ Drift from reality

- [🟡] `proposal.diff` targets `ea1d35e6`. It is 17 commits behind and predates Lore (#3946, #3947). Since then, `FEED_KINDS`, `CATALOG_KINDS`, `DEFAULT_ON_KINDS`, `LEAD_PRIORITY` and `PUSH_OUTBOX_KINDS` all gained `lore`. `lead-story.tsx`'s dismiss now passes `rollup?.keys`. Settings has a *Card of the week* row that the Settings board doesn't show. Rebase the sketch; nothing it uses has been removed.
- [🟡] R1 names `/sets/{code}`. The set page is `/collection/sets/{code}`, and it is signed-in only (C8, C12).
- [✅] The other named files and components exist as named (checked: `open-precon-view.tsx`, `lead-story.tsx`, `set-cell.tsx`, `stores/links.ts`, `copy/store.ts`, `copy/feed.ts`, `feed/home.ts`, `feed/kinds.ts`, `store-door.tsx`, `store-provider.tsx`, `segmented-switch.tsx`).
- [✅] The latest migration is `drizzle/0307_lore_feed.sql`, so the next is **0308**.

### 📝 Decision log

- [✅] The calls are numbered and locked (R1–R18, T1–T6). The approval is recorded (Hugh 2026-12-18). R16 and R17 are attributed to Hugh. Q2 and Q3 are closed as drawn.
- [✅] Tentative items are marked: G5 fixture numbers, G8 draft URLs, *Into Nauctis* as a stand-in title, prices as stand-ins.

## Gaps requiring a Design round-trip (Orange/Red only)

- **Gap 1: RESOLVED 2026-12-19 by the addendum (README, A1–A4, board `Announced.dc.html`): option (b).** Was: *The Announced stage is not drawn.* R17's stage switch offers *Announced · Release day · Day 14* and says the page under the bar "is the reader's page for the chosen stage". R15 describes the Announced stage only as a door (*Decklists are out ›* to the early lists), and R1's doors all open on release day. No board shows what `/release/{code}` is before the street date, for a reader or in the preview. **Question for Design:** before release, (a) do readers have a release page at all (hero with a countdown kicker, the early-list precons, the story link, no fits), or is it 404 with the arrivals banner as the only door? And (b) what does the preview's Announced stage draw: that page, or the shipped Announced precons group and arrivals banner line with *Decklists are out ›*? If Design answers (b) with "no reader page; the preview shows the door", this becomes a one-line addendum. Until then the plan builds Release day and Day 14, and the switch's Announced segment waits.

## Eng-side clarifications (Yellow only)

**Backend: record, kind, push, flag, migration**

- **C1. Release record.** New `src/lib/releases/records.ts`, typed and reviewed like `src/lib/lore/arcs.ts`. One entry per release: `code` (main, lowercase `nau`), `codes` (`["nau","nac"]`), `streetDate` (`YYYY-MM-DD`), `edhrecOn` (`streetDate`+14), `headliner` (oracle id; an R2 override is a PR), `faces` (two oracle ids, admin-swappable by PR), `storyUrl`, `loreArcId` (tested to exist in `LORE_ARCS`), `theme` (C25), and `decksName` for the buy line (C24). With no headliner, the most expensive new mythic is used (R2). A test checks codes are lowercase and unique and dates are valid.
- **C2. Feed kind `release`.** A catalog kind read from the record at read time, using a new branch in `catalogBranch` (`src/lib/feed/read.ts`) that binds the records as parameters the way `loreBranch` does. Key `release:<code>`, `data` carries the three hero cards and the name, and the item is listed once the street date is reached. **Moment = street date 07:00 UTC.** With the device hold (`src/lib/push/hold.ts`), that sends at 09:00 local on release day in every zone from UTC−10 to UTC+2. Zones further east get it at the moment itself (afternoon local), still outside quiet hours. This also matches Home's *6h ago*. Push: add a `release` entry to `PREFIX` in `src/lib/push/catalog-rule.ts`; the flush (`catalog.ts`) needs no change.
- **C3. Stands in for new-set / new-precon.** When `release` is available to the reader (`RELEASE_ENABLED`), the `new-set` and `new-precon` branches leave out the record's codes, for both feed and push, whatever the reader's Releases tick. Home's new-set fits row (`new-set-fits.ts`) goes too. With the flag off, nothing changes.
- **C4. Lead rule.** Add `release` to `LEAD_PRIORITY` after `spare-request` and `trade`, as G2 says (R9's "every kind but a trade" also yields to an open spare ask, which already outranks trade). A release leads for 7 days from its moment **seen or not**, until dismissed. Extend `leadStory`'s seen-or-not path (today only for `answerable`) to cover a release in its window. If two releases overlap, the newest leads. After 7 days it is an ordinary row until `FEED_WINDOW_DAYS`.
- **C5. Migration 0308** (`drizzle/0308_release.sql` + snapshot + journal, `src/db/schema.ts` checks):
  - (a) `push_outbox_kind_check` gets `'release'`. Append it after `'lore'` in `PUSH_OUTBOX_KINDS`, keeping the constraint's generated order. `FEED_KINDS` puts it first for Settings.
  - (b) `feed_dismissals_key_check` gets `release:.+`. G2 misses this; without it, ✕ on the Home card fails the check.
  - (c) `flag_overrides_switch_check` gets `RELEASE_ENABLED`.
  - (d) A new `user_prefs.releases_seen text[] not null default '{}'` column for the takeover (C28).
- **C6. `RELEASE_ENABLED`.** `src/lib/releases/flag.ts` (exactly `'true'`). Registered in `src/lib/flags/registry.ts` as a **feature** switch, so staging testers can get a per-account override. Unlike `LORE_ENABLED`, every surface is signed in. Add it to `SWITCH_FLAGS`, a `feedKindAvailable` case in `src/lib/feed/flag.ts`, and update the flag tests (`registry.test.ts`, `flags-list.test.tsx`).
- **C7. Preview route.** `src/app/release/[code]/preview/page.tsx`. Call `requireAdmin()` first: everyone else, signed out included, gets the app's 404. Use `adminMetadata` with noindex. Don't add it to `isPublic` in `src/proxy.ts`; it sits with the signed-in paths like `/admin`. It works for any code in the record, whatever `RELEASE_ENABLED` and the date say.
  - **Stage and date** are pinned by search params `?stage=day0|day14` (later `announced`, Gap 1). They map to `asOf = streetDate` or `streetDate+14`, and every loader takes that `now`, so the bar's switch is a navigation, not client state.
  - It reads the admin's own decks and collection. It never writes: no seen stamp, no dismissal, no analytics capture.
  - *Play the takeover* mounts the takeover component locally, without touching `releases_seen`.
  - Day 14 before EDHREC has the set shows what the cache really holds (likely no deck boxes). That is the true state, not a fault.

**Release page**

- **C8. Signed out.** No public set page exists. `/release/{code}` stays a protected path, so a signed-out visitor gets the app's sign-in with a return to the page (proxy `auth.protect()`), like every signed-in page. The public release page stays "later" (L12).
- **C9. Not out yet / unknown / flag off.** `notFound()` for a code missing from the record, a reader with `RELEASE_ENABLED` off, or a date before `streetDate`. The pre-release reader page is pending Gap 1.
- **C10. Loading, error, empty, cache.**
  - Loading: `src/app/release/[code]/loading.tsx`, following `src/app/decks/precons/(list)/loading.tsx`.
  - Errors: the app's `error.tsx`.
  - The For-your-decks read is cached per reader with `cacheForUser` under the reader tag (set page pattern, `src/app/collection/(list)/sets/[code]/page.tsx` lines 57–65). On failure, `captureServerError` and the block is left out.
  - Empty blocks are left out (sketch rule). No commanders revealed: block omitted. No decks: hero line without the clause.
- **C11. Release-day fit rule.** New code in `src/lib/releases/fits.ts`: cards of `codes` (not basics, with an image) whose colour identity ⊆ the deck's (commander + partner), not already in the deck. Decks in Last played order (`lastPlayedAt`). Show 6 cells at desktop and 3 on phone (Q3), then the remainder. Ranking (Q2 as drawn): add `cards.edhrec_rank int null` from Scryfall bulk in 0308 and order by `edhrec_rank nulls last`, then the reader's-store price. In week one that is almost always price.
- **C12. "N more in the set ›" on release day.** `?deck=` on the set page filters by EDHREC fits (`src/lib/sets/deck-fits.ts`), which are empty on day 0. Have `loadSetDeckFits` use C11's colour rule for a release's codes while the release is before `edhrecOn`, so the link lands on the same cards. Link to the main code's set page. NAC cards stay on its own set page, and the "more" count is the main code's.
- **C13. Day 14 switch.** By date, `asOf >= edhrecOn` from the record. Then each deck shows `new-set-fits.ts`' `newcards` picks in EDHREC order, and a deck with none drops out (R4). *Build around ›* appears the same day.
- **C14. New commanders.** Eligibility from `src/lib/decks/commander-picker.ts`'s rule, across both codes, with price. *Build around ›* → `/decks/new?commander=<oracleId>` (guided offer). The cost reuses the shipped "1–2 credits" string.
- **C15. Precons.** `PreconRow`s for the record's codes with `twin_of` null. The *you own N of 100* line and the no-art plate are shipped.
- **C16. Story.** The `storyUrl` link from day 0, as an external link. Lore pieces appear only with `LORE_ENABLED`, from `lore_pieces` for `loreArcId`, linking to `/lore/{slug}`. The arc name comes from `LORE_ARCS`, never copy (G3). The next date comes from `src/lib/lore/schedule.ts`.
- **C17. Your set.** Owned/of for the main code, the same count and the same checklist the link opens (`/collection/sets/{code}`).
- **C18. Friends.** *Trade ›* → `/friends/{publicId}/spares`, the shipped spares tab with its trade sheet (`src/components/social/friend-spares-tab.tsx`), not the sketch's `?tab=spares`.
- **C19. SetCell `showcase` and the set-page door.** Add the prop as sketched (`src/components/sets/set-cell.tsx`); only the release page passes it (R16). The set page's *See the release ›* line, shown while a release exists for the code and the reader has the flag, sits as a mono line under the set head, following the page's store line.

**Home card, Settings, push**

- **C20. Home and What's new.** Branch in `src/components/home/lead-story.tsx` to `ReleaseLead` (rebase: keep `rollup?.keys` in dismiss). After the lead window, What's new draws the shipped new-set row (`src/components/feed/feed-item.tsx`) with kicker *Release*, linking to `/release/{code}`. Add `tease` and `quietName` entries in `src/lib/copy/feed.ts`.
- **C21. Settings.** *Releases* first (`FEED_KINDS` order). *Card of the week* stays the last row, although the board predates it. Default on for in-app and push: `DEFAULT_ON_KINDS` drives both (`src/lib/push/kind-gate.ts`), so no separate push default is needed.
- **C22. Push message.** A `release` branch in `src/lib/push/message.ts` and `to-push-item.ts`. The deck count is C11's count for that reader, computed when the message is built. With zero decks, the no-deck body. The precon count comes from the record's codes (G3). It lands on `/release/{code}`.

**Buy links**

- **C23. Sealed URLs (G8).** Check each `storeProductUrl` draft (Mana Pool `/sealed?q=`, TCGplayer Sealed Products, Card Kingdom `mtg_sealed`) from a network that reaches them, for a new deck and a five-year-old deck, before merge. If one doesn't hold, that store falls back to its name search (`storeCardUrl`'s URL). Record the dates in `src/lib/stores/links.ts` as its header does.
- **C24. StoreProvider and the query.**
  - `src/app/decks/precons/[fileName]/page.tsx` has no `StoreProvider` today. Without one, `BuyPrecon` always says Mana Pool and never draws *Change store*. Wrap it, and the release page, with `storeOf` and `canChange` from `STORE_PREFERENCE_ENABLED`, as `src/app/decks/page.tsx` does.
  - The deck query is the precon name. The release line uses the record's `decksName`, not `name.split(":")`. There is no line on early lists (sketch `!early`).
  - Add `precon` to `SHOPPING_LINKOUT_VIA` and capture `shopping_linkout`.

**E look and takeover**

- **C25. Themes.** Port `prototype/fx.js` themes to `src/lib/releases/themes.ts` plus scoped CSS, one theme id per record. With no theme, a plain border light is used (G6). The set colours are scoped custom properties on the release layers only; kicker, text, CTA and ✕ keep theme tokens.
  - G7 wins over the prototype: drop the moving `blur` and `mix-blend-mode` layers (`.fx-rift`, `.fx-sheen`, `fx.js:275`) or make them static.
  - Loops pause when offscreen (IntersectionObserver) and in a hidden tab.
  - Fades and the D→E handoff use `--motion-*` tokens where one fits. Any new duration is added as a token and pinned in `src/app/motion-tokens.test.ts`.
- **C26. Reduced motion.** Gate all E/D animation under `@media (prefers-reduced-motion: no-preference)` (globals pattern), plus a `matchMedia` check in the takeover. Reduced: the still E frame, and the takeover opens settled (T5). Add a test.
- **C27. No card-deal Moment.** Drop the sketch hero's `reveal` pile/deal states (R12 replaces R1's card-deal Moment). The takeover is not registered in `src/lib/moments/registry.ts`.
- **C28. Takeover mount and seen state.**
  - **Mount:** a `ReleaseTakeoverHost` in `src/components/shell/shell.tsx` beside `SeatNoticeHost`, so it covers every signed-in page. It needs the reader's flag, an unseen release whose street date is today in the browser's local date (T1 literally: release day only; Home's card covers later days), and the Releases in-app kind on. It doesn't open on sign-in/SSO/join, on `/release/*/preview`, or in the first-run locked state.
  - **Seen state:** stored in `user_prefs.releases_seen` (C5d), written when the takeover **opens** (one server action), append-only and written only when it adds (copy `spendMomentWrite` in `src/lib/moments/spent.ts`, because of the `user_data_touch` trigger). So "once per reader per release, any device" holds even if the reader closes the app mid-animation.
  - **Dialog:** `role="dialog"` `aria-modal`, focus to *See the release*, background inert, Esc and ✕ close and return focus. The overlay sits over the page already loaded, so the reader "lands where they were going" (T3).
  - No Moment bubble on that visit.
- **C29. Analytics.** Add to `EngagementEvents` with closed property sets:
  - `release_viewed {code, stage: day0|day14}`
  - `release_deck_open {fit: colours|edhrec}`
  - `release_build_around`
  - `release_dismissed {from: home|takeover}`

  `code` is an `as const` list built from the record. The preview route captures nothing.

## Decisions inherited

- Hugh approved on 2026-12-18. R16 (full art on the release page only; the set page and checklist keep the dim) and R17 (admin preview route on staging and production, working with `RELEASE_ENABLED` off, the takeover replay not touching seen state) are his.
- Q2: EDHREC rank, then price, inside the deck's colours. Q3: 3 cells per deck on phone, 6 on desktop, then *N more in the set ›*.
- R18: records live in code, are changed by PR, and have no admin editor this round.
- G7: compositor-only motion. T1–T6 takeover rules. T6: Nauctis is wash only.
- R14: no affiliate tags, and every precon page (old or new) gets the buy line.
- R10/G2: Releases is default on (in-app and push) and stands in for that set's new-set and new-precon items and pushes.
- Wording is not a Design question. The copy table, the *OUT TODAY*/*Out now* kicker mismatch and the fixture words go to `/copy-review`.
