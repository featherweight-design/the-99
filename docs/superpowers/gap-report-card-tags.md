# Gap report: per-deck card tags UI

Handoff `design/design_handoff_the99_card_tags/` (READINESS 🟡 Yellow). Property table:
`docs/superpowers/design-tables/card-tags.md` (293 property rows, 47 states). Agent 2's full report:
`docs/superpowers/gap-report-card-tags-agent2.md`.

Agent 2 found 3 visual and 4 state gaps; all were fixed or resolved, and Agent 3 confirmed 0 remain.

| # | Gap | Resolution |
| --- | --- | --- |
| V1 | Phone sheet tag rows lost their dividers (each label wrapped in its own div, so `first:border-t-0` hit every row) | Rows are fragments; New tag… keeps its rule on the sheet |
| V2 | Tags row hint named the alphabetically first tag, not the first given | Card order is the order given: read by `created_at`, ops append, rename keeps place, a tag put on again goes last |
| V3 / S4 | Shopping By tag: No tag did not fold | Folds on the same toggle as All |
| S1 | Tick refused after the step closed went to a toast | Line under the card's row and tile, back in place (W3); cleared by the card's next press |
| S2 | New tag… Add refused lost the typed words | The field reopens with the words, line under it (W2) |
| S3 | Undo refused said in a separate toast | 🔸 resolved from `token-held-toast.tsx`: its refused phase is the deck stack's alert in the receipt's place, naming the thing |

Not run here: signed-in `probe:routes` sheet and the 2 s delayed-reply probe (no database or `.env` in the cloud
session that built it).
