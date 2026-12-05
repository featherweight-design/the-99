# How the D5 frames were made (2026-12-05)
Canvas https://claude.ai/artifact/AM8n8hYJGQGcVL3kWLKLDV (slug 4bb1eab3-1d88-48e4-8ac7-a606d9c4df60), boards Main, Versions, Precon.
Scratch /home/user/work (ephemeral). npm i react@19.2.4 react-dom@19.2.4 tailwindcss@4 @tailwindcss/postcss postcss esbuild tailwind-merge drizzle-orm;
ln -sf $(npm root -g)/playwright node_modules/playwright. base -> main 4d8b6fa checkout; prop -> worktree with proposal.diff applied (patch -p1).
out/fonts = src/app/fonts/*.woff2; out/art = c-/crop- jpgs from design/*/art (crop-ghalta, c-ghalta: small_items_10; a-mothman, c-mothman: public_landing; c-polyraptor etc: overview_stages).
    TREE=prop node build.mjs && TREE=prop OUT=prop.css node css.mjs && node shot.mjs prop specs.json [filter]   (same for base, ver|pre only)
    PIL png -> art/sm-<tree>-<id>.webp q86 (sizes.json = css px); upload_asset; urls in blobs.json
    python3 gen.py canvas canvas/project ; publish_files patch    |  python3 gen.py repo <handoff dir>
entry.tsx renders the real SynopsisModal / VersionSynopsisModal / PreconSynopsisModal; fix.art toggles the band, fix.noCard drops the commander card art too.
