# Review changes refresh R1: how the frames were made
Canvas https://claude.ai/artifact/QqpGCEbmpA3kRutArFci33. `python3 scratch-gen/gen.py .` from the handoff folder regenerates the boards from art/.
Rig (ephemeral, /home/user/work): the held-copy-ui rig (build.mjs, css.mjs, page.mjs, shot.mjs, stubs: client-side esbuild of
the real components over the real Tailwind CSS, shot with Playwright at 2x) + fx/ (fxz.tsx: the top-off canvas's Zimone
"Prime Time" deck; prices.ts: real Scryfall prices) + entry-r.tsx (ReviewChanges inside the live shell).
Trees: base = main 86d3a404 src; prop = base + proposal.diff.
  ENTRY=entry-r.tsx TREE=base node build.mjs; ENTRY=entry-r.tsx TREE=base OUT=base.css node css.mjs; node shot.mjs base specs-r.json
  OUTJS=prop ENTRY=entry-r.tsx TREE=prop node build.mjs; ENTRY=entry-r.tsx TREE=prop OUT=prop.css node css.mjs; node shot.mjs prop specs-p.json
FIX: s = v1 (brew, 99 auto; brewMoney stands in for R1's data change) | top (2 in, 2 out) | fill (85 committed + 14 auto in);
commit opens the sheet; ls the99:deck-grouping=role. Crops: crop.py -> art/r1-*.webp + sizes.json.
