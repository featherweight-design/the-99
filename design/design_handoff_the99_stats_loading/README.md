# Decks › Stats loading state (R2, 2026-12-10)

Canvas: https://claude.ai/artifact/Xz4vNqfdZDsy4FPY5uHZCr. Boards in this folder too (`Main`, `Timing`, `All-cards`, plus `art/`).
R2 follows the approved all-decks Stats redesign (design/design_handoff for decks stats, its proposal.diff). Every frame is the real /decks page
built from main 5541f80 with that redesign's diff and then `scratch-gen/proposal.diff` applied. "Today" frames are main as shipped.
`scratch-gen/HOW.md` says how to rebuild them.

## Source of truth

- Brief (Hugh, 2026-12-10, design prompt "Decks > Stats loading state"), from issue #3846: an arrival at `/decks?view=stats` from another page
  shows the generic decks overlay ("Shuffling up") after 400 ms, whatever `?view=` asks for. Draw a Stats-shaped pending screen in
  AnalysisSkeleton's language (loading-states handoff, PR #3649), phone and desktop, and say whether the busy edge on the switch still shows.
- Out of scope: Analysis, Games, Decks lanes, the in-page press behaviour, and the Stats content itself.
- No new copy. The one status string is the shipped `Loading…`.

## Calls

- **L1 Where.** Arrival at `/decks?view=stats` from another page (a link, Try it on Stats for your decks, Back) and a direct load or refresh.
  `pendingRouteFor` reads `?view=stats` on `/decks` and returns the decks overlay with `shape: "stats"`; `PendingOverlay` draws `StatsLoading`
  in place of `LoadingScreen` at the same 400 ms; `ShellLoading` streams it at once on a direct load.
- **L2 The redesigned page as it lands.** Real words where they never change: the Decks title and its two buttons, Decks · Games · Stats with
  Stats chosen, All decks chosen, each card's band title with its ◆. Shapes (`BAR`, `anim-skeleton`) for every figure: cart and precons cells,
  scope line, band counts, bodies and feet.
- **L3 LineupView's grid, card for card.** Desktop three rows (Last played | Brackets over Colors; Deck by deck; Shared over Among | Collection),
  phone one column in `order-N`. Every card top lands within 1 px of the loaded one at 390 and 1300 (`node scratch-gen/measure2.mjs`).
- **L4 Each card in its DeckBox frame** (`DeckBox`, `DeckBoxBand`, `DeckBoxFoot` as `Shell` draws them), held at the usual six-deck height,
  band and foot included (`STATS_CARD_HEIGHT`, as A2). Bodies are their own shapes. A bigger lineup grows inside its card once it lands.
- **L5 No busy edge once the skeleton is up.** The Stats segment is drawn chosen and still. The edge belongs to a press on the switch;
  an in-page press keeps today's behaviour (tiles kept, edge on Stats) and never shows the skeleton. The two never show together.
- **L6 Motion: nothing new.** `anim-skeleton` (1.4 s), `anim-overlay-in` (`--motion-quick`), `anim-overlay-out` (`--motion-exit-quick`,
  140 ms). Reduced motion: no breathing, 100 ms fades, as shipped.
- **L7 Nothing pressable.** The drawn page is `inert` + `aria-hidden`; one `sr-only` `role="status"` (`decksStatsCopy.loading`, "Loading…").
  `StallWatch` in the page fallback, not in the overlay (as `LoadingScreen`).
- **L8 Waiting rules.** Nothing dims (K1); no scroll moves (F1–F5 have nothing to do: the reader arrives at the top).

## Open questions

- Q1 Seven cards always (recommended) or only the four every lineup has.
- Q2 Cart and precons cells as shapes (recommended) rather than their titles.

## Files the build changes

`scratch-gen/proposal.diff` is the reference implementation, against main 5541f80 plus the Stats redesign's diff, no render hooks. It lands after (or with) the redesign.

| File | Change |
|---|---|
| `components/decks/lineup/stats-loading.tsx` | new: L2–L4, L7 (imports `DeckBox`, `DeckBoxBand`, `DeckBoxFoot`) |
| `lib/shell/pending-routes.ts` | `shape: "stats"` for `/decks?view=stats` (L1) |
| `components/shell/navigation-pending.tsx` | carries the route's shape to the overlay, kept while it fades |
| `components/shell/pending-overlay.tsx` | draws `StatsLoading` for that shape |
| `components/shell/shell-loading.tsx` | reads the query; streams `StatsLoading` on a direct load |
| `lib/copy/decks-stats.ts` | `loading: "Loading…"` (shipped string, new key) |

Engineering notes: not typechecked here (the scratch install had no registry auth); run `pnpm typecheck && pnpm lint`. The shell now imports
`StatsLoading` (and through it `ImportDeckButton`/`NewDeckButton` and the fold hook): check `check:collection-routes` stays green, as it does for
`DeckOpenLoading`. Tests to add: `pendingRouteFor("/decks?view=stats")` returns the stats shape, a bare `/decks` and `?view=games` do not;
the overlay and the fallback draw `stats-loading`; card tops vs `LineupView` in a layout test if wanted.
