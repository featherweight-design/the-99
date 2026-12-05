# How the frames were made (2026-12-05, life tracker playtest fixes)

Scratch at /home/user/work (ephemeral): `npm i react@19.2.4 react-dom@19.2.4 tailwindcss@4 @tailwindcss/postcss postcss esbuild tailwind-merge@^3.6`,
then symlink the global playwright into node_modules (re-link after any npm i). `base/` and `prop/` are copies of main's `src/`
(prop = base + proposal.diff, `patch -p1` from a tree root). out/ holds art/ (sai, ghalta, zimone, giada, dina, rootha from
design/design_handoff_the99_small_items_10/art) and symlinks tracker -> public/tracker, mana -> public/mana, fonts -> src/app/fonts.

    TREE=prop node build.mjs && TREE=prop OUT=prop.css node css.mjs     # same for base
    node shot2.mjs prop pt.json [filter]    # -> out/shots/prop-<id>.png ; fixture log "rad" in fix.mjs
    python3 (PIL) png -> webp into art/, upload_asset to the canvas, update blobs.json
    python3 gen.py canvas <dir>/project  ;  python3 gen.py repo <addendum dir>

Spec acts: taps (n clicks on a selector), click, freeze (pause every animation at t ms; needs "motion": true).

## R2 (+N card rows act, used counters stay at 0) + playable prototype
- Prototype: esbuild ENTRY=proto-entry.tsx MIN=1 node build2.mjs; node css2.mjs; package in /home/user/proto (index.html, app.js with /tracker/ and /mana/ made relative, app.css, tracker/*.svg, mana/sprite.svg, art/*.jpg) -> publish_files to slug 7064e5d0-3673-4310-be9e-85c27c037139.
- R2 shots: node shot2.mjs r2.json -> out/shots/prop-r2-*.png; webp in ../art/; blobs.json has the /_blob urls.
- R3: r3shots.mjs (2x frames from /home/user/proto via page.route), ptest3/ptest4.mjs check the R3 behaviours.
