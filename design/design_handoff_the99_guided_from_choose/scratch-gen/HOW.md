Rig: copy this folder to a scratch folder with the `design_handoff_the99_new_deck_build_choice` rig's `out/` assets. Symlink `prop` to a
worktree of the build PR and `base` to main 40edbf35.
Build: `ENTRY=entry-hc.tsx OUTJS=prop TREE=prop node build.mjs; ENTRY=entry-hc.tsx TREE=prop OUT=prop.css node css.mjs; node shot.mjs prop specs.json`.
Then `python3 gen.py out/shots <folder holding project/>` writes the canvas.
