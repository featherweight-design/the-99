# Moments (background)

The full text moved out of `AGENTS.md`, verbatim. `AGENTS.md` keeps each section's rules; this file keeps the history, measurements and derivations behind them.

- **Moments** (discovery R1, plan `2026-10-16-moments.md`, handoff `design_handoff_the99_discovery_onboarding/`), always on (its switch is retired; each moment still follows its tool's switch). PR 1 is the foundation; PR 2 mounts the deck page's and Games' moments (M1 to M4, M10, M11). A moment is a
  one-time bubble beside a control a reader has not used. Seventeen: fifteen from discovery R1 plus M17, Sample hand on the deck header's button (`design_handoff_the99_sample_hand`, 2026-12-18), and M18, Guided build on the Decks page's New deck button (`design_handoff_the99_final_refresh`, 2026-12-23), for a reader with a deck and no run yet (`guidedTried`, in the cached payload: `guided_builds` carries the stamp trigger), on Guided build's own switch (M16, Home's Friends card, became a permanent
  Friends section on Home, not a moment), in a FIXED ORDER that breaks ties
  (`src/lib/moments/registry.ts`), each also following its tool's switch (`liveMoments`, from the reader's resolved env;
  none live with the switch off, and the shell then reads nothing). `pickMoment` is the pure rule: one per visit, spent
  never returns, Mana Balance only after Suggested changes is spent.
  The spent set is `user_prefs.moments_spent`, append-only, written only when it adds an id (`spendMomentWrite`), since
  `user_prefs` carries the stamp trigger. A VISIT is client-side, in `localStorage` so two tabs make one, ended by 30
  minutes away (`lib/moments/visit.ts`). The shell mounts `MomentsProvider`, which watches every control registered
  through `useMomentAnchor` with one IntersectionObserver, opens a 600ms tie window on the first on screen, and draws
  `MomentBubble` (a portal at z 35, under every sheet, dialog, menu and toast; inside the topmost modal for a control in
  card details). Nothing arrives while a surface is open over the page, read two ways: `dialog.ts`'s scroll-lock
  counter and `useMomentHold` (the desktop account popover, every `ToastFrame`), and the DOM, where any drawn
  `aria-modal`, `role="dialog"` or `role="menu"` counts, since many surfaces lock nothing; a covered control is looked
  at again each second. A toast hold (`useMomentHold(active, "toast")`, counted as `toasts`) only stops a moment ARRIVING: a bubble already showing stays through it
  (walkthrough 12.10). Any other hold (a popover, a tooltip, a menu) still closes a showing bubble. A bubble stays up for `DWELL_MS` (`lib/moments/dwell.ts`, 6 s, loading-states R1): inside it only its own ✕, Esc or a press of its own control closes it, and a stray press elsewhere does not; past it a press elsewhere dismisses (on touch only the tap does, never the pointerdown that starts a scroll). A partial scroll keeps it: the observer arrives at 60% visible and tears down only when the control is wholly off screen. No bubble arrives while the Analysis skeleton or a first press shows (`useMomentHold(…, "toast")` in `builder-shell.tsx`). A bubble the reader closes
  is spent at once, one the page tears down only after `DWELL_MS` on screen, through `spendMomentAction`, which re-checks
  the id is live for the reader. Every moment is spoken once through the provider's one polite live region. A control can be a FALLBACK
  for its moment (`useMomentAnchor`'s `fallback`), which counts only while no other control of that moment is registered:
  the Analysis tab stands in for `Proposed cuts →` and `balance mana →` when they are not drawn. M11's condition (a game
  logged, no friend) is the shell's one extra read (`src/lib/social/after-game.ts`), made only while M11 is live and unspent.

## From AGENTS.md (moved 2026-10-28)

The rule-form bullets `AGENTS.md` carried for this area until 2026-10-28, verbatim. Where they and the text above differ in wording, both are current.

- **Moments** (always on): one-time bubbles beside a control a reader has not used, in a FIXED ORDER (`src/lib/moments/registry.ts`), one per visit, each following its tool's switch; a control can be a FALLBACK for its moment (`useMomentAnchor`'s `fallback`). The spent set is `user_prefs.moments_spent`, append-only, written only when it adds an id. Nothing arrives while a surface is open over the page.
