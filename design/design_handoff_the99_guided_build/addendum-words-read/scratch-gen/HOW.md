# Words read back as chips R1 (2026-12-20): how the frames were made
Canvas https://claude.ai/artifact/1onYfu7HqkHMzbybKd7Ven (slug 0688483c-2ad8-4880-b82c-603340185d6f), boards Main, Phone, Desktop.
Rig /home/user/work (ephemeral): these build/css/page/shot.mjs + stubs/; package.json = repo's minus @fwd-stack + esbuild/postcss (npm install --ignore-scripts); playwright symlinked from npm root -g; fonts src/app/fonts -> out/fonts.
Trees: base -> main clone (3706d2fa), prop -> worktree .worktrees/guided-words-read (branch design/guided-words-read, uncommitted) = main + proposal.diff.
  OUTJS=wr-$T ENTRY=entry-wr.tsx TREE=$T node build.mjs; ENTRY=entry-wr.tsx TREE=$T OUT=$T.css node css.mjs
  CHROME=/opt/pw-browsers/chromium-1243/chrome-linux64/chrome JS=wr-base node shot.mjs base specs_wr_base.json ; JS=wr-prop node shot.mjs prop specs_wr.json
Crops: phone full, desktop x 560..2040 -> art/wr-{base,prop}-*.webp q88; upload_asset; blobs.json; python3 gen.py ../canvas/project; publish_files patch.
