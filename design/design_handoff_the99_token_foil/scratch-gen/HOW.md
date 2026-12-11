# Token foil R1 (2026-12-11): how the frames were made
Canvas https://claude.ai/artifact/UcgiWTWahp44wDorWrHMSe (slug dfa2405c-7169-4917-afb4-1460a4b8338f), boards Main, Sheet, Tiles, Details.
Rig = token-scan-manage scratch-gen (build.mjs css.mjs page.mjs shot.mjs stubs) in /home/user/work; base/src = main 007834cf src, prop/src = base + proposal.diff.
npm i react@19.2.4 react-dom@19.2.4 tailwindcss@4 @tailwindcss/postcss postcss esbuild tailwind-merge drizzle-orm; ln -sf $(npm root -g)/playwright node_modules/playwright
out/fonts = src/app/fonts; out/art = design_handoff_the99_deck_tokens/art/t-*.jpg + design_handoff_the99_card_scan/art/*.jpg; out/mana -> public/mana.
  TREE=prop node build.mjs && TREE=prop OUT=prop.css node css.mjs && node shot.mjs prop specs.json [filter]   (base: specs_b2.json)
entry.tsx: FIX.tree prop|base, FIX.tre/thp/gob/ele = [total, foil]; Elemental's printing is nonfoil-only. shot.mjs clicks soft-fail (MISS).
Art: python3 make_art.py -> art/tf-*.webp + sizes.json; upload_asset; blobs.json; TF_ROOT=<dir with blobs.json, art/> python3 gen.py canvas <out>; publish_files patch.
Harness artifact: "Showing 0 of 8" / sort-row "0" (cropped out); not app behaviour checked.
R1b (2026-12-11, part-foil film in details): prop tree rebuilt from main cac05b76 (base2) + proposal.diff (now incl. tokens/detail.ts finishes + hasOwnArt, deck-printings.ts held foil). Re-shot only det-* and saved-* (node shot.mjs prop specs.json "det-|saved") plus specs_film.json (phone teaser with art: det-{none,part,all}-art-390). The saved specs log a MISS on the final Close click; the frame is still the reopened details with toast.
