# D10 Rule 0 from Home game start (2026-12-05): how the boards were made
Scratch /home/user/work (ephemeral): cp src public package.json tsconfig.json from main b847755; drop @fwd-stack deps; npm install --ignore-scripts --legacy-peer-deps.
Scratch-only hooks: export HelpContext (help-root.tsx) and CardSearchContext (card-search.tsx). Proposal = proposal.diff (copy DRAFTs, BackLink home, GuestSeat, TableBody guests/fromHome).
Art: design/design_handoff_the99_game_start/art/{ghalta,giada,gisa,sai}.jpg + collection-refresh scratch art + design/*/art/face-*.jpg -> out/art.
Build: files here into work/dz; node dz/css.mjs; node dz/build.mjs [entry|sheet|setup] (esbuild iife, "use server" files auto-stubbed, node:/@clerk/neon stubbed);
node dz/playshot.mjs dz/sp.json (table page, __T fixture T2/T10) and dz/sp2.json (decks step + tracker setup). Shots 2x -> art/rz-*.webp q86, upload_asset, blobs.json.
python3 gen.py canvas ../canvas/project ; publish_files patch.
