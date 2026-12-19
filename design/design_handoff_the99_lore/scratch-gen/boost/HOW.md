# Lore boost R1 (2026-12-19) rig
Board Boost.dc.html on the Card of the week canvas (slug 5ab782b3-..., version 1797697488-e0eb).
Rig: /home/user/work = copy of the-99 src+public on main 3d2d2d1f, package.json without @fwd-stack, `npm install --ignore-scripts --legacy-peer-deps`,
tsconfig + dz/ from lore-weekly/scratch-gen and set-release/scratch-gen/dz (css.mjs: import "postcss"). Scratch hooks: export CardSearchContext/HelpContext, use-min-width __VW.
Base renders from /home/user/base (main src + same hooks, node_modules symlinked). Art: Nauctis cards via api.scryfall.com search (e:nau or e:nac) -> out/art c-/a-{slug}.jpg; /tmp/sr/cards.json.
MODE=base|prop npx tsx --tsconfig tsconfig.json dz/r-boost.tsx ; node dz/css.mjs ; node dz/shot.mjs dz/sp-boost.json ; dz/sp-clip.json for clips.
webp -> ../art/lb-*.webp + sizes.json, upload_asset -> ../blobs.json, python3 gen.py ../canvas/project, publish_files patch Boost.dc.html + canvas.json.
proposal.diff = src changes vs main (release-story.tsx new; release-page, release-lead, copy, feed home type, releases/page type).
