# Unavailable buttons and checkboxes dim

Canvas: https://claude.ai/artifact/1iW8EURonRrooyhLcGT1ZJ. Boards: **Main** (the ruling D1–D5, CTA or not, the control table, AA, Q1, a desktop glance), **Frames** (the New folder dialog at 1300 and 390, the primitives at 390, six themes) and **OneDim** (round 2: one dim value, the filter panel at 1300 and 390, six themes, contrast table). Open any `.dc.html` from disk.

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

## Round 2: one dim value (Hugh, 2026-12-08)

The filter panel showed a 0.42 option beside a 0.5 control (Q1). Ruling: **one unavailable dim, 0.5, on every control that dims**, filter values and life tracker controls included.

- **O1** 0.5 keeps every dimmed `--fg` label at 3:1 or better (Kaldheim 3.37:1); at 0.42 Kaldheim falls to 2.81:1.
- **O2** Two values would only read as intentional if they meant different things; both mean "can't press this now", and 0.42 beside 0.5 reads as a mistake.
- **O3** The chassis's greyed controls (panel Clear, Clear all filters, Any / Exactly, a disabled panel trigger) keep their rest look at 0.5, instead of `--fg-locked` / `--border-dashed` ink at 1.3–2.8:1.
- **O4** A reason line beside an unavailable control never dims: full ink, `--fg-muted` or stronger, 5.2:1 or better.

| Theme | `--fg` label at 0.5 | `--fg-body` label at 0.5 | Checkbox edge at 0.5 | Reason line (full) |
| --- | --- | --- | --- | --- |
| Amonkhet | 4.20 | 3.04 | 2.17 | 5.65 |
| Kamigawa | 4.31 | 3.03 | 2.15 | 5.67 |
| Ixalan | 4.08 | 3.12 | 2.20 | 5.79 |
| Phyrexia | 4.26 | 3.03 | 2.12 | 5.83 |
| Eldraine | 4.04 | 2.97 | 2.17 | 5.35 |
| Kaldheim | 3.37 | 2.97 | 2.22 | 5.24 |

Worst of `--bg`, `--surface` and `--elevated` (`scratch-gen/aa2.py`). The checkbox edge is a non-text part of an inactive control, exempt from 1.4.11.

`scratch-gen/one-dim.diff` (on main cbd851da with `proposal.diff` applied) draws the chassis at 0.5; the tracker moves in the sweep (`../design_handoff_the99_undim_chassis_tracker/SURFACES.md`).

## Copy

No new strings.
