# Loading and busy states (R2, 2026-12-04)

Canvas: https://claude.ai/artifact/EGELiKgH34GngBdfDqSn2m. Hugh approved R1 ("LGTM") and then R2 on 2026-12-04. The
boards are in this folder too (`Main`, `Analysis-Opening`, `Analysis-Press`, `Into-focus`, `Moments`, `Start-the-deck`,
plus `art/`). Every frame is the real app built from main 781da6f with `scratch-gen/proposal.diff` applied. Before frames
are main as shipped. `scratch-gen/HOW.md` says how to rebuild them.

## Source of truth

- Brief (Hugh, 2026-12-04, design prompt 5): the loading and busy states the walkthrough lanes flagged
  (`docs/superpowers/plans/2026-12-03-walkthrough-followups.md`), under the never-wait rule (3.12): never wait on a
  request when the UI can move first, and show an error state only on failure. Four items: Analysis loading,
  OpeningLoader at a fixed size, Moments dwell and dismiss (12.10, also 8.4), Start the deck busy edge (#3610).
  Each is drawn at phone (390) and desktop (1300), loading, loaded and failed.
- R2 (Hugh, 2026-12-04): the moment bubbles must sit on their controls (that was a render offset, not an app bug), and
  he asked for an opinion on sliding the reader into focus after Analyze on a phone (rules F1 to F5, `Into-focus`).
- No new copy anywhere. Every string is already shipped.

## Calls

### Analysis loading (`Analysis-Opening`, `Analysis-Press`)
- **A1 One skeleton for the tab.** New `AnalysisSkeleton`. It draws the loaded tab's own boxes (DeckBox with its real
  band title), with BAR bodies that breathe (`anim-skeleton`), which is the deck page's loading pattern. The
  `AnalysisRing` sits in the bracket box, where the bracket will land.
- **A2 Fixed sizes.** Each box is held at the loaded box's height: desktop 164 · 375 · 251 · 211 · 362, phone
  186 · 358 · 259 · 327 · 728 (overview · bracket · climb · findings · benchmarks). On the renders, every box top
  lands within 1 px of the loaded one.
- **A3 Opening a stored reading.** The skeleton replaces the 320/420 px `OpeningLoader` block, with *Loading…* under the
  ring as shipped. The 150 ms wait draws the boxes with no ring. The 400 ms hold and the 8 s ceiling stay.
- **A4 First Analyze.** The press moves the tab to the skeleton at once, instead of holding the empty state's explainer
  under a ring. The press's shipped heading and line step in the bracket box (*Working out your bracket…*, then
  *Writing the overview…*). The Overview box is drawn only when the press writes one.
- **A5 Failed and re-analysis.** Unchanged. A failed first read returns to the empty state with Try again. A
  re-analysis over a reading keeps the banner and its busy button.
- **A6 Into view.** On a phone, the press slides the tab row back to the top so the whole loading state shows (F1 to F5).

### Into focus (`Into-focus`)
- **F1 When.** After a press swaps the content around it, if the tab row (the section's own head) is above the top of
  the screen, bring it back to the top with 8 px clear. If it is already on screen, nothing moves.
- **F2 Only up.** Never scroll down past what the reader chose to look at. Never scroll for content that arrives later
  on its own (a reading landing, a refetch).
- **F3 Motion.** The browser's smooth scroll, instant under `prefers-reduced-motion`.
- **F4 Focus.** Focus moves to the panel (`tabIndex={-1}`, `preventScroll`), since the pressed button is gone. The
  status line is already the live region.
- **F5 Where else.** The same rule applies to any press that replaces its own section: Try again on a failed reading,
  Analyze from Notices, and Top off. It does not apply to sheets or dialogs, which open over the page.
- Reference: `revealTabPanel(panelId)` in the new `components/decks/reveal-tab.ts`, called from `requestAnalysis`.

### Moments (`Moments`)
- **M1 6 s dwell.** A bubble stays up for at least 6 s. During that time only ✕, Esc or a press on its own control closes
  it. A press elsewhere closes it only after the 6 s.
- **M2 Scroll.** A partial scroll keeps the bubble, riding with its control. It hides only when the control is wholly
  off screen (it was under 60%). Inside the dwell it comes back on the same visit.
- **M3 Spent.** A bubble counts as spent when the reader closes it, or after 6 s on screen (`SPENT_AFTER_MS`, was 1 s).
  If it is torn down earlier, it is still owed on the next visit.
- **M4 Dismiss.** The bare ✕ stays, with no text. Its ink changes from `--fg-faint` to `--fg-muted` so it reads. It
  stays 28 px with the 44 px touch hit.
- **M5 Four lines.** The line clamp goes from 3 to 4 lines, because Suggested changes' tip clipped mid-word at
  desktop's 300 px.
- **M6 Never over loading.** No bubble arrives while the Analysis tab shows its skeleton or holds a first press
  (`useMomentHold(…, "toast")`). It arrives once the reading lands. A bubble already up stays.

### Start the deck (`Start-the-deck`)
- **S1 Matches, one fix.** #3610's busy edge is the intended picture: a steady label (*Starting…*), the strip at the
  foot, and Cancel and ✕ held. The strip was invisible on the cream primary button, so its ink becomes the button's own
  label ink at 70% (`--busy-ink: color-mix(in oklab, currentColor 70%, transparent)`). This applies to `BusyEdge` and
  the global `aria-busy` rule alike. Dark buttons keep today's tone.

### Answered questions
- Q1 Dwell length: 6 s, the recommended option.
- Q2 Analyze press drops the explainer at once (A4), the recommended option.

## Files the build changes

`scratch-gen/proposal.diff` is the reference implementation. It applies cleanly to main 7013f30, with no render hooks
in it.

| File | Change |
|---|---|
| `components/decks/analysis-skeleton.tsx` | new: A1, A2 |
| `components/decks/analysis-panel.tsx` | `OpeningLoader` removed; skeleton for opening and first press (A3, A4) |
| `components/decks/builder-shell.tsx` | moment hold (M6), `revealTabPanel` after Analyze, panel `tabIndex={-1}` (A6, F4) |
| `components/decks/reveal-tab.ts` | new: F1 to F4 |
| `components/moments/moments-provider.tsx` | `DWELL_MS` 6000, observer thresholds `[0, 0.6]`, hide only when off screen (M2, M3) |
| `components/moments/moment-bubble.tsx` | `since` prop, dwell-gated outside press, ✕ ink, `line-clamp-4` (M1, M4, M5) |
| `app/globals.css` | `--busy-ink`, `aria-busy` rule uses it (S1) |
| `components/ui/pending-mark.tsx` | `BusyEdge` sweep uses `--busy-ink` (S1) |
