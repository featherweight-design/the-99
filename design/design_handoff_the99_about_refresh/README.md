# Handoff: About refresh (R1, copy and structure)

Approved by Hugh on 2026-12-18. Canvas: https://claude.ai/artifact/1KHAQZyujVmYRGGQLqAWmw (boards Main, Play, Changed).
The boards are copied here in `boards/`, with the frames in `art/`.

About keeps the shape the visual About build gave it (`design_handoff_the99_about_visual/`): one page per area, labels
pinned on captures, Good to know cards. This round adds a seventh page for the life tracker, folds the other features
that shipped since 2026-11-11 into the pages they live on, and fixes the labels that the UI has outgrown. Every frame
on the boards is the real app from main `92558d45`, rendered in Amonkhet. The final pictures still come from
`pnpm capture:about`.

## Hugh's answers

- **Q1:** keep Play alone on the index's last row. All seven tiles stay the same size, two across on a phone and
  three across on desktop.
- **Q2:** Play comes last, after Friends. `ABOUT_AREA_IDS` gains `"play"` at the end.

## The calls

- **A1. A seventh page, Play.** It has three sections and one Good to know (copy below). The index tile's picture is
  the table, the first capture of the page's first section.
- **A2. Everything else goes on the page it lives on.** Trades go on Friends, tokens and Export on Collection, the
  tracker card on Home, and the Maybeboard on Decks. Play is the only new page.
