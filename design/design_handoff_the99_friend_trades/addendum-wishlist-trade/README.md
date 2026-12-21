# Addendum: trade from a friend's Wishlist tab (approved R1b, 2026-12-05)

An addendum to the approved friend-trades handoff (`design/design_handoff_the99_friend_trades/`, #3401) and the You have it handoffs
(`design_handoff_the99_you_have_it`, `_r2`). **Nothing else locked is reopened.**

Canvas: https://claude.ai/artifact/GpKzoMbbbJEmAhR3didM79 (Main, Phone, Desktop). Boards: `canvas/*.dc.html`, frames in `canvas/art/`.
Every frame is the shipped friend page rendered from the app's own components and CSS with `scratch-gen/proposal.diff` applied
(Amonkhet theme). Fixture cards and prices are placeholders.

## The ask

Hugh: "It feels like we should be able to initiate a trade from a Friend's wishlist page and the offer shelf. Also, I think we should
reorder the Friends tabs to Decks, Spares, Wishlist." Then: "Say we have 10+ we can spare. The call-out only lists four cards right
now and looks a little awkward on mobile already."

## Calls

| # | Call |
|---|---|
| W1 | **Trade on the Wishlist tab's call-out.** The Spares tab's Wanted call-out press (addendum-agreed C7) on the `You have N to spare` row. It opens a new trade in place (the trade sheet over the tab, as on a deck page), on **Your spares**, the friend's wishlist cards listed first (the picker's shipped "4 are on Colin's wishlist, listed first."). No press while the reader's offer to this friend waits unanswered (Q10), as on the Spares tab. |
| W2 | **Trade beside Offer on `You have this`.** The spares sheet's quiet Trade (`ASK_ALT_INK`) first, Offer stays the accent and last. Trade closes the sheet and opens the trade sheet in place with the card already on the reader's side and the picker on the friend's spares; its back reads `‹ You have this` and reopens the sheet. Offer waiting (Q10): `Offer waiting` in Trade's place. The card already in a live trade with this friend: `Open the trade ›` is the one action (Shopping marks C5) and the foot reads `It’s in your trade with Colin. Open it to change what’s in it.` Asked, Offered, Accepted and under-threshold rows are as shipped (an ask keeps Yes/No, and Make it a trade after a yes). |
| W3 | **Tabs: Decks, Spares, Wishlist.** Decks stays first and the default. The friend page tour plays its stops in strip order (Decks, Spares, Wishlist); the one catch-up per open keeps Decks, then Spares. |
| W4 | **The call-out names no cards, at any count.** Today it lists up to four names, or three and `N more`, and full names carry their own commas, so on a phone it runs three or four lines. Now: the count title and one short line, `You have 12 to spare` / `Offer one from its tile, or trade.` The tiles' marks and the `You can spare · N` filter list the cards. Under-threshold spares keep `N more are under your threshold.`; the all-under row drops its names the same way. |

**Amended 2026-12-21 (Hugh):** W1 follows the Spares tab's trades box. While a trade with the friend is open or accepted the call-out
carries that box's foot with Propose another trade; while the reader's offer waits unanswered the button is unavailable beside
"Resolve your open trade before proposing another." With no live trade, Trade stays on the row.

Decided with approval: **Q1** a spare under the reader's Offer threshold gets no Trade either (the threshold reads as "I part with a
card only from N copies"). **Q2** (follow-up, not in this addendum): the Spares tab's Wanted call-out should drop its names the same way.

## Copy

| Key | Text | Where |
|---|---|---|
| `haveItCopy.callout.body` (changed, no longer takes names) | Offer one from its tile, or trade. | call-out row body |
| `haveItCopy.under.body(min)` (changed, no names) | You offer a card from {min} spare copies; change it in Settings › Spares. | call-out, all spares under threshold |
| `haveItCopy.foot.offer` (changed) | Offer it and Colin answers yes or no. Trade to ask for one of Colin’s spares back. | You have this foot |
| `haveItCopy.foot.inTrade` (new) | It’s in your trade with Colin. Open it to change what’s in it. | You have this foot, card in a live trade |
| `tradeCopy.sheet.backHave` / `backHaveAria` (new) | You have this / Back to You have this | trade sheet back from W2 |
| `friendPageTourCopy.steps.wishlist.body` (changed) | The cards Colin wants. A mark shows the ones you can spare, so you can offer one or trade it. | friend page tour |

Reused as shipped: `tradeCopy.sheet.press` (Trade), `capShort` (Offer waiting), `sheet.openTrade` (Open the trade ›), `sheet.pressAria`.

## Boards

Main (answer, calls, copy, engineering, questions) · Phone 390 · Desktop 1300: the tabs today and proposed; the call-out with 12
spares today and proposed (W4); the Wishlist tab with Trade, Trade pressed, offer waiting; You have this with Trade beside Offer,
Trade pressed, offer waiting, card already in a trade.

## How the boards were made

`scratch-gen/HOW.md`: a worktree of main with `proposal.diff`, `entry.tsx` mounts the real `FriendHead`, `FriendStrip` and
`FriendWishlist` client-side (esbuild), `build.mjs` stubs the two trade reads with fixtures, Playwright shoots, `gen.py repo` writes the boards.
