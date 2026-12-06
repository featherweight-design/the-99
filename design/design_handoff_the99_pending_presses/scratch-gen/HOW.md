# Pending presses R1 (2026-12-05): how the frames were made
Scratch /home/user/work (ephemeral): npm init; npm i react@19.2.4 react-dom@19.2.4 tailwindcss@4 @tailwindcss/postcss postcss esbuild tailwind-merge drizzle-orm uqr;
ln -sf $(npm root -g)/playwright node_modules/playwright; ln -sfn <the-99 clone> base; copy this folder's files + stubs/ in.
out/fonts = src/app/fonts/*.woff2; out/art = design/design_handoff_the99_card_scan/art/*.jpg. No proposal diff: states are fixtures on main's components (entry.tsx FIX.state).
    TREE=base node build.mjs && TREE=base OUT=base.css node css.mjs && TREE=base node shot.mjs base specs.json [filter]
Crops (css px, 2x): ask/offer 340,200-960,860; note/edit 60,0-1060,860; gi 60,0-940,860 -> ../art/pp-<state>-<w>.webp q86, sizes.json.
upload_asset (alphabetical, 10 per call) -> blobs.json; python3 gen.py canvas <dir>/project; publish_files patch project/*.
Canvas slug ac460937-6e79-4207-8949-07830b4c048a.

R3 (2026-12-05, Waits per #3760): prop worktree branch r4 = proposal (766ad7a) + r3 (Offered dot/column, note error under field, stale banner above buttons) + r4 waits (BusyEdge on pressed button, no label swap/dim/disable) + harness cherry-pick. proposal.diff = git diff 2541aa9 HEAD~1.
Wait frames: specs *-wait-* with motion:true; shot.mjs freezes pending-sweep at currentTime 1160. Art prefix pp3- (R3 notes) and pp4- (wait frames + zooms, zoom = 2x crop of the 390 shot). fig() prefers pp4 > pp3 > pp2 > pp.

Repo copy (2026-12-06): proposal.diff rebased on main 4f3fe47 (the #3759 Trade press beside Offer kept; Offer/Offered column wraps only Offer). Frames in ../art re-rendered from that tree. Board HTML: python3 gen.py repo .. (reads ../art/sizes.json).
