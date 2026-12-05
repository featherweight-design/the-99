# States · Guided build D8 typed direction

| Id | Surface | State | Trigger | Phone | Desktop |
|---|---|---|---|---|---|
| T1 | Strategy step | Field empty, no strategy: Next off, generic caption | Open guided | td-p-empty | td-d-empty |
| T2 | Strategy step | Strategy picked, top of step | Pick a strategy | td-p-top | (td-d-typed) |
| T3 | Strategy step | Typed, a card tagged, caption names the strategy | Type | td-p-typed | td-d-typed |
| T4 | Strategy step | At the cap, 800 / 800 | Reach 800 characters | td-p-cap | td-d-cap |
| T5 | Strategy step | Pre-filled, `from your answers` | Guided from Help me choose with words | td-p-hmc-top, td-p-hmc | td-d-hmc |
| T6 | Cards step | `You wrote` + Edit | Next to Cards with words | td-p-confirm | td-d-confirm |
| T7 | Run · wait | `You wrote` under the picks line | Confirm | td-p-wait | td-d-wait |
| T8 | Ready | `You wrote` row under the facts | 12 to 18 sharpened | td-p-ready | td-d-ready |
| T9 | Ready · short | Same row, short line | Fewer than 12 | td-p-short | (td-d-ready) |
| T10 | Failed | Words shown, `same picks and words` | Run fails | td-p-failed | td-d-failed |
| T11 | Ready, no words | Unchanged | No words typed | td-p-ready-none | — |
