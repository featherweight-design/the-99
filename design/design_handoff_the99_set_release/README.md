# Set release: design handoff

Approved by Hugh on 2026-12-18 ("this LGTM", 4:02 PM CT) with one request, folded in as R17: a preview route to test each release on staging before it goes out. Canvas: https://claude.ai/artifact/Nt3ziRPSEQHnvQn4KGWk4t (boards Main, Release day, Day 14, Home, Reveal, Buy). Each board is also in this folder as a `.dc.html` file: open it from disk. The motion prototype is in `prototype/` (open `prototype/index.html`; live copy https://claude.ai/artifact/7aaUa7hDQMfJN3m9jskFHC). Concept doc with the seven decisions: https://claude.ai/artifact/5nQvsweiBrPuTQxKUAUAHv.

A splashy release for each main set with Commander decks: one signed-in page per release (`/release/{code}`) that gathers what fits your decks, the new commanders, the precons, the story, your set and friends' spares, opened from a Home card, a push, and a one-time release-day takeover. Nauctis (Feb 5, 2027) is first.

## The answer

**One release page per set, for signed-in readers, opened from a Home card on release day.** Fixture: *Nauctis: The Sunken Realm* (NAU + NAC as one release), out Thu Feb 5 2027, with the cards Scryfall has revealed as of Dec 18. The page stacks the app's own blocks under a hero: **For your decks** (the set page's DeckBox + card cells), **New commanders**, **The Commander decks** (precon tiles with *you own N of 100*), **The story**, **Your set**, **Friends**. Release day fits by colour; from about day 14 EDHREC's picks take over and new commanders gain *Build around*.

## Calls

