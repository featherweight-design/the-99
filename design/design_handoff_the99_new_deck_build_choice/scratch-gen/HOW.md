# New deck build options R1 (2026-12-20): how the frames were made
Canvas https://claude.ai/artifact/Laaui338mxft4pqvMfoczb (slug 9e8e1372-14a5-487f-8fa8-84633ff1d948), boards Main, Phone.
Rig /home/user/work (ephemeral): build/css/page/shot.mjs + stubs from card-tags/scratch-gen; node_modules = symlinks into the-99's
pnpm install (fwd-stack-cloud recipe) + nm/esbuild -> .pnpm/esbuild@0.25.12, nm/postcss -> .pnpm/postcss@8*. css.mjs rewrites every
globals.css relative @import to an absolute path (release-fx.css was new). Trees: base = worktree of origin/main 4374c0cf, prop = base + proposal.diff.
Art: python3 -I fetch.py names.txt out/art fx/cards.json (Scryfall). out/fonts = src/app/fonts, out/mana -> public/mana.
  ENTRY=entry-p.tsx OUTJS=<t> TREE=<t> node build.mjs && ENTRY=entry-p.tsx TREE=<t> OUT=<t>.css node css.mjs && node shot.mjs <t> specs.json (specs2: phone sheet, specs3: desktop rows with name)
Crops -> ../art/n1-*.webp + sizes.json, upload_asset, blobs.json, python3 -I gen.py ../canvas/project, publish_files patch.
