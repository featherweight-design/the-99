# Set release R1 rig (2026-12-18)
Base: /mnt/project-files/new-cards-decks/scratch-gen/rig (shell.tsx, fix.tsx, fits.ts, shot.mjs, css.mjs, page.mjs, clerk stubs), work dir = copy of the-99 src+public on main ea1d35e6, node_modules symlinked to a pnpm-installed clone (fwd-stack pin workaround, see fwd-stack-cloud memory).
- apply proposal.diff to src (new: lib/copy/release.ts, components/release/{release-hero,release-page,release-lead}.tsx; edits feed kinds/copy/home, lead-story.tsx; scratch hooks: CardSearchContext/HelpContext exports, use-min-width __VW).
- dz/fix.tsx here has permits [3] (brackets update made [4] throw); css.mjs imports postcss by absolute .pnpm path.
- Art: Nauctis cards from api.scryfall.com (curl) into out/art c-/a-{slug}.jpg; svgs.scryfall.io blocked (set icon = blank disc).
- Render: DATABASE_URL=postgres://s:s@localhost/s npx tsx --tsconfig tsconfig.json dz/r-release.tsx ; node dz/css.mjs ; node dz/shot.mjs dz/sp-rel.json
- Shots -> ../art/sr-*.webp (settings shots: empty push-device box cut out). Canvas: python3 gen.py ../canvas/project ; node dz/measure.mjs <dir> for board heights.

## R2 (2026-12-18)
- Buy link: src/components/stores/buy-precon.tsx (copy here) + storeProductUrl in lib/stores/links.ts + storeCopy.buyDeck/buyDecks; wired into release-page precons block and open-precon-view header. Render dz/r-precon.tsx, shots dz/sp-r2.json (StoreProvider canChange).
- Reveal stills: node dz/r2shots.mjs (prototype in ../reveal-options) -> /tmp/r2 -> art/sr2-*.webp. Boards Reveal + Buy in gen.py.
