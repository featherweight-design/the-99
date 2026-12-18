# Card of the week (Lore): design handoff

Approved by Hugh on 2026-12-18 (R4, "this LGTM"). Canvas: https://claude.ai/artifact/CCisWVNV3SrkaSmRTWwpNz (boards Main, Home, Piece, Lore, Card, Year). Each board is also in this folder as a `.dc.html` file: open it from disk.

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

## Not drawn (non-goals for this handoff)

- **Admin › Lore.** It follows the existing admin pages (`src/app/admin/*`). It was named in P5 but not drawn.
- **In-app card details lines and the set-page story row.** These are Q5, the next round.
- **Browse by artist** as its own page. *Art by* opens the existing card search with an artist query.

## Files

- `*.dc.html`, `canvas.json`, `support.js`: the canvas boards. `support.js` is the generated runtime; never import it.
- `art/`: frames rendered from main 92558d45 with the proposal applied (`lw-*` from R1, `lw2-*` from R2 with the byline).
- `proposal.diff`: a reference implementation run in the render harness. It was not typechecked, linted or tested in the repo. The sample piece (`src/lib/lore/sample.ts`) is stand-in text.
- `scratch-gen/`: the render rig and board generator (see `HOW.md`).
