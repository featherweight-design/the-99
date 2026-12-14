# Bracket verdicts R1 (2026-12-14)
Canvas https://claude.ai/artifact/GVJxkjyz24wbtYdgPAbuwV (slug 7d6cf978-3e99-49f6-805f-34d5050b8508), boards Main, Decks, Sheet.
Rig as ../../scratch-gen/HOW.md. prop worktree = main 92558d4 + proposal_bv.diff (includes canvas 1's rules-history files + rules engine).
  for T in base prop; do TREE=$T ENTRY=entry-verdict.tsx OUTJS=$T-v node build.mjs; TREE=$T OUT=$T.css node css.mjs; node shot.mjs $T specs_v.json; done
PIL png -> art/bv-*.webp (+sizes.json), upload_asset, art_bv/blobs.json, python3 gen_bv.py canvas_bv/project, publish_files patch.
Fixtures in entry-verdict.tsx use the real deckProfile builder (fast3, fast4, gc7, combo, turn1).
