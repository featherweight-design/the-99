# READINESS: precon colour row (addendum)

**Verdict: Green.** Approved by Hugh on 2026-11-28 (R2). It reuses a shipped control, `ColourPips form="sheet"`, exactly
as the Decks and Commanders Filters sheets draw it. The only new thing is one narrow step: 40px pips at 8px gaps under
390px, where the 44/10 row would push the sort trigger off the line.

For the plan:
- `precon-list-view.tsx`: `form="sheet"` below 768, and `form="wide" touchSlots` unchanged from 768.
- `precon-pick-view.tsx`: `form="sheet"` below `md`.
- `colour-pips.tsx`: a parameterised narrow step on the sheet form (40/8 under 390px).

`FilterChassis`, the sort trigger, the hairline and every copy string are unchanged. There are no new strings.