- **A3. Friends gets a second screen, "A friend's page".** The existing `friends/friends/friend` label moves to it.
- **A4. Collection's labels follow its head as it is now.** The "Upload a file" section is renamed "Update collection".
- **A5. Small fixes.** Shopping mentions trades, and the credits rule's diagram says "1–2 credits".
- **A6. Decks.** On the canvas this page was held until brackets (#3893) and the card ⋮ menu (#3895) were built. Both
  have since merged (#3905, #3906), so Decks can be reshot with everything else. See "Landed since the canvas" below.
- **A7. Announcements.** Every new label, and every label whose words change, gets the next About version as its
  `since`, so the New in the app banner announces it once. A label that only moves, or whose picture changes but
  whose words don't, keeps its `since`.

## Copy

### New area

`{ id: "play", name: "Play", line: "Track life at the table, then log the game to your deck." }`

### Play: section `table`, "The table" (screen: the tracker in a game)

Sub: "One phone or tablet in the middle of the table keeps everyone’s life, damage and counters."

1. **Life**: ": tap − or + for 1, hold for 10 at a time. It settles after 2 seconds."
2. **The middle strip**: " counts rounds, and holds the monarch, the initiative, day and night, and the dice."
3. **The arrow on a seat**: " opens that player’s sheet: commander damage, counters, tax and mana."
4. **Undo**: " takes back the last change, one at a time."
5. **The ⋯ menu**: " holds What’s what, which names every button and badge on screen, and turns on turn tracking."
6. **End turn**: " sits on the player whose turn it is and passes play on."

A picture holds five pins at most (about visual, G6), so the phone table needs a second shot for pin 6. That shot is
the same game with turn tracking on.

### Play: section `who`, "Who’s playing" (screen: /play setup)

Sub: "Seat your friends and anyone else at the table, 2 to 6 players, then pick decks."

1. **A friend’s tile**: " seats them. You pick your deck next, and the game logs to it."
2. **Play as a pod**: " seats the whole pod and plays at its Rule 0 table, so the pod picks decks there."
3. **Playing with someone not on The 99?**: " Seat them by name. Guests play without a deck."

### Play: section `after`, "After the game" (screen: the result)

Sub: "Who went out when, and the game ready to log."

1. **Undo the last change**: " if the game ended by mistake, and play picks up where it was."
2. **Log this game**: " opens your deck’s Games tab with the game filled in. Everyone seated finds your win filled in
   when they log."
3. **Rematch, same seats**: " starts again with the same players and decks."

### Play: Good to know, new rule `this-device`

"A game lives on the phone or tablet it started on. Leave it and Back to the game picks it up; a game you haven’t
logged waits on Home under Game to log."

Its diagram has two rows in the rules' row style: *Game in progress · this phone* and *Game to log · Home*.

### Home: section `home`

- Sub: "Where every visit starts: your latest decks, how far along each one is, and a game to start."
- New label **Play a game** (region on the Home tracker card): " starts the life tracker. A game you haven’t logged
  yet waits on Home until you do."

### Collection: section `cards`

- `add`: lead "The +" becomes **Add cards**. Its rest is unchanged.
- New label **Update and Export** (region: the head's Update and Export, or the phone's File ▾): " bring a fresh
  export in from another app, or save your cards and tokens as one CSV. On a phone both are under File."
- New label **Tokens** (region: the Tokens quick chip): " shows only your tokens. They live with your cards, in every
  count."
- New label **TOKEN** (region: a token row's tag): " marks a token wherever it’s listed."

### Collection: section `upload`

Its name changes from "Upload a file" to **Update collection**. Sub: "Bring in a fresh export from another app or
paste a list, and look over the changes before you confirm." The `drop` label is unchanged.

### Friends

- Area line: "The people you play with, your pods, your trades, and what they can see."
- Section `friends` sub: "The people you play with, and your pods. See their spares, trade, and pick which pods see
  yours." The `friend` label moves out of this section.
- New section **`friend`, "A friend’s page"** (screen: a friend's page, Wishlist tab, then the trade sheet). Sub:
  "What a friend shares, and the trades you make with them."
  1. **Decks, Spares and Wishlist** (moved from `friends/friends/friend`, new words): " are their page’s tabs: the
     decks they let you open, their spares and their wishlist." Keep today's sentence switches
     (FRIEND_DECKS_ENABLED, SOCIAL_WISHLIST_ENABLED).
  2. **Your spares** (new): " on their Wishlist counts the cards they want that you can spare. Offer one from its
     tile, or Trade."
  3. **A trade** (new): " puts their cards and yours side by side. They have 14 days to answer, on their Spares tab
     and in Friends › Trades. Once you’ve swapped, mark it traded and your collection updates."

### Shopping and rules

- `deck-shopping/spare`: "…Ask them for one or offer a trade, and an ask with no answer lapses after 14 days."
- `all-decks/ask`: "Ask sends that friend a request for their spare. Trade offers one of yours for it."
- Rule `credits` diagram: both "1 or 2 credits" tags become "1–2 credits".

### Decks

- New label in `your-deck`, **Maybeboard**: " at the foot of the list holds cards you’re weighing: not in the 99, not
  counted. Send a card there from its ⋮, from search, card details or Tuning."
- `your-decks/decks-stats`: " puts every deck side by side: its bracket, how its games went, and the ones you haven’t
  played longest first."
- `games/log`: add " Track a game starts the life tracker with this deck in your seat."
- `your-deck/lock`: the words stay the same and the picture is retaken.
- `your-deck/bracket-marks`: already rewritten on main for the Dec 14 rules (#3906). No change.

## Landed since the canvas (proposed in this PR, not on the boards)

These merged after the canvas was drawn: card tags (#3914), collection value (#3910) and the public deck link
(#3913, #3915). The /about/rules page and its index row (#3907) also merged, and need no change here. The lines below
follow the same pattern as the rest of this handoff. Hugh can strike any of them in review.

- Decks, `your-deck`, new label **By tag**: " groups the list by your own tags. Tag a card from its ⋮. Tags never
  change a count or a grade."
- Decks, `your-decks` or the deck page, new label **Share a link** (deck ⋯ menu): " makes a read-only link anyone can
  open: the commander and the cards, never prices, notes or what you own." Gate it on PUBLIC_DECK_LINKS_ENABLED.
- Collection, new label **Value**, on the History tab's Value box: " shows what your collection is worth at your store’s
  prices, and how that moved." On desktop, the head's "worth $X" links there.

## Reshoot (needs Hugh's machine)

1. Copy, regions and frames. Add the copy above to `src/lib/copy/about-pages.ts`. Add regions to
   `scripts/lib/about-locators.mjs`. Add frames to `scripts/lib/about-page-frames.mjs`: `p-play-table` (and
   `p-play-table-2`), `p-play-who`, `p-play-after`, `d-play-*`, `p-friend`, `p-friend-trade`, `d-friend`,
   `d-friend-trade`, plus any frames a moved label needs.
2. Fixture (`pnpm fixtures:about`). Add a trade with Colin, tokens (with one TOKEN row in view), a Maybeboard with
   cards, deck tags, and a saved tracker game. The tracker's game lives in localStorage (`the99.tracker.t1`), so the
   capture script seeds it before it shoots the Play frames. Friend names: Colin, Peter, Max, Chris.
3. Run `pnpm capture:about` for every page, all six themes, at both widths. Since #3905 and #3906 have merged, Decks
   goes in the same run.
4. Bump `about.version.json`, and set the `since` of every new label and every reworded one to it (A7).

## R2: what changed since R1 (approved 2026-12-20)

Approved by Hugh on 2026-12-20 ("This LGTM"). Board `boards/Gaps.dc.html` (canvas board "R2: since R1"), frames
`art/a2-*.webp`, all built screens from main `3706d2fa`. It covers features that landed after R1: the new deck build
choice (#4010), Sample hand, Share a link, new cards for your decks, and the Guided build's credits.

### About (goes in the About code PR, before its reshoot; same About version as R1)

- **G1. `decks/your-decks/new-deck`, new words, same pin:** "New deck starts from a commander. Build it from your cards
  for free, take a Guided build for 2 credits, or start with just the commander. Import brings in a list you already
  play."
- **G2. New label on Your deck, pinned to the Sample hand button in the deck head** (p-/d-deck-top, its fifth pin):
  "Sample hand deals 7 from the deck. Mulligan, draw a few turns, and see how often it finds its lands. Free."
- **G3. New label, Share a link,** on new frames p-/d-deck-share (the deck's ⋯ open, the step's row pinned). Shown only
  while `PUBLIC_DECK_LINKS_ENABLED` is on (add it to the About switches): "Share a link, in the deck's ⋯, makes a link
  anyone can open, signed in or not. They see its commander and cards, never prices, notes or what you own. Deselect it
  and the link stops working."
- **G4. New label on Collection › Sets, Deck ▾,** on new frames p-/d-set-deck (a set page with one deck picked):
  "Deck ▾ on a set page picks one of your decks and shows the set's cards that suit it, then the ones it already plays.
  When a set comes out, Home and the deck's Consider tab point to the same cards."
- **G5. Credits rule:** after the Proposed cuts sentence, "A Guided build uses 2, and both come back if it doesn't come
  through or finds fewer than 12." Diagram row after Proposed cuts: "Guided build" · "2 credits".

### Tours and Where credits work (their own small PR)

- **G6. Tour stops.** Deck › Games: "Log a game here after you play. A game from the life tracker opens this tab with it
  filled in. Your results inform the Tuning tools." Collection › History: "See what your collection is worth over time,
  plus every upload, addition, and edit from the last 90 days with the ability to revert entries."
- **G7. Where credits work + the landing's credit list** gain a Guided build row after Upgrade this precon, in its
  shape: name "Guided build", where "New deck, or a commander's page", what "Fills the 99 from your cards and sharpens
  12 to 18 of them toward a strategy you pick.", cost "2 credits per build", pill "2 per build".
- **G8. No change** for the Not legal mark, the set release card, Card of the week, or the moments (all still anchored;
  the life tracker's What's what still opens on a device's first game).
