# Unavailable buttons and checkboxes dim

Canvas: https://claude.ai/artifact/1iW8EURonRrooyhLcGT1ZJ. Boards: **Main** (the ruling D1–D5, CTA or not, the control table, AA, Q1, a desktop glance) and **Frames** (the New folder dialog at 1300 and 390, the primitives at 390, six themes). Open any `.dc.html` from disk.

Every frame is rendered from main at 8406e772 (shipped) and main with `scratch-gen/proposal.diff` (proposed), using the real `PrimaryButton`, `GhostButton`, `Checkbox`, `OptInCheckbox` and `FolderCreateDialog`.

## Why

#3791 drew unavailable buttons and checkboxes as a dashed outline (K5). Hugh found the dashed look less clear than a dim on filter chips (#3795 kept their dims), and nothing said what buttons and checkboxes should do. Ruling (Hugh, 2026-12-08, approved R1): **one look for "can't press this yet", and it is a dim.** A dim is the convention people read as off; a dashed edge already means "add here" in this app (the Who's playing guest row). Waiting is unchanged and never dims.

## The ruling (D1–D5)

- **D1 One dim, the whole control at 0.5.** Fill, border, label and icon together; nothing moves; hover changes nothing. Native `disabled`; a shipped reason line stays beside it.
- **D2 Colour comes off first.** An accent or danger fill goes to the bone fill (`--fg`, label `--bg`), accent or danger text to `--fg`, then 0.5. Accent says "in use" and danger "this destroys"; neither holds while the control can't be pressed, and left coloured they fall to 1.7–2.0:1.
- **D3 A checkbox dims with its words.** Box and the label text beside it at 0.5, ticked or not; the row loses its pointer.
- **D4 Waiting never dims.** A waiting CTA keeps its look at full opacity with `aria-busy` and the busy edge (K1). A waiting control must never be native `disabled`, or it dims.
- **D5 Filter values and life tracker controls keep their shipped dims** (#3795).

**CTA**: sends or commits (primary, secondary, accent, text press, form submit, tag or plate, toast action). **Non-CTA**: sets a value or a view (checkbox, toggle, stepper, filter value, tracker control). Both dim; the split decides only which can wait.

## AA

WCAG 2.2 exempts inactive controls from 1.4.3 and 1.4.11, so no dim here fails. 0.5 is the lowest dim at which a bone label clears 3:1 on every theme's `--bg`, `--surface` and `--elevated` (primary 3.8:1, secondary and text press 3.4:1, checkbox label 3.4:1, box edge 2.1:1). At 0.42 a secondary label is 2.8:1. Numbers from `scratch-gen/aa.py`.

## What changes

- `docs/agents/pending-pattern.md` (intro, the two-states table, the new "Unavailable look by control type" table, K5, C1/C5/C8/C9 rows) and the `AGENTS.md` bullet: **committed in this PR.** They name the primitives' new constants, which land with the build.
- `scratch-gen/proposal.diff` (main 8406e772): `ui/button.tsx` `UNAVAILABLE` (`disabled:opacity-50 disabled:cursor-default`) and its `_FILLED`, `_TONED` (new), `_OUTLINED`, `_TEXT` forms, folded into `PRIMARY` and `GHOST`; `ui/checkbox.tsx` box `peer-disabled:opacity-50` plus `UNAVAILABLE_LABEL` and `UNAVAILABLE_ROW`; `ui/opt-in-checkbox.tsx` uses them; `button.test.tsx` and `checkbox.test.tsx` updated. The doc and AGENTS.md changes are in the diff too.
- `SURFACES.md`: every surface this changes, for the sweep PRs (primitive callers with native `disabled`, the remaining `disabled:opacity-*` files, three Settings checkboxes disabled while saving).

## Open

- **Q1** Buttons and checkboxes dim to 0.5; filter values stay at 0.42. Recommendation: the sweep moves the chassis to 0.5 too, so the app has one dim. Not decided in this round.

## Copy

No new strings.
