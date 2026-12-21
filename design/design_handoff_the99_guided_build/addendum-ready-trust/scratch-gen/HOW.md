# Guided Ready trust + theme picks R1 (2026-12-21): how the frames were made
Canvas https://claude.ai/artifact/DVKFLVqkWm8GzzSCu8yLN1 (slug 6521bc15-5f38-4dca-94ae-625721a9f95e), boards Main/Ready/Strategy.
Rig /home/user/work (ephemeral): build/css/page/shot.mjs + stubs/ (from held-copy-ui); package.json = repo's minus @fwd-stack + esbuild/postcss (npm install --ignore-scripts); node_modules/playwright -> /opt/node22/lib/node_modules/playwright; fonts src/app/fonts -> out/fonts; card-art -> out/art.
Trees: base -> main clone (edead354), prop -> worktree .worktrees/guided-ready-trust (branch design/guided-ready-trust) = main + proposal.diff.
  OUTJS=rd-$T ENTRY=entry-rd.tsx TREE=$T node build.mjs ; OUTJS=gs-$T ENTRY=entry-gs.tsx TREE=$T node build.mjs
  cat entry-rd.tsx entry-gs.tsx > entry-all.tsx; ENTRY=entry-all.tsx TREE=$T OUT=$T.css node css.mjs
  CHROME=/opt/pw-browsers/chromium-1243/chrome-linux64/chrome JS=rd-$T node shot.mjs $T specs_rd.json ; JS=gs-$T node shot.mjs $T specs_gs.json
  python3 -I crop.py out/shots/X.png art/rt-X.webp (phone: collapses the sheet's empty middle; desktop: dialog box)
upload_asset -> blobs.json; python3 gen.py canvas/project; publish_files patch.
