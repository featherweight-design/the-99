# Loading and busy states R2 (2026-12-04): how the frames were made
Scratch at /home/user/work (ephemeral): copy main's src, public, package.json (drop @fwd devDeps, prepare/postinstall), lockfile,
tsconfig; `pnpm install --ignore-scripts --no-frozen-lockfile`; symlink node_modules/postcss -> .pnpm/postcss@8.5.32/..., and
node_modules/@tailwindcss/postcss. Copy these files to dz/, tsconfig.render.json from collection-refresh/scratch-gen to the root.
git init, commit "base"; `python3 dz/harness.py . && python3 dz/harness2.py .` (render hooks: __PROFILE __SYN __GATE __HOLD in
builder-shell, __SPOT/__EAGER in moment-bubble, __PENDING/__FAILED in start-precon), commit "harness". Apply proposal.diff
(the git diff against that commit; analysis-skeleton.tsx is new). Art: art/ -> out/art (Ghalta, Polyraptor, Avenger, Zimone).
Render: `bash dz/all.sh prop` (lb = Analysis tab states, mo = moments, sp = Start the deck), `git stash; bash dz/all.sh base; git stash pop`.
`node dz/measure.cjs AN-desk OL-desk` prints each box's top/height (skeleton must match loaded). `python3 crops.py` (from out/shots)
-> canvas art; upload_asset, blobs.json, `python3 gen.py` writes the boards. Canvas: https://claude.ai/artifact/EGELiKgH34GngBdfDqSn2m

R2 notes: `proposal.diff` here is the clean diff against main (no render hooks). Apply it first, then
`python3 dz/harness.py . && python3 dz/harness2.py .`: the result matches the rendered tree byte for byte. `fo.tsx` / `fo.sh`
shoot the Into focus frames (FA/FB/FC). `mo.tsx` places a bubble relative to its offsetParent (<main>), not the page.
Fixture art (`a-*`, `c-*`) is cropped from design/*/art (Ghalta, Polyraptor, Avenger of Zendikar, Zimone); copy it to out/art.
`gen.py` writes canvas boards with /_blob URLs from blobs.json; the boards in this folder have them rewritten to art/.