- **R1.** **Route and door.** `/release/{code}` (signed in; the set page's `/sets/{code}` stays as is). Doors: Home's release card, What's new's Release item, the push, the set page's *See the release* line. Signed out: the public set page, no personal blocks (L12; public release page later).
- **R2.** **Hero and the three cards.** Kicker *RELEASE · OUT NOW*, set name in the display face, the line, the date, over the set's E look (R12). **Centre: the set's headliner**, the card Wizards names in its Collecting article (Nauctis: Abyssal Lotus) and Scryfall tags `is:headliner`; the tag can lag before release, and Universes Beyond sets can have several, so the release record holds the pick and an admin can override. **Sides: two precon face commanders** (the commander on each deck's box), admin-swappable. No headliner on file: the most expensive new mythic.
- **R3.** **For your decks, release day: In this deck’s colours.** The shipped new-in rule (new card, inside the deck's colour identity, not already in it), ranked by EDHREC rank then price. One DeckBox per deck with any, in Last played order, up to 6 cells at 1300 and 3 on phone, then *N more in the set ›* to the set page filtered to that deck. Caption: *EDHREC picks from about Feb 19*.
- **R4.** **For your decks, from day 14: EDHREC picks for {commander}.** Same box, EDHREC's new-cards list in its order; a deck with none drops out (4 decks → 3). *Open in Consider ›* on every box opens Consider's *New in {set}* shelf (shipped).
- **R5.** **New commanders.** Every new legend that can lead, release day on, with price. Day 0 line: *Build around them from about Feb 19, once their EDHREC pages are in.* From day 14 each gets *Build around ›* (guided build) with *1–2 credits* under it.
- **R6.** **The Commander decks.** The shipped PreconTile with *you own N of 100*; Premium editions are the same deck (one tile). Tiles without box art draw the shipped *no art on file* plate (3 of 4 here: Scryfall has no NAC deck art yet).
- **R7.** **The story.** *Read the story on Wizards ›* from day 0 (Magic Story, free). From the Lore launch (Feb 15) the current *Into Nauctis* piece and the next date sit under it (stand-in title).
- **R8.** **Your set and Friends.** *You own 14 of 271 · Open the checklist ›* (the set page's checklist). Friends with spares from the set: Colin 3, Peter 1, each with *Trade ›* into the shipped trade picker. No friends with spares: the block is not drawn.
- **R9.** **Home's release card.** The lead slot on release day for 7 days (Releases outranks every kind but a trade). Fan, kicker *RELEASE · 6h ago*, *Nauctis: The Sunken Realm is out*, one line, filled *See the release ›*, ✕ dismisses as any lead. Two releases overlapping: the newest owns it.
- **R10.** **Settings › Notifications: Releases** first, in-app and push on by default. *When a set with Commander decks comes out: its page, what fits your decks, one push.* New sets now reads *When any other set comes out.*; a release's push stands in for its new-set and new-precon pushes.
- **R11.** **One push, release morning** (9am local, quiet hours kept): *Nauctis: The Sunken Realm is out* · *New cards in the colours of 4 of your decks, and four Commander decks.* Opens the release page. Readers with no fitting deck get the push without the deck clause.
- **R12.** **E: the set's look (page + Home).** The hero and Home's release card wear the set's E: its ambient layer (Nauctis caustics, Darkhold red smoke + glyphs, Kamigawa neon rain, Zhalfir sun-dial + time rings) plus A's light running the border, and the three cards floating. Loops while on screen; reduced motion draws the still frame. Replaces R1's card-deal Moment.
- **R13.** **Release-day takeover, once per release.** The first app open on release day (any page) opens a full-screen D for the set (Nauctis: wash only, no swell). It never leaves by itself: *See the release ›* opens `/release/{code}`; ✕ or Esc lands where the reader was going. About 1.3s in, D settles into E's resting state in place. Reduced motion opens already settled. Seen state per reader per release, any device.
- **R14.** **Buy the precons.** *Buy the deck at {store} ↗ · Change store* under a precon page's meta line; *Buy the {set} decks at {store} ↗* under the release page's tiles. The reader's store (Settings › Store), its sealed product search by name, so plain and Premium editions both show. No affiliate tags. Every precon page, old or new: older decks still sell sealed.
- **R15.** **Decklists in the Announced stage.** Wizards posts a set's Commander decklists 2–4 weeks before release (Lorwyn Eclipsed Jan 6 for Jan 23, Strixhaven Apr 1 for Apr 24, Star Trek Oct 29 for Nov 13). The shipped *Commander decklists* kind and early list pages stay; once the post lands, the countdown door reads *Decklists are out ›* to the release's early lists.
- **R16.** **Full art on the release page.** Every card cell on the release page (For your decks, New commanders) shows its art at full strength, owned or not: seeing the new art is the fun of a release (Hugh 12-18). Missing keeps the set grid's other two carriers, the dashed edge and the price tag; only the 50% dim goes. The set page and its checklist keep the dim. SetCell `showcase` prop.
- **R17.** **Preview route (Hugh 12-18, approval).** `/release/{code}/preview`, admins only, on staging and production, from the moment a release record exists. A dashed *Preview · admins only* bar over the reader's page pins the stage (*Announced · Release day · Day 14*) and the as-of date; *Play the takeover* runs it again without touching anyone's seen state. Works with RELEASE_ENABLED off, so each 2027 release is checked before it goes out.
- **R18.** **Release records live in code.** Each release (set codes, street date, headliner, face commanders, story URL, theme, Lore arc) is one entry in a typed data file, changed by PR, like Lore's arcs. No admin editor this round; the preview route is how an entry is checked.

### Takeover rules (R13)

- **T1.** Once per release: the first app open on release day, whatever page. Not on later opens.
- **T2.** Never auto-dismisses. *See the release ›* opens the release page.
- **T3.** ✕ or Esc closes it and the reader lands where they were going.
- **T4.** D settles in place into E's resting state: no cut, one container fades.
- **T5.** Reduced motion: opens already settled, no D.
- **T6.** Nauctis: the wash only, no swell.

## Gaps for engineering

- **G1.** **Release record.** Admin-kept: set codes (main + Commander), release date, headliner card, story URL, Lore arc. Nothing in the catalog holds a headliner or a story link today.
- **G2.** **Feed kind `release`.** New catalog kind, default on (CATALOG_KINDS, DEFAULT_ON_KINDS, LEAD_PRIORITY after trade, PUSH_OUTBOX_KINDS + check-constraint migration). One item per release; it replaces that set's new-set and new-precon items and pushes.
- **G3.** **Counts in copy.** *Four decks* / *four Commander decks* and *Into Nauctis* are fixture words in the draft copy; the build counts precons and reads the arc name.
- **G4.** **Behind RELEASE_ENABLED.** Typed PostHog events (release_viewed, release_deck_open, release_build_around, release_dismissed). Page cached per reader for the fits block only.
- **G5.** **Fixture numbers are illustrative:** 271 cards, deck counts, owned counts. Three prices are stand-ins (Citadel, Serpent, Xeketh).
- **G6.** **Per-set theme.** Each release's E/D/takeover is a small theme (ambient, border colours, big moment) kept with the release record; four drawn for 2027 in the prototype. A set with no theme gets a plain border light.
- **G7.** **Build rule: compositor-only motion.** Border = a static conic layer rotating under a ring mask; ambient tiles drawn once and translated; no blend modes or blur on moving layers; the D→E handoff fades one container's opacity. Measured at 4× CPU throttle: rest frames 17–21ms.
- **G8.** **Store sealed URLs are drafts.** Mana Pool's sealed search path, TCGplayer's Sealed Products filter and Card Kingdom's sealed tab need checking from a network that reaches them (this rig can't).

## Open questions (approved with the recommendations)

- **Q1.** **Settled in R2:** the headliner rule in R2 (Wizards headliner, admin override) replaces the admin-only pick.
- **Q2.** **Release day fit ranking.** Drawn: EDHREC rank then price inside the deck's colours. EDHREC rank barely exists in week one; price alone may read better. Keep?
- **Q3.** **Card count after day 14.** The phone keeps 3 cells per deck either way. Enough, or 6 everywhere with a fold?

Q2 stands as drawn (EDHREC rank, then price). Q3 stands as drawn (3 cells per deck on phone, 6 on desktop, then *N more in the set ›*).

## Copy (new, for /copy-review)

| Key | Text |
| --- | --- |
| `releaseCopy.kicker / stage.out` | Release · Out now |
| `heroLine(271, 4)` | 271 new cards, and some in the colours of 4 of your decks. |
| `decks.colours / coloursWait` | In this deck’s colours · EDHREC picks from about Feb 19 |
| `decks.edhrec(c)` | EDHREC picks for Ashling |
| `commanders.wait` | Build around them from about Feb 19, once their EDHREC pages are in. |
| `commanders.build / cost` | Build around › · 1–2 credits |
| `home.title / press` | Nauctis: The Sunken Realm is out · See the release |
| `feed.news.kinds.release` | Releases · When a set with Commander decks comes out: its page, what fits your decks, one push. |
| `feed.news.kinds.newSet (changed)` | When any other set comes out. |
| `storeCopy.buyDeck / buyDecks` | Buy the deck at Mana Pool · Buy the Nauctis decks at Mana Pool |
| `release.takeover.cta` | See the release › |
| `release.announced.decklists` | Decklists are out › |
| `push.body(4)` | New cards in the colours of 4 of your decks, and four Commander decks. |

## Addendum R2: before the street date (approved by Hugh 2026-12-19)

This is board `Announced.dc.html`. It answers readiness Gap 1 with option (b): no reader page, and the door is what already ships.

R1 of this board drew Home's arrivals banner. Home no longer shows new sets or precons there (`src/app/page.tsx` passes `arrivals = null`; What's new carries them). R2 is drawn from the live surfaces. Hugh picked "Shipped items, no new UI".

- **A1.** No reader release page before the street date. `/release/{code}` stays a 404 until it. The Home card, the takeover and the push all start on release day, as built.
- **A2.** The door is what ships today, unchanged. It has two parts:
  - What's new's *Commander decklists* item, when Wizards posts the lists. Its *See the lists* opens the set on Precons.
  - Precons' Announced row, which already counts down (*in 18 days*).
  
  A release set gets no new UI.
- **A3.** R15's *Decklists are out ›* is dropped, along with its copy key `release.announced.decklists`. The decklists item is already that door.
- **A4.** Preview. *Announced* joins the stage switch, first. It pins the day 18 days before the street date, which is inside Wizards' 2–4 week decklist window. It draws what a reader sees that day:
  - The release's decklists item, when its post is stored.
  - Its Announced row.
  - Then the line *No release page yet. It opens on {date}.*
  
  This stage has no *Play the takeover*.

## Files

- `*.dc.html`, `canvas.json`, `support.js`, `art/`: the canvas boards, renderable from disk.
- `proposal.diff`: the proposal components the boards were rendered from, against main `ea1d35e6` (release page, hero, Home lead, preview bar, BuyPrecon, SetCell `showcase`, copy, feed kind sketch). A sketch, not a branch: fixture words (counts, *Into Nauctis*) are in copy, and the store sealed URLs are drafts (G8).
- `prototype/`: the E look, D moments and takeover for the four 2027 sets (`fx.css`, `fx.js` over rendered app pages). The build ports `fx.js`'s per-set themes under the compositor-only rule (G7).
- `scratch-gen/`: the board generator and render scripts (rig recipe in `HOW.md`).

