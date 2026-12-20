# Commander page: pinned Start a deck (approved R1, 2026-12-20)

Hugh's note (2026-12-20): on phones, the Commander page's (`/commanders/[slug]`) *Start a deck →* should fill the width, and stick to the bottom so a reader sees it without scrolling to the end. Today it sits in a bar at the very foot of the page, beside empty space. Hugh approved R1 on 2026-12-20 ("This LGTM").

- `Main.dc.html` is the approved board. Art is in `art/`: `s1-base-*` is the page today, `s1-*` is R1.
- Canvas: https://claude.ai/artifact/3cy6u7mrdSTYfdVRR7hKx4
- Every frame is the real page rendered from main `4374c0c` at 390 (and 360). The fixture is Thranduil, the Elvenking.
- `proposal.diff` is the render sketch against `4374c0c`. It is close to buildable; it has no tests.

Out of scope: what New deck offers behind the button (Free build, Guided build, Just the commander). Another round changes those.

## Calls (approved)

- **S1 Pinned on phones.** Below `sm` (640px, where this page already switches to its desktop grid), *Start a deck* sits in a dock fixed on the tab bar (`bottom-[var(--tabbar-h)]`), from the first screen to the last. The dock takes the app's one pinned-foot shape, the precon page's Start dock (`StartPrecon`) and New deck's Create dock (`create-picker.tsx`):
  - page ground `--bg`, 1px `--border` hairline on top, no side or bottom border;
  - padding 10px 16px 12px; z-20;
  - a one-line mono summary (10.5px, `--fg-faint`), 7px above the press;
  - the press.
- **S2 Full width, 48px.** The press is the same `SelectableBuildButton` link (same label, same href with `?select=` picks), drawn `PRIMARY`, `h-[48px] w-full rounded-[10px] text-[14px]`, label centred.
- **S3 The summary says what the press starts.** No new copy.
  - No picks: New deck's own `addPanelCopy.createPicker.dockSummary(name, identity)`, *Thranduil, the Elvenking · Sultai* (`commanderDisplayName`, `colorLabel`).
  - Picks: `guidedBuildCopy.commander.picks(n)` (*Your 3 go into the new deck.*) on the left, truncating, and *Clear selection · 3* (`synergyCopy.select.clear`, accent text, same aria label) on the right of the same line.
- **S4 Unowned picks add the dock's one second line:** `synergyCopy.select.promiseUnowned(n)` (*2 you don't own yet.*) in `--warning`, under the summary. It is the only thing that changes the dock's height, and only on a + press.
- **S5 The page reserves the dock's height.** A fixed bar reserves no space, so an in-flow spacer of the dock's measured border-box height (only while it is `fixed`) keeps the last synergy row and *Show all* clear of it. The dock publishes `--dock-h` through `useDockClearance` for the Fan Content notice, like every other docked page.
- **S6 Desktop unchanged.** The button already rides in the sticky left column under the card, with the picks line and Clear under it.

The old phone bar (`sm:hidden` row in `detail.tsx` with `SelectableSynergySelection` beside the button) goes. `SelectableSynergySelection` stays for desktop.

## Surfaces
- `src/components/commanders/synergy-selection.tsx`: new client `CommanderBuildDock({ oracleId, cards, summary })`.
- `src/components/commanders/detail.tsx`: the phone bar becomes `<CommanderBuildDock>`.
- Copy: none new.
