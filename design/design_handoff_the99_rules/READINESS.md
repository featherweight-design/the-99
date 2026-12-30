# Readiness Review: Rules

**Verdict:** 🟢 Green
**Audited:** 2026-12-30

Every screen is drawn on phone and desktop, in every state. The rulings themselves are saved by a daily job that shipped first (`card_rulings`).

## Engineering notes

1. **None published, or not known.** "Wizards hasn't published any for this card" is only drawn when the table holds rulings and this card has none. A failed read, or an empty table, draws no section.
2. **Signed in only.** The landing demo shares the card sheet, so the keyword buttons and the rulings are behind the sheet's `rules` prop, which it leaves off.
3. **Home does not jump.** The tracker's card is only known once the device is read, so its place is held until then and the Rules card opens as the tile.
4. **A cost from another card.** Where a definition carries another card's cost or number and this card prints no reminder text of its own, a quiet line under it names that card ("As printed on Adrix and Nev, Twincasters"). Approved by Hugh on 2026-12-29 (Denver), board "One line to add".
5. **Press class.** All Instant or plain links (`docs/agents/press-registry.md`).

## Design round-trip needed

None.
