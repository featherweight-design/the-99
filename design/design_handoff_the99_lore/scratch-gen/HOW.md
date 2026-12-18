# Card of the week (Lore) R1 (2026-12-14): how the frames were made
Canvas https://claude.ai/artifact/CCisWVNV3SrkaSmRTWwpNz (slug 5ab782b3-53b4-417c-b78d-50f99c591b17), boards Main, Home, Piece, Lore, Card.
Rig = life-tracker-entry SSR rig on main 92558d4: /home/user/work = copy of src, public, package.json (no @fwd-stack, no scripts), tsconfig.json here
(paths @clerk/nextjs -> dz/clerk-stub.tsx, @clerk/nextjs/server -> dz/clerk-server.ts); npm install --ignore-scripts --legacy-peer-deps.
proposal.diff = src changes vs main (includes scratch-only hooks: CardSearchContext/HelpContext exported, use-min-width __VW snapshot, credits-modal __INLINE).
Real proposal: lib/feed/kinds.ts (lore kind, default on, last lead), lib/copy/feed.ts, components/feed/feed-item.tsx (feedText lore), lib/lore/sample.ts,
components/lore/lore-piece.tsx + lore-index.tsx, lib/public/card.ts + components/public/card-page.tsx (flavor, Art by, The story).
Art: cp design/*/art/{c,a,face,crop}-*.jpg -> out/art; c-rootha/crop-rootha from design_handoff_the99_friend_decks/art (SOC printings). out/mana -> public/mana.
  DATABASE_URL=postgres://s:s@localhost/s npx tsx --tsconfig tsconfig.json dz/r-lore.tsx && node dz/css.mjs && node dz/shot.mjs dz/sp-lore.json
  crops/webp -> ../art/lw-*.webp + sizes.json; upload_asset; blobs.json; python3 gen.py canvas <root>/project; node measure.mjs (fit); publish_files patch.
Artists for STX/SOC verified from Card-Forge editions files (raw.githubusercontent.com) and the printed cards.

R2 (2026-12-14): writer byline (sample.ts writer, lore-piece/index), frames lw2-piece-*, lw2-index-* (sp-r2.json); Year board from year.py (exec in gen.py); R2 lore src in r2-src/ (proposal.diff is still R1 for these 3 files). version 1797289331-70b6.
