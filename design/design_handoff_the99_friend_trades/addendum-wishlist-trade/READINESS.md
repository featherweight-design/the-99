# READINESS: trade from a friend's Wishlist tab (addendum)

**Verdict: Yellow.** Approved 2026-12-05 (R1b). The UI is shipped parts (TodoRow press, the spares sheet's Trade, TradeSheetHost,
OpenTradeLink); one new read.

For the plan (`scratch-gen/proposal.diff`, on main 9ada283, is a working sketch of all of it; not typechecked here):
- **Host + facts (W1, W2).** `FriendWishlist` wraps its body in `TradeSheetHost` and reads this friend's `TradePressFacts` once a
  visit (`tradePressesAction([friend])`, the spares sheet's read). Until it lands, or if it fails, the tab draws as shipped.
- **Opening (W1, W2).** `TradeOpen` `{ kind: "new" }` gains `mine` (card on the reader's side, picker on the friend's) and
  `side: "you"`. `HostFrom` gains an optional back label (`tradeCopy.sheet.backHave`).
- **NEW read (W2).** `TradePressFacts.yoursLive`: the reader's live trade with this friend carrying each card on the READER's
  side (`loadTradeMarks` reads the friend's side only). Without it W2 never draws Open the trade ›.
- **Tabs (W3).** `FriendStrip` order and `friendPageTourStops` order; the catch-up order is unchanged. Tests that assert the
  strip's order (`friend-strip.test.tsx`, `friend-page-tour.test.tsx`) move with it.
- **Call-out (W4).** `HaveCallout` drops its `names` prop; `haveItCopy.callout.names` stays for the Spares tab's call-out.
  `friend-wishlist-have.test.tsx` asserts the old body.
- Copy through /copy-review: README § Copy.
