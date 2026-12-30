# Stack guide

Rules in the life tracker's Menu, and The stack on `/rules`. Handoff `design/design_handoff_the99_stack_guide/`. Behind `STACK_GUIDE_ENABLED`, which All features leaves out: Hugh wants it tested on chosen accounts first. The rest of Rules has no switch.

## Where things are

- `src/lib/rules/stack.ts`: the whole engine, pure. `stack.test.ts` holds it to real situations players argued about, numbered as in the cold review.
- `src/lib/rules/stack-card.ts`, `src/app/play/stack-actions.ts`: card search, and the two facts read from a card (does it counter, split second).
- `src/components/tracker/stack-guide.tsx`: every screen of it, and the example. `src/components/rules/turn-order.tsx`, `how-stack-works.tsx`: the pieces it shares with the Rules page.
- `src/lib/copy/stack-guide.ts`: every word, `ANSWERS` (Can I respond?) included. `src/lib/rules/example.ts`: the example's game.
- `/preview/screens/stackGuide` draws every state, so its words can be edited on staging.
- The play surface takes `stackSearch`, passed by the two play pages only while the switch is on: no prop, no Menu row.

## Rules

- **Nothing is guessed.** The engine knows only what was entered. A rule it follows is in `stack.ts` with its number and a test. Rule numbers are the official rules of Nov 6, 2026: check them when Wizards publish new ones.
- Triggers set off by another trigger go on after the rest (603.3b).
- A player's name may be another reader's, so copy that names one goes through `personText`.
- No AI, and no claim to be a judge.

## On the day it turns on for everyone

1. Set the real `day` of the `rules` post (`src/lib/news/posts.ts`), once Hugh has rewritten its note.
2. Add to the tracker post's Play step: "If the table can't agree on what happens first, open Rules in the Menu."
3. Move its row on the project's timeline.
