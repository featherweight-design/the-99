# Sort decks by bracket R1 (2026-12-18): how the frames were made
Canvas https://claude.ai/artifact/DQVvAZHLLfGUM4CFaha262 (slug 64759754-ddc7-4530-9e33-f311eb73bb8f), boards Main/Phone/Desktop.
Rig /home/user/work (ephemeral) from decks-stats-page scratch-gen: npm i react@19.2.4 react-dom@19.2.4 tailwindcss@4 @tailwindcss/postcss postcss esbuild tailwind-merge drizzle-orm uqr playwright;
shot.mjs launches /usr/bin/google-chrome. base/src = main ea1d35e6 src; prop = base + proposal.diff. out/fonts = src/app/fonts, out/mana -> public/mana.
entry-g.tsx = real DecksView grid (lineup null), fx.tsx brackets (reachable only: [1,2],[2],[3],[4,5],[5]), cmd.json = Scryfall commander art downloaded to out/art.
  ENTRY=entry-g.tsx OUTJS=<t>-g TREE=<t> node build.mjs && TREE=<t> OUT=<t>.css node css.mjs && node shot.mjs <t> specs_g.json (prop: specs_gp.json)
Crops -> ../art/b1-*.webp + sizes.json; upload_asset; blobs.json; python3 gen.py ../canvas/project; publish_files patch.
