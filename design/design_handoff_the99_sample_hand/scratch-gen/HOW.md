# Sample hand with land odds R1 (2026-12-17): how the frames were made
Canvas https://claude.ai/artifact/2E7Uu1Gvvu6oTQogkYiovV (slug 09edcd3d-1ab2-4078-a96e-2c1adf54218e), boards Main, Phone, Desktop.
Rig /home/user/work (ephemeral): copy this folder in; base = main 92558d45 src; node_modules = repo package.json minus @fwd-stack + esbuild playwright postcss, npm install --ignore-scripts.
Art: environment now allows cards.scryfall.io + api.scryfall.com; `node names.mjs && python3 fetch_art.py` pulls real `normal` images for every fixture card into out/art (fx/art.txt = ls out/art). a-zimone.jpg from design/**.
Proposal: worktree .worktrees/sample-hand-proposal (branch design/sample-hand-proposal, local only); `bash rebuild.sh` diffs it -> proposal.diff -> prop tree -> bundle + css.
Shoot: node shot.mjs prop specs.json [filter]; base frames: TREE=base build/css then node shot.mjs base specs.json today. FIX.seed seeds Math.random (seed 1 = 3-land hand), FIX.body=stats, FIX.few=N.
PNG -> art/h1-*.webp q86 + sizes.json, upload_asset -> blobs.json, python3 gen.py <outdir>, publish_files patch.

R2 (2026-12-17): board R2.dc.html (D1 Moment M17 on Stats segment, D2 Mana Balance door). Frames h2-*: node shot.mjs prop specs2.json (FIX.moment, FIX.view tuning + FIX.hang on profile reads). proposal.diff now includes R2 wiring. look2.mjs checks R2 board height.
R3 (2026-12-18): header button. specs3.json (d/t/p/w head|plain|press), art h3-*, board R3.dc.html; look3.mjs.
R4 (2026-12-18): icon redraw + worded desktop button with container tiers; probe4.mjs <tree> prints header row state every 4px 768-1600; board R4, art h4-*.
