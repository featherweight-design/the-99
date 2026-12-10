# Among card overlap R1 (2026-12-10): how the frames were made
Canvas https://claude.ai/artifact/FRmmd253xtSqakf5LyjsbG (slug 74d561bd-894d-46ce-b7d9-be1762fbdebb), boards Main, Right, Middle, Left.
Rig = decks-stats-page/scratch-gen (build.mjs css.mjs page.mjs stubs) in /home/user/work; base -> clone of main 234357b, prop -> worktree
.worktrees/among-overlap (branch design/among-card-overlap) = main + proposal.diff.
  ENTRY=entry-a.tsx OUTJS=<t>-a TREE=<t> node build.mjs && TREE=<t> OUT=<t>.css SRC=<tree>/src node css.mjs && node shot.mjs <t> specs_a.json
shot.mjs: spec `sel` clips to the card, `measure` writes gaps to out/report-<t>.json. fxa.tsx: 21 decks, FIX.pos left|middle|right; check.ts prints ranks.
Art: PIL png -> ../art/ao-<base|prop>-<pos>-<w>.webp q88 + sizes.json; upload_asset; blobs.json; python3 gen.py canvas ../canvas/project; publish_files patch.
