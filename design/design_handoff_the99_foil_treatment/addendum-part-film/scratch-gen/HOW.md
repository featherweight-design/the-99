# How the frames were made (2026-12-11)
Rig = shell-motion-foil scratch-gen, in /home/user/work; base/src = main 65845729 src (the film value is server-side, so one tree renders both rules).
npm i react@19.2.4 react-dom@19.2.4 tailwindcss@4 @tailwindcss/postcss postcss esbuild tailwind-merge drizzle-orm uqr; ln -sf $(npm root -g)/playwright node_modules/playwright
out/fonts = src/app/fonts; out/art = design_handoff_the99_card_scan/art/*.jpg + design_handoff_the99_deck_tokens/art/t-*.jpg; out/mana -> public/mana.
entry.tsx: F(card, foilCopies, etched?, otherPrinting?) sets `foil` by FIX.rule: "sole" (main) or "held" (proposed).
  TREE=base node build.mjs && TREE=base OUT=base.css node css.mjs && node shot.mjs base specs2.json
  python3 mk.py (crops -> art/pf-*.webp + sizes.json); PF_ROOT=<folder> HELPERS=<token-scan-manage gen.py> python3 gen.py repo <folder>
