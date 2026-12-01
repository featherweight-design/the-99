# READINESS: the spare sheet on a friend's Spares tab (addendum)

**Verdict: Yellow.** Approved 2026-12-01 (R1). The UI is shipped parts; one new read (deck names).

For the plan (`scratch-gen/proposal.diff` is a working sketch of all of it):
- **Deck names (C1).** The page reads `loadDeckNeed` (a count per card). Return the deck names per card from the same read
  (`deckNeedByCard` already walks each deck), in the decks' usual order; a failed read is `{}` and draws no line.
  `withDeckNeed` gains the names (`SpareBrowseLine.deckNames`); `SparesSheetHost` takes `decksFor`; `SparesSheetBody` draws the line.
- **Other friends' Trade (C4, C5).** In `AskTab`, wrap `TradePressBridge` in `TradeSheetHost` + `TradeFromList` with
  `skip` = the page's friend; the bridge answers for its friend and falls through to `TradeFromList` for anyone else.
- **Where Open the trade lands (C5).** `TradeFrom` gains `{ kind: "friend", publicId }` (`friend/<id>` in the address), so the
  receipt goes to that friend's Spares tab. Its head's way back would be `‹ Colin’s spares`; `FriendBack.label` is a plain string,
  so it needs a branded name there. The sketch draws the plain `‹ Friends` meanwhile.
- Copy: one new string, README § Copy.
