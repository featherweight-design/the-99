# Combos not live in the deck R1 (2026-12-18): how the frames were made
Canvas https://claude.ai/artifact/28nmpwBaTvcrLaTmb7SWfF (slug 092f8db7-a29f-49c0-bc8f-4f42f48d8046), boards Main/Sheet/Phone.
Rig /home/user/work (ephemeral) from deck-sort-bracket scratch-gen + next/font/local stub (rules-history stubs). npm i react@19.2.4 react-dom@19.2.4 tailwindcss@4 @tailwindcss/postcss postcss esbuild tailwind-merge drizzle-orm uqr playwright.
base = clone of main 3d3b9810; prop = base + proposal.diff. out/fonts = src/app/fonts. cards.json/out/art from Scryfall (art.py), combos.json from Spellbook bulk (pick.py; bulk json.commanderspellbook.com/variants.json.gz).
  for T in base prop; do TREE=$T ENTRY=entry-c.tsx OUTJS=$T-c node build.mjs; TREE=$T OUT=$T.css node css.mjs; node shot.mjs $T specs_c.json; done
  (css.mjs @source adds entry-c.tsx; shot.mjs passes tree into FIX). PIL png -> art/cn-*.webp + sizes.json; upload_asset; blobs.json; python3 gen.py canvas/project (needs art/ beside gen.py); publish_files patch.
measure.py / shapes.py / tiers.py = the 3,337 split in the doc.
