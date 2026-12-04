# How the frames were made (2026-12-04)

Scratch at /home/user/work (ephemeral). `npm i react@19.2.4 react-dom@19.2.4 tailwindcss@4 @tailwindcss/postcss postcss esbuild tailwind-merge drizzle-orm`
(versions from package.json), then symlink the global playwright into node_modules (npm i removes the link: relink after).
`base/src` = main's src (781da6f), `prop/src` = base + proposal.diff. out/fonts = src/app/fonts/*.woff2, out/mana -> public/mana.
build.mjs stubs next/*, Clerk, Sentry, PostHog, db, and turns every `*actions` module into a proxy that exports its names.

    TREE=prop node build.mjs && TREE=prop OUT=prop.css node css.mjs     # css after any class change
    node shot.mjs prop specs.json [filter]                              # out/shots/prop-<id>.png; widths of [data-chip-row] in out/report-prop.json
    python3 -c '...PIL webp...'                                          # out/shots -> art/*.webp (q88)
    upload art with upload_asset (10 per call), add urls to blobs.json
    python3 gen.py canvas <canvas>/project ; publish_files patch to the canvas

Boards: entry.tsx renders FilterBar (Collection, sheet via clicking Filters), DeckFilterSheet, the Commanders FilterSheet, SetGridView.
