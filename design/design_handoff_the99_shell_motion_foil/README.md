# The 99 · shell motion and Collection foil (handoff draft, R1 2026-12-10)

Canvas: https://claude.ai/artifact/FKGjwuBWCoqEyg4EDPM5m8 · Playable prototype (real shell, Proposed vs Today): https://claude.ai/artifact/JPu6T6G55FBFJw7evCniqx
Mocks rendered from main f28a9cd7. Reference implementation: `proposal.diff` (11 files) against main ac1fddfb, which already carries engineering's lag fix (#3835, `useHighlightedPath`); the pill takes its target from that. Not typechecked here (reference only). The header/deck-bar gap is closed by H3 below.

## Nav highlight (N1–N6)
- N1 One wash per bar (`NavPill`, shipped chosen look: 16% accent, radius 12 tab bar / 10 rail), under the slots; slots draw no wash. Target = the slot of `useHighlightedPath` (#3835): the pressed slot from the press frame, else the current page's slot.
- N2 `translate` + size over `--motion-quick` (200ms) on `--motion-ease-out`, no beat. Slot ink (icon, label) transitions colour on the same length and curve.
- N3 Cancelled navigation: the pending target clears (#3835 as shipped); the wash slides back from where it is (browser reversal, ~180ms if cancelled 90ms in).
- N4 Another press mid-slide retargets from the current position.
- N5 No slot for the page: fade out in place over `--motion-exit-quick`; from none to a slot: fade in at the slot over 200ms, no slide; page load: placed, no motion.
- N6 Reduced motion jumps. Locked (first-run) bar keeps its per-slot wash; locked slots never move the wash and keep their shipped dim. Pending pip stays; the rail's hover-coloured pending fill retires.

## Header, Your deck bar, deck search (H1–H5)
- H1 (R2) Header back: `--motion-duration` (320ms) `--motion-ease` (in-out, starts gently; R1's ease-out read too quick); away: `--motion-quick` (200ms) `--motion-ease` (was 160ms ease-in / 200ms).
- H2 `--header-ms` / `--header-ease` written as the tokens (`var(--motion-quick)` etc.).
- H3 (R2) The Your deck bar moves WITH the header, on the header's clock. `useQuickReturn` writes `--header-offset` in a layout effect (the header's own commit), not the rAF tick, and every `[data-rides-header]` element whose top sat on the old offset gets a WAAPI `translate` from (old − new) to 0 with the header's length and `--motion-ease`. No `top` transition (R1's started a frame early on the main thread: 15px gap, 52px at 4× CPU). Measured gap R2: 0px every frame at full speed, 4× and 6× CPU. Sweep: `data-rides-header` on every head riding `--header-offset` (collection filter bar, announcements archive head, admin heads).
- H4 Quick-add dock: away 200ms `--motion-ease`, back 320ms `--motion-ease` (R2); `useHiddenOnScrollDown` uses the header's travel (8px down / 12px up from the turn point) instead of 6px.
- H5 Reduced motion jumps everywhere (shipped `motion-reduce:transition-none`).

## Foil in Collection (F1–F6)
- F1 Card-wide rule: marker when any copy (any printing) is foil or etched — the Foil quick chip's own test. List row gains `foilCopies` (+ `foilEtched`) in `toListCards`.
- F2 Every copy foil: glint alone (shipped). Some: `FoilTally` = glint + count (mono, `--fg-muted`, 2px gap). Tile: first on the meta line; row: count column after ×N, phone wraps under ×N when ×10+ with a part tally.
- F3 Etched: same glint; words say etched. F4 Film unchanged (all copies of the drawn printing, one finish). F6 No art needed.
- F5 Copy: tooltip `part(n, of, etched)` "1 of your 2 copies is foil." / "2 of your 3 copies are etched foil."; spoken ", 1 of 2 foil"; key unchanged.

## Open
- Q1 Deck page tiles/rows show nothing for part-foil; same tally there (rec: follow-up).
- Q2 320ms back: judge in the prototype (rec: ship the token).
