# Token scan pick addendum (2026-12-11): how the frames were made
Canvas https://claude.ai/artifact/NC4kNpPWA1rBQog2LJ1rwt (token-scan-manage canvas), board ScanPick.dc.html (version 1797003047-1fff).
Real AddCardsSheet + real ScannerView on main cac05b76 + proposal.diff; only CardScanner (camera/models) is stubbed
(stubs/card-scanner.tsx -> globalThis.__Scanner = StubScanner in entry.tsx, which fills the list through the sheet's own onAdd).
Scratch /home/user/work (ephemeral): npm i react@19.2.4 react-dom@19.2.4 tailwindcss@4 @tailwindcss/postcss postcss esbuild tailwind-merge drizzle-orm;
ln -sf $(npm root -g)/playwright node_modules/playwright; ln -s <worktree with proposal.diff applied> prop.
out/fonts = src/app/fonts/*.woff2; out/art = design_handoff_the99_deck_tokens/art/t-*.jpg + design_handoff_the99_card_scan/art/*.jpg; out/mana -> public/mana.
    TREE=prop node build.mjs && TREE=prop OUT=prop.css node css.mjs && node shot.mjs prop specs.json [filter]
    PIL png -> ../art/sp-<id>.webp q86 (sizes.json css px); upload_asset to the canvas; urls in blobs.json
    python3 gen_sp.py canvas ../canvas ; publish_files patch project/ScanPick.dc.html + canvas.json
    python3 gen_sp.py repo <handoff addendum dir>  (art/ relative)
Scryfall is blocked by the proxy here: only Treasure, Goblin, Elemental, Thopter token arts exist, so the picks use those.
pnpm install fails here (private fwd-stack dep 403), so typecheck/lint did not run on proposal.diff; esbuild compiled it.
