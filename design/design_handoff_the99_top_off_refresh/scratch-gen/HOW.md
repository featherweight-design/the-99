# Top-off refresh R1 (2026-12-19): how the frames were made
Canvas https://claude.ai/artifact/QWWqNkRnDr3nWvJu2uCCUm (slug be6124f7-3640-4e77-949f-89f66641e5ee), boards Main, Phone, Held.
Rig /home/user/work (ephemeral) = sample-hand/scratch-gen rig (build.mjs css.mjs page.mjs shot.mjs stubs, fx/) + this folder:
  entry-t.tsx (BuilderShell with candidates=POOL, bulk plans via G.__bulk), top/cands.ts + cands.json (cands.py: Scryfall id<=gu by EDHREC, real prices; synergy/inclusion made up).
  css.mjs needs release-fx.css import rewritten like bracket-marks.css. Fonts from src/app/fonts -> out/fonts. Art: names.mjs (entry-t) + fetch_art.py.
base -> clone of main 3eca708; prop -> worktree .worktrees/top-off-r1 (branch design/top-off-r1, local) = main + proposal.diff.
  ENTRY=entry-t.tsx TREE=base node build.mjs; OUTJS=prop ENTRY=entry-t.tsx TREE=prop node build.mjs; TREE=prop OUT=prop.css SRC=<prop>/src ENTRY=entry-t.tsx node css.mjs; node shot.mjs <tree> specs-t.json
PNG -> art/t1-*.webp q86 + sizes.json (+ crops for held/commit), upload_asset -> blobs.json, python3 gen.py ../canvas/project, publish_files patch.
