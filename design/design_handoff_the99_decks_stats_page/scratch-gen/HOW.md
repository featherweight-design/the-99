# All-decks Stats page R1 (2026-12-10): how the frames were made
Canvas https://claude.ai/artifact/MLVAuYtzZNnbm4md8yLKvT (slug a4af4404-cc94-42d4-92c8-60bd17a6467c), boards Main, Desktop, Phone, Pips.
Scratch /home/user/work (ephemeral): npm i react@19.2.4 react-dom@19.2.4 tailwindcss@4 @tailwindcss/postcss postcss esbuild tailwind-merge drizzle-orm uqr;
ln -sf $(npm root -g)/playwright node_modules/playwright. base/src = main 5541f809 src; prop = git worktree of main + proposal.diff (git apply).
out/fonts = src/app/fonts; out/mana -> public/mana. Copy this folder's files + stubs/ into /home/user/work.
page.mjs maps .font-serif to Liberation Serif (Times stand-in: Shell titles are Tailwind's default serif, Times on a Mac).
  Page:     TREE=<base|prop> node build.mjs && TREE=<t> OUT=<t>.css node css.mjs && node shot.mjs <t> specs_<t>.json
  Matchups: ENTRY=entry-m.tsx OUTJS=<t>-m TREE=<t> node build.mjs && node shot.mjs <t> specs_m.json
  Art: python3 make_art.py (then the m-* crops, see gen history) -> ../art/*.webp + sizes.json; upload_asset; blobs.json; python3 gen.py canvas <dir>; publish_files patch.
fx.tsx: 18 decks (9 played over ~5 months, 9 never), shared + collection rows. entry.tsx renders the real shell + DecksView with ?view=stats.
- R2 (2026-12-10): shot.mjs 'full' sets the viewport to scrollHeight (no fullPage), so the fixed phone tab bar stays at the foot. R2 art r2-prop-p-*.
- R3 (2026-12-10 style pass): per-deck Stats tab frames from entry-d.tsx: ENTRY=entry-d.tsx OUTJS=<t>-d TREE=<t> node build.mjs && node shot.mjs <t> specs_d.json (spec 'jsx' picks <t>-<jsx>.js). Art r3-*.
