> **Superseded in part by got-it pending (2026-12-07):** the pending state no longer shows `adding…` or dims (row 0.6, tag 0.75); the tag keeps its figure and the open wash and draws the busy edge. A refusal after the confirm closed is a line under the row or cart line (W3), not the deck toast (W4). Rows below that say otherwise are history. Source: `docs/agents/press-registry.md` row 21.

# Property table — I got it waits (pending-presses PR 3 of 3, press E)

Derived from `design/design_handoff_the99_pending_presses/README.md` (P1 to P5, the E row, the proposal diff, Q2) and READINESS.md (Yellow, no Design gap). Phone is 390 wide, desktop 1300. The confirm is a bottom sheet on phone and a centred dialog on desktop; the rows below are the same on both unless a column says otherwise.

## Add N copies (the pressed button)

| Property | Phone | Desktop |
| --- | --- | --- |
| Busy mark | `BusyEdge` on the button, host class `BUSY_HOST`, drawn within one frame of the press | same |
| Label | unchanged ("Add 1 copy"); no "Adding…" | same |
| aria-busy | true while pending | same |
| disabled | never (a second press is ignored) | same |
| Opacity | 1 (the form's 0.6 wrapper and Add's `opacity-70` are gone) | same |
| Not ready (no printing chosen) | `aria-disabled`, label "Choose a printing" | same |

## Controls while pending

| Control | Phone | Desktop |
| --- | --- | --- |
| Cancel | live, closes | live, closes |
| Esc | closes | closes |
| Backdrop press | closes | closes |
| Close X | not drawn (sheet) | live, closes (was `disabled={pending}`) |
| Focus | stays where it was (the pending focus pull to the dialog is removed) | same |

## Answers

| State | Where it shows | Phone | Desktop |
| --- | --- | --- | --- |
| Applied, modal open | the receipt, `GotItReceipt placement="modal"` (8.14) | as shipped | as shipped |
| Failed, modal open | failed banner right above the buttons (W1) | same | same |
| Stale, modal open | stale banner right above the buttons, moved from the top of the form (W1) | same | same |
| Any answer after an early close | the deck toast naming the card (W4, Q2); the target is the card pressed, not the one open now | same | same |
| Cart host, any answer after an early close | the cart's toast (`placement="cart"`) naming the card | same | same |

## Row behind the dialog

| Property | Handoff | Built |
| --- | --- | --- |
| Tag while pending | P5: no temporary row, no dimming | Shipped A8 kept: tag "adding…", row opacity 0.6 until the answer. A deliberate exception (orchestrator ruling; Hugh may override) |
