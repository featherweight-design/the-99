# Undim filter chassis + life tracker R2 (2026-12-08, approved): how the frames were made
Canvas https://claude.ai/artifact/LqAwLZjjjatN8CT1VfFiP6 (slug a0977594-c64a-414e-9ddd-47cb34f529d5), boards Main, Chassis, Tracker.
R2 shots carry a -r2 suffix (art/*-r2.webp); R1 K5 frames are not in this folder (rejected).
Scratch /home/user/w2 (ephemeral): node_modules -> /home/user/work/node_modules (react 19.2.4, tailwind 4, esbuild, playwright symlink; see pending-pattern HOW.md).
base -> main clone (2f62ebf6), prop -> worktree .worktrees/undim-chassis-tracker (branch design/undim-chassis-tracker) = main + proposal.diff.
out/art = card_scan art jpgs + deck_tokens t-*.jpg; out/mana -> public/mana; out/tracker -> public/tracker; out/fonts.
    for T in base prop; do TREE=$T node build.mjs && TREE=$T OUT=$T.css node css.mjs; done
    node shot.mjs prop specs.json; node shot.mjs prop tspecs.json; (base same)   # ~3 min, run in background
entry.tsx: FIX.kind cards (real CollectionBrowser; FIX.search url, FIX.withheld names -> rows marked withheld, /api/collection-fields hangs so the list stays busy),
track (PlaySurface; shot.mjs builds log from fix.mjs + spec.track.more; FIX.hangSave holds saveTableResultAction), who (WhoSheet, 5 friends seated = full).
Specs carry `zooms` (selector + pad) -> out/shots/<tree>-<id>--<name>.png. Webp conversion script inline in the thread (phone tracker zooms rotate(90)).
python3 gen.py canvas <dir>/project | python3 gen.py repo <handoff>; publish_files patch.
