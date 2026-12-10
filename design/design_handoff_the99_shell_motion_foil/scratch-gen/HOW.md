# Shell motion + Collection foil (2026-12-10): how the frames were made
Canvas https://claude.ai/artifact/FKGjwuBWCoqEyg4EDPM5m8 (slug 73ed078d-6a0a-43ae-a826-36c3ec24284f), boards Main, Nav, Header, Foil.
Prototype https://claude.ai/artifact/JPu6T6G55FBFJw7evCniqx (slug 8cddd2ff-19e4-4e75-abf6-45d3f092a6f3): index.html + app-base/app-prop.html
loading pbase.js / pprop.js (minified esbuild bundles of proto.tsx / proto-prop.tsx) + base.css / prop.css + fonts/ + art/.
Scratch /home/user/work (ephemeral): npm i react@19.2.4 react-dom@19.2.4 tailwindcss@4 @tailwindcss/postcss postcss esbuild tailwind-merge drizzle-orm uqr;
ln -sf $(npm root -g)/playwright node_modules/playwright (re-link after every npm i). base/src = main f28a9cd7 src; prop/src = base + proposal.diff.
out/fonts = src/app/fonts; out/art = card_scan/art/*.jpg + deck_tokens/art/t-*.jpg + loading-states/scratch-gen/art (deck art); out/mana -> public/mana.
stubs/next-navigation.ts is a tiny router store (usePathname subscribes; window.__go/__setPath); next-link stub calls __go.
fxd/deckfx.tsx = loading-states fixture (DECK, SUGS) with relative art paths.
  Foil:   TREE=prop node build.mjs && TREE=prop OUT=prop.css node css.mjs && node shot.mjs prop specs_foil.json   (same for base)
  Motion: MIN=1 ENTRY=proto-prop.tsx OUTJS=pprop TREE=prop node build.mjs; MIN=1 ENTRY=proto.tsx OUTJS=pbase TREE=base node build.mjs
          node film.mjs <base|prop> <navphone|navrail|navphone-cancel|navrail-cancel|header|dock> <prefix>   (pauses document.getAnimations(), steps currentTime)
  Art:    python3 make_art.py (-> ../art/*.webp + sizes.json); upload_asset; blobs.json; python3 gen.py canvas <dir>; publish_files patch.
