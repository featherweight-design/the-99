# Pending pattern (2026-12-08): how the frames were made
Canvas https://claude.ai/artifact/TmfmBS7gD2JycAnobejdUT (slug d8ca3803-4180-46e3-8e54-a13fceee1368), boards Main, UndoTag, Door, Audit.
Scratch /home/user/work: npm i react@19.2.4 react-dom@19.2.4 tailwindcss@4 @tailwindcss/postcss postcss esbuild tailwind-merge drizzle-orm uqr;
ln -sf $(npm root -g)/playwright node_modules/playwright; base -> main clone (52e0ab53); prop -> worktree with proposal.diff applied.
out/fonts = src/app/fonts/*.woff2; out/art = design/design_handoff_the99_card_scan/art/*.jpg; out/mana -> public/mana.
    for T in base prop; do TREE=$T node build.mjs && TREE=$T OUT=$T.css node css.mjs; done
    node shot.mjs prop specs.json && node shot.mjs base specs.json "^u-wait|^d-add-wait|^d-undo-wait|^cart"
specs use "steps" (click/key/js). Fixture: markBought held -> __answer("ok"|"fail") (ok = copy went to an older deck, row stays, stillNeeds 1);
previewRevert held -> __undo(); FIX.undo="fail" makes the revert refuse. Door frames open the row (siblings passed so art shows), All details on phones.
Crops (css px, 2x shots): u-* phone = rows y0-190 + toast y650-790 stacked; desktop = x280-1020 y0-190 + x60-560 y780-900; door = full frame;
cart phone 0-330, desktop x90-1210 y0-230; zooms in the crop script (see README art list). measure.mjs gives board heights.
python3 gen.py canvas <dir>/project | python3 gen.py repo <handoff folder>; publish_files patch.
