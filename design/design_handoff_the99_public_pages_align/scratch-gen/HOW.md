# Public pages aligned R1 (2026-12-19): how the frames were made
Canvas https://claude.ai/artifact/8gjqxdwibNG4PrkZceVzP8 (slug 3e3c619b-93c6-4d3e-8631-df68d4b37317), boards Main, Card, Commander, Deck.
Rig = public-deck-link/scratch-gen rig (/home/user/work): copy its files + these over it. base = symlink to clone (main 86d3a404); prop = git worktree + proposal.diff (branch design/public-pages-align, local only).
Art: fetch.py (Scryfall named API -> out/art/c-*.jpg + a-*.jpg, fx/sf.json) + design/**/c-*.jpg from fx/art.txt; regenerate fx/art.txt = ls out/art.
css.mjs rewrites every relative @import in globals.css. shot.mjs sets img loading eager and scrolls the page before the shot (lazy tiles).
  for T in base prop; do ENTRY=entry-pub.tsx TREE=$T OUTJS=$T node build.mjs; ENTRY=entry-pub.tsx TREE=$T OUT=$T.css node css.mjs; node shot.mjs $T specs_pub.json; done
PNG -> art/a1-*.webp (+ head crops x60-900 y1180-1720 @2x), upload_asset (copy files under /home/user first; /mnt/attach paths are refused), ids -> blobs.json, python3 gen.py <dir>/project, publish_files patch.
