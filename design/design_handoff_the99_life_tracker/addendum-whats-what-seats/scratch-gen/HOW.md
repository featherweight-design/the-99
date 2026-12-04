# How the frames were made (2026-12-04)

Scratch at /home/user/work (ephemeral): `npm i react@19.2.4 react-dom@19.2.4 tailwindcss@4 @tailwindcss/postcss postcss esbuild`,
symlink the global playwright into node_modules. `base/` and `prop/` are copies of main's `src/` (prop = base + proposal.diff).
out/ holds art/ (sai, ghalta, zimone, giada, dina, rootha from design_handoff_the99_small_items_10/art) and symlinks
tracker -> public/tracker, mana -> public/mana, fonts -> src/app/fonts. stubs/ replace next/*, the server actions, Sentry and PostHog.

    TREE=prop node build.mjs && TREE=prop OUT=prop.css node css.mjs   # rerun css after any class change
    node shot.mjs prop final.json      # boards -> out/shots/prop-*.png, report out/report-prop.json (G1 hits)
    node shot.mjs prop audit.json      # every layout x size
    python3 gen.py canvas <canvas>/project ; python3 gen.py repo ..   # boards (blobs.json maps art to canvas uploads)

The guide is opened from the Menu (mid-game, badges showing); `window.__wwAudit()` returns cards, callouts and G1 hits.
