# Tuning hub · how to tune a deck (addendum R5c · approved 2026-11-28)

Hugh, 2026-11-28 (design prompt 3): a how-to element on the deck's Tuning tab, modelled on Help me choose's intro
(`design_handoff_the99_help_me_choose/addendum-intro/`, `src/components/intake/choose-intro.tsx`). Five rounds on the
canvas; approved R5c the same day. Every string is in `tuning-intro · copy strings.ts`.

## What changes

The Tuning landing (`TuningHub`, `src/components/decks/tuning-hub.tsx`) gains one panel, `TuningIntro`, at the top of
the landing, above The deck's strategy (`StrategyBlock`). Landing only: an open tool, History and the tool picker draw
no panel. The deck's strategy, the tool tiles and every tool are unchanged.

- **Look.** Help me choose's intro: 12px radius, accent edge `color-mix(var(--accent) 55%, var(--border))`, accent
  wash fading to `--surface` at 60%. Kicker `How to tune a deck` (mono 10, accent), title (display), lead (muted),
  `Hide` top right (44px target on phone).
- **Progress.** Under the lead, a four-segment bar and `N of 4 done`. An Optional step draws dashed.
- **Four step cards.** Four across on desktop (equal columns), stacked on phone with the picture in an 88px left column.
  Each card opens with its **state band**: a ring (green tick when met), `Step N`, and a tag, **Done**, **Next** (accent
  band and edge), **Optional** (dashed) or **Then**. Then the picture, the title, one line, and a foot holding only the
  press (right-aligned, 44px). No fact line in any foot (R5).
  1. **Finalize your deck list.** Picture: the commander over two cards. Press `Your deck ›` (the Deck tab); over 99 it
     reads `Proposed cuts ›` and opens that tool.
  2. **Play some games and take notes.** Picture: a game log row with its marks and note, centered. Press
     `Log a game ›` (the Games tab's log form). Optional with no games logged; **Next** moves on to step 3.
  3. **Choose a strategy.** Picture: the shipped strategy ring, with the medallion and the theme's icon once a focus is
     picked (draw it from `strategy-ring.ts` / `strategy-icon.tsx` at the card's size, never a copy). Press `Choose ↓`,
     `Change ↓` once picked: scrolls to The deck's strategy.
  4. **Use the tools to refine it.** Picture: a cut → add pair. Press `Tools ↓` (scrolls to the tiles), `History ›`
     after a run.
- **Hide / folded.** `Hide` folds the panel to one 44px button: `?` ring, `How to tune a deck`, this deck's next step
  (`Step 3 of 4: choose a strategy`, …, `All 4 steps done · log games and tune again`), four progress dots (Optional
  hollow), `›`. Pressing it opens the panel for this view (`aria-expanded`).

## When a step is met (per deck)

| Step | Met when | Read from |
|---|---|---|
| 1 | The list is 99 of 99 (Q2 A) | the count the deck header shows |
| 2 | Any game logged on the deck | the shell's `games` (`gameCount`) |
| 3 | A strategy focus is picked | `useStrategyFocus` (the shell's held focus) |
| 4 | A Suggested changes run settled `ok` on the deck | `HubTiles.suggested` (`kind: "ok"`) |

**Next** is the first unmet step, skipping step 2 when it has no games (it reads Optional). Later unmet steps read
**Then**. All four met: every card Done.

## Folding (Q1 A)

Open until the reader's first Suggested changes run on any deck, or Hide; folded from then on, on every deck. One
per-account mark (G1), the same shape as Help me choose's `choose_intro_seen_at`. Folded, the line still names this
deck's next step. Decide it on the server so the open panel never flashes.

## Open gaps for engineering

- **G1** The per-account mark: `user_prefs.tuning_intro_seen_at`, written on Hide and on the first Suggested changes run
  (precedent `src/lib/intake/intro-seen.ts`).
- **G2** Step pictures are built from the app's own parts (card art by catalog read, the strategy ring component, the
  game row), never `design/` art.
- **G3** `Choose ↓` and `Tools ↓` scroll within the landing; on phone they land clear of the tab bar.
- **G4 (note, out of scope)** Cost wording. Hugh, 2026-11-28, Q4 B: the panel draws no cost line, so this addendum
  changes no cost copy. Whether the Suggested changes tile and the picker should read `1–2 credits` in place of
  `1 credit · 2 above 10` (`suggestedChangesV2Cost`) is for a conversation with engineering, not this handoff.
- **G5** Copy-review pass on `tuning-intro · copy strings.ts`.

## Settled

Q1 A (fold after Hide or the first Suggested changes run, per account), Q2 A (99 of 99), Q3 A (the How it's playing
footer is unchanged and keeps opening Suggested changes), Q4 B (no cost copy change here; G4 note). Approved R5c.

## Files

- `Main.dc.html` (the calls, decisions, copy), `States.dc.html` (each step in each state, desktop and phone),
  `Desktop.dc.html` (D1 first visit, D2 no games, D3 folded), `Phone.dc.html` (P1–P4), `Step-3-4.dc.html` (D4–D5, P5–P6:
  strategy chosen, then after a run, with the folded line in each state).
- `previews/*.webp`, `art/` (board art and fonts, reference only), `canvas.json`, `support.js`.
- `scratch-gen/`: the generator (`gen.py` over the deck details refresh kit) and `HOW.md`.
- Review canvas: https://claude.ai/artifact/28KPwLczF3RscGfBfHxvrS

No About entry this round.
