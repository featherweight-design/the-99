# Readiness Review: Guided build addendum, Ready key cards and role sheets (R1)

**Verdict:** 🟡 Yellow
**Audited:** 2026-12-21 (self-assessed against main 74cd28ca)

## Summary
Drawn over the shipped Ready page with shipped parts. The UI can be built now with every new field optional; E1 to E4 fill it in for new runs.

## Findings
- [✅] Scope: K1 to K6. v1 runs unchanged.
- [✅] States: phone and desktop, a role open, bracket step. Older runs and failures are described in STATES.md, not drawn.
- [🟡] Data: short notes, card ids, images, prices and the lands entry are not on `ReadyRole` yet (E1 to E4).
- [✅] Codebase fit: `CardImage`, `CardDetailTrigger`, `BuyTag`, `SheetFrame`, `BracketMark`. No new control.
- [✅] Accessibility: tiles are buttons with `aria-haspopup="dialog"`; the sheet has the shipped focus handling; 44px tiles on a phone.
- [✅] Upgrade's picker takes K6 with no other change.

## Gaps requiring a design round-trip
None.

## R2 (K8 to K10), 2026-12-21

**Verdict:** 🟢 Green. Every state is in STATES.md; shipped parts only (`CardImage`, `HydratedImg`, `SheetFrame`, `BuyTag`). The sentences come from the guided build thread; until they land the shorter reasons draw in their place.

## R3 (K12 to K14), 2026-12-22

**Verdict:** 🟢 Green. Every state is in STATES.md; nothing here is a press. The call-out takes the app's "!" ring and `--warning`. It needs E6 from the build; without it a run draws the picked bracket and no call-out.
