# Deck page toolbar width R1 (2026-12-04): how the frames were made
Scratch per /mnt/project-files/loading-states/scratch-gen/HOW.md (copy src/public/package.json/lockfile/tsconfig, pnpm install
--ignore-scripts, postcss symlink, dz/ files from loading-states + these, harness.py + harness2.py, commit "harness").
Apply render-hooks.diff (__DRAFT note, __PC pending map in decklist; __LOCK in lock-cards; __ASK in clear-auto) and add
`useState(!!(globalThis as any).__ASK)` to group-toggle keepAsking. Apply proposal.diff (group-toggle.tsx only).
fx.tsx/shoot.cjs here take a per-frame width `w`. Render: `tsx --tsconfig tsconfig.render.json dz/tb.tsx; node dz/css.mjs;
TAG=prop node dz/shoot.cjs`; base = HEAD group-toggle. `node dz/m.cjs TB-1300:1300` prints cluster widths/tops.
Crops: css y 95..500 of each shot -> art/*.jpg; upload_asset to canvas, blobs.json, `python3 gen.py` -> project/.
Canvas: https://claude.ai/artifact/HctL7Wn1iux7WeTu2UJ37n (slug 8694e229-e818-4f08-a522-4370f07f2bc9)
