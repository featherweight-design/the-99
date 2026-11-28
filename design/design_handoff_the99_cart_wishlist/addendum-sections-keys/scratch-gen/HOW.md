# Wishlist sections + keys on Collection's grid, R1 (2026-11-28): how the frames were made
Scratch copy of main eb415ab at /home/user/work (ephemeral): src, public, package.json minus @fwd-stack (+tsx, postcss,
override @tanstack/query-core 5.108.2); npm install --ignore-scripts --legacy-peer-deps. tsconfig.json at the root replaced
by scratch-gen/tsconfig.json (paths @clerk/nextjs -> dz/clerk.tsx). Commit "base" = main, "proposal" = proposal.diff,
then render-hooks.diff uncommitted (use-min-width reads globalThis.__VW; HelpContext/CardSearchContext/SwapToolsContext
exported; useStoredKeys server snapshot reads globalThis.__STORE; FriendSparesProvider seeds from __SPARES/__ASKS).
Run (DATABASE_URL=postgres://s:s@localhost/s): node dz/css.mjs; npx tsx --tsconfig tsconfig.json dz/r-wl.tsx | r-deck.tsx | r-more.tsx;
node dz/shot.cjs dz/frames-{wl,deck,more}.json. "Today" frames: copy of the tree with the proposal files at base, PFX=t.
Art: friend-share/art/*.jpg + public_landing a-ashling/c-ashling into out/art. Crops -> art/*.webp (uploaded to the canvas as /_blob).
Canvas (Design type): https://claude.ai/artifact/KHfHWAH5h48YpW7JHmFjVX ; boards in canvas/ (hand-written).
