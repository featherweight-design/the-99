# Card of the week (Lore): design handoff

Approved by Hugh on 2026-12-18 (R4, "this LGTM"). Canvas: https://claude.ai/artifact/CCisWVNV3SrkaSmRTWwpNz (boards Main, Home, Piece, Lore, Card, Year, Admin). Each board is also in this folder as a `.dc.html` file: open it from disk.

A free weekly piece about one card, its artist and the story behind it. A person writes it in their own words from Wizards' published Magic Story, and it links back to Wizards. It started as a spike from a player asking where Magic's story lives (doc: https://claude.ai/artifact/XW3AnLAAEoDhMVeseWS9Lo).

## Calls

### Picking (Main)

- **P1. Arcs.** Weeks come in arcs of 4 to 6 weeks, each with one thread. Week 1 lists the whole arc. Later weeks show only their college or theme and their date until they publish.
- **P2. Kinds of arc.** There are four kinds:
  - *Set story*: a new set's legends in story order, timed to Wizards' story.
  - *Artist*: one artist across the years.
  - *Character*: one character through their printings, then and now.
  - *Theme*: for example, dragons across the planes.
- **P3. Commander first.** Picks are legends a deck can be led by, then staples. A piece ties back to the reader: "You own N", in which deck, and how many cards they hold by this artist.
- **P4. Wizards is the source, by name and by link.**
  - A story arc runs only on a story Wizards has published.
  - Every claim traces to a page in the piece's *The full story, from Wizards* box.
  - Universes Beyond sets get no story arcs. Their cards can still appear in an artist arc.
- **P5. Written by a person, never a model.** (R2)
  - A writer retells the story in their own words and gets a byline: *By {writer}* under the hook, and again in the foot line. "Robin Hale" is a stand-in name.
  - An admin pastes, previews and schedules the piece on Admin › Lore.
  - Wizards' story text is never reposted. The only quotes allowed are the card's own flavor text and a credited, linked line or two.
  - Podcasts and videos play only through Wizards' own players.
- **P6. Every Monday, in the reader's morning.** Free to read, whether signed in or out, and never behind credits. This follows the Fan Content Policy, Scryfall's no-paywall rule and launch ruling L6.

### Home and Settings (Home, Lore)

- **H1.** A new What's new kind, `lore`, named *Card of the week*. The shipped feed row and `LeadStory` draw it: the card at card size, kicker, title, hook and *Read the story ›*. There is no new Home block.
- **H2.** On a quiet day it leads Home. On a busy day it is a row in What's new. It is last in `LEAD_PRIORITY`.
- **H3.** The ✕ hides this week's item, the same as on every feed item.
- **S1.** Settings › Notifications gets a *Card of the week* row (`NewsSection`).
  - In app is on by default (`DEFAULT_ON_KINDS`). Push is the reader's choice.
  - Turned off, there is no Home item and no push. The pages stay reachable from the card page.

### The piece (Piece)

- **A1. `/lore/[slug]`, one public page per week.** Signed out, the page drops the *You own* and artist-count lines.
- **A2. Top to bottom:**
  - kicker (*Card of the week · Week N of M*);
  - title and hook;
  - *By {writer} · date · read time*;
  - wide art with *Art by* under it;
  - the story, with the card's flavor text as the pull quote (sans italic);
  - *The art* (the artist, then-and-now printings);
  - *The full story, from Wizards*;
  - the arc strip;
  - the foot line.
- **A3. The card at card size.**
  - Desktop (from 1000px): a right column with the card, set and number, *You own*, *Open the card* and *The artist*.
  - Phone: the card beside its name before the story, and *The artist* after *The art*.
- **A4. Wizards box.** One row per page, with author and date, each *Read on Wizards ↗* or *Listen ↗* (`LinkOutLabel`). The Fan Content notice ends the page as it does everywhere.

### Lore index (Lore)

- **L1. `/lore`, every week so far, newest arc first.**
  - This week is drawn large, followed by the arc strip and *How we pick*.
  - There is no nav tab. Readers reach it from the piece, the Home item and the card page.

### Card page (Card)

- **C1.** On the public card page, under the rules text:
  - the printing's flavor text in italics;
  - *Art by {artist}*, which opens card search for that artist;
  - a *The story* box, with the Card of the week piece when there is one, and the set's story on Wizards.
- **C2. Data.**
  - New catalog columns on printings: flavor text, artist, artist ids, and Scryfall's `story_spotlight` flag. All four are already in the Scryfall bulk file.
  - Story links: the What's new sitemap reader (`src/lib/announcements/sitemap.ts`) also records Magic Story posts, keeping only title, link and date, never the text. An admin matches them to sets.

### Year (Year, R2 to R4)

- **Y0. Launch with Nauctis on Monday, Feb 15 2027.**
  - The writer starts about a month into 2027 and needs weeks 1 and 2 written before launch.
  - Before that, Release 1 ships in early January: the card lines (C1, C2), with no writer needed.
  - Release 2 ships in late January: `/lore`, Admin › Lore and the feed kind, behind a flag.
- **Y1. Set story arcs follow the in-universe sets.** Nauctis (Feb 5), Kamigawa: Titanbreach (Jun 4) and Zhalfir (Oct 1). The 2027 dates come from a fan calendar (Draftsim), not Wizards.
- **Y2. Artist, character and theme arcs fill the gaps.** Two of them are picked from The 99's own data.
- **Y3. A week off between arcs and over the holidays.** That comes to about 39 pieces from February to December.

## Open questions (as drawn, with recommendations)

- **Q1. Names.** *Card of the week* for the item and *Lore* for the pages. Recommendation: keep both.
- **Q2. Push.** Recommendation: in app on by default; push is the reader's choice.
- **Q3. Pace.** Recommendation: weekly, with a week off between arcs.
- **Q4. Upcoming weeks.** Recommendation: name them by college or theme only.
- **Q5. Next round.** The in-app card details lines and a *Read the story* row on set pages, as one addendum. These are **not drawn here**.

## Addendum: Admin › Lore (board Admin)

Approved by Hugh on 2026-12-18 ("This LGTM"). Board `Admin.dc.html`, frames `art/la-*`, rendered from main 048d2b71 with `admin-proposal.diff` applied. It follows the shipped Groups list (`groups-list.tsx`) and group editor (`group-editor.tsx`). In the mock, today is Wed Apr 7, 2027, during Back to Strixhaven. Titles, Robin Hale, the story text and the three story posts are stand-ins.

### The list (`/admin/lore`)

- **M1.** A *Lore* tab goes last in `ADMIN_TABS`, after Feedback. It uses the same head as every admin page, with its own sub line.
- **M2. Coming up, by Monday.** The next five Mondays are drawn as rows. Each row is one of three things:
  - a piece: title, state tag, then arc · week · card · writer, plus the word count on a draft;
  - an empty week an arc plans: *Nothing yet*, with *Write it*;
  - a week off between arcs.

  A `--warning` line at the top of the page names the first Monday that has nothing scheduled.
- **M3. Out, Arcs and Wizards story posts.**
  - *Out* lists the last three pieces that went out, each with Edit, then *Show all*.
  - *Arcs* lists rows of name, kind tag, dates and how many are out.
  - *Wizards story posts* lists new Magic Story posts that the What's new sitemap reader found: title, date and link, never the text. Each post has a native set picker, prefilled when the title names a set. Matching a post to a set is what puts the set's story on its cards (C2).
  - On a phone everything stacks. From 1100px, Arcs and the posts sit in a right column.

### The editor (`/admin/lore/[id]`, `/admin/lore/new`)

- **M4.** On this page the head switches to the piece, the same way a group's page does. The title is the piece's title, the sub is *arc · Week n of m · Mon {date}*, and the back link is *‹ Lore*. A `SegmentedSwitch` (tabs, compact) switches between *Write* and *Preview*. Preview draws the real reader page (`LorePieceView`).
- **M5. Fields, top to bottom:**
  - Arc and Week, as selects. The Monday follows from them and goes out at 8 AM Central.
  - Card: the printing whose art leads the piece. *Change* opens card search.
  - Title, up to 70 characters.
  - Hook.
  - Writer, which is the byline.
  - Story: a plain text box where a blank line starts a paragraph. The word count and read time sit above it.
  - The art.
  - Wizards sources: Read or Listen rows, added with *Add from story posts* or *Add a link*.
- **M6. Before it goes out.** A checklist of six: title, hook, card, story, writer, and at least one Wizards source. *Schedule* stays unavailable (native `disabled`, dimmed to 0.5, with a reason line under it) until all six are done and nothing is unsaved.
- **M7. Saving** works like the group editor's pending bar: *Not saved*, with Undo and *Save draft*, or *Save* once the piece is out. Both are Waits presses: the busy edge shows, and errors appear in the bar.
- **M8. The Schedule box, by state:**
  - Draft: *Schedule for Mon {date}*.
  - Scheduled: a line saying it goes out by itself at that time, and *Unschedule*.
  - Out: a line saying a save changes the piece for readers straight away.

  Only a draft can be deleted. *Delete draft* is danger text at the foot of the page.

### Questions answered (approved as recommended)

- **Q6.** Only admins schedule. The writer sends the text, and an admin pastes it in. There are no writer accounts.
- **Q7.** No hard limit on story length. The word count is shown, and the range is agreed with the writer.
- **Q8.** One send time for everyone: Mondays, 8 AM Central.

## Addendum: Lore boost (board Boost, 2026-12-19)

Approved by Hugh on 2026-12-19 ("This LGTM"). Makes Card of the week the reason to come back after a release. Frames were rendered from main 3d2d2d1f with `boost-proposal.diff` applied, using the Nauctis release on release day (Feb 5) and day 14 (Feb 19, with week 1 out). Week 1's title, hook and card are stand-ins until Colin Griffith (the writer) sends the piece.

### The Monday push

- **P7.** The push is already on by default. Card of the week shipped as a default-on kind (`DEFAULT_ON_KINDS`, #3947), and that default covers both *In app* and *Push*, so nothing needs building. The Settings line now reads *Every Monday morning: a card, its artist and the story behind it.*
- **P8.** A piece goes up Monday at 8 AM Central (`LORE_HOUR`). Its push is delivered at **10 AM in the phone's own time zone**: Hugh picked that slot for Card of the week (and set release pushes) in the notification-timing audit on 2026-12-19. That slot logic is built by the notification-timing work in the push hold and plan code, not by this addendum.
- **P9.** The push message is the shipped one: *Card of the week: {title}*, the hook, and the card's picture. Pressing it opens the piece.
- **P10.** Push reaches only readers who have turned on a device. For everyone else, the release page's story line is the way in (B5).

### Release page (`/release/[code]`)

- **B1.** *The story* moves to second place: under the hero, above *For your decks*, at full width. *Your set* and *Friends* stay as a pair at the foot of the page.
- **B2.** The lead is the /lore index's *Latest* panel: accent edge, art on the left, kicker, title, a line, and one filled press. Before the arc's first Monday, it introduces the arc:
  - kicker: *Card of the week · from Monday, Feb 15*
  - title: *The story of Nauctis, every Monday*
  - line: the arc's line, then what each Monday holds
  - press: *Read the story so far on Wizards ↗* (the release record's `storyUrl`)
  - art: the release record's new story art printing (Q3)
- **B3.** From the first Monday, the lead is the newest piece that is out. The kicker reads *This week* (or *Latest*) *· {arc}, week n of m*, followed by the title, the hook, and the byline (*By {writer} · Art by … · {date} · n min read*). The press is *Read the story*, with *The full story on Wizards ↗* as a muted link beside it.
- **B4.** Under the lead sits the shipped `ArcStrip`. It shows every Monday with its date, and weeks that are out show their card and link to it.
- **B5.** One mono line under the press says how the next piece reaches the reader:
  - Push on: *Push is on, so the next piece comes to your phone on {Monday}.*
  - Push off, or no device: *Next piece {Monday} · Get it as a push*. *Get it as a push* uses the store door's underlined link look and goes to `/settings#settings-news`.
- **B6.** With Lore off, or for a release with no arc, the block is left out and the shipped Wizards row stays at the foot, as it is today.

### Home release card (`ReleaseLead`)

- **H4.** A teaser row sits under the card's line. It is drawn as the arc strip's week box: the story art, *The story · from Mon Feb 15*, *Into Nauctis: five Mondays of Card of the week.*, and ›. It goes to `/release/{code}#release-story`. The filled press stays *See the release*.
- **H5.** While the teaser shows, the card's line stops saying "and the story".
- **H6.** The teaser shows only while the arc's first Monday is still ahead and Lore is on. For Nauctis that covers the card's whole run (Feb 5 to 12).

### Questions answered (2026-12-19)

- **Q1.** Colin names each upcoming week with a theme before launch, the way Strixhaven's weeks name colleges. A week is never named after its card. Until then, the arc data's week labels stay *Week n*.
- **Q2.** Hugh answered "keep the hold" (no 8 AM Central push). The notification-timing audit then set the slot: 10 AM local (P8).
- **Q3.** Each release record gets one printing as its story art. For Nauctis this is Shimmering Citadel (nau 260). It does not reuse the headliner, because the hero already shows that card.

## Not drawn (non-goals for this handoff)

- **Admin › Lore** was not drawn in R4. It is now drawn in the addendum above.
- **In-app card details lines and the set-page story row.** These are Q5, the next round.
- **Browse by artist** as its own page. *Art by* opens the existing card search with an artist query.

## Files

- `*.dc.html`, `canvas.json`, `support.js`: the canvas boards. `support.js` is the generated runtime; never import it.
- `art/`: frames rendered from main 92558d45 with the proposal applied (`lw-*` from R1, `lw2-*` from R2 with the byline).
- `admin-proposal.diff`: the Admin › Lore components, copy and `AdminHead` change from the addendum. Like `proposal.diff`, it is a harness reference only.
- `Boost.dc.html`, `art/lb-*`, `boost-proposal.diff`, `scratch-gen/boost/`: the Lore boost addendum. `lb-base-*` frames show main as it is; `lb-prop-*` show it with the proposal. The diff is a harness reference only.
- `proposal.diff`: a reference implementation run in the render harness. It was not typechecked, linted or tested in the repo. The sample piece (`src/lib/lore/sample.ts`) is stand-in text.
- `scratch-gen/`: the render rig and board generator (see `HOW.md`).
