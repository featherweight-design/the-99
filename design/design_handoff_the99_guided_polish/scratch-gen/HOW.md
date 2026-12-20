# Guided polish R1 (2026-12-20): how the frames were made
Canvas https://claude.ai/artifact/C98fcNQtbfjRcmvZmuWYqy (slug 5a373316-d2a2-4a2b-b63c-e9282f7b963c), boards Main, Sheet, Deck, Ready.
Rig /home/user/work: these build/css/shot/page files + held-copy-ui stubs; node_modules = repo package.json minus @fwd-stack + esbuild playwright postcss (npm install --ignore-scripts). Fonts src/app/fonts -> out/fonts. page.mjs takes fix.theme (default kamigawa, Hugh's).
Trees: base -> main clone (4374c0cf), prop -> base + proposal.diff (worktree .worktrees/guided-polish).
  OUTJS=gs-$T ENTRY=entry-gs.tsx TREE=$T node build.mjs; ENTRY=entry-gs.tsx TREE=$T OUT=$T.css node css.mjs; cp out/gs-$T.js out/$T.js; node shot.mjs $T specs.json
  ledger: OUTJS=led-$T ENTRY=entry-led.tsx ...; JS=led-$T node shot.mjs $T specs_led_$T.json ; Ready: entry-rd.tsx, specs_rd_$T.json
CHROME=/opt/pw-browsers/chromium-1243/chrome-linux64/chrome. Crops -> art/gp-{base,prop}-*.webp, upload_asset, blobs.json, python3 gen.py ../canvas/project, publish_files patch.
