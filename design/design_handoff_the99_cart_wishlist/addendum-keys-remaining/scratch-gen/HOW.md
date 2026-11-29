# Keys, remaining surfaces R1 (2026-11-29): how the frames were made
Scratch copy of main 2571f14 at /home/user/work (ephemeral), set up as in wishlist-sections-keys HOW.md (npm install --ignore-scripts
--legacy-peer-deps; tsconfig.json baseUrl "." with @clerk/nextjs -> dz/clerk.tsx). Commits: base = main; today = render hooks
(render-hooks-today.diff: wishlist round's hooks + `export function DemoDialog`) + render-hooks-storedview.diff (useStoredView
server snapshot reads __STORE); approved-r2 = approved-r2-proposal.diff (#3480); proposed = proposal-r1.diff.
TODAY frames: a git worktree at the "today" commit (+ storedview hook), PFX=t. PROPOSED: the main tree.
Run (DATABASE_URL=postgres://s:s@localhost/s): node dz/css.mjs; [PFX=t] npx tsx --tsconfig tsconfig.json dz/r-a.tsx [filter];
node dz/shot.cjs dz/frames-a{,t}.json. Art: /mnt/project-files/friend-share/art/*.jpg + public_landing a-/c-ashling into out/art.
webp: PIL quality 82 -> canvas files project/art/k2-{p,tp,d,td}-<surface>.webp (uploaded as /_blob assets, ids in each board's const B; relative project/art files do NOT render on the canvas).
Canvas boards: ../canvas/project/*.dc.html.
