# Rules history R1 (2026-12-14): how the frames were made
Canvas https://claude.ai/artifact/2Xe3Momcc7tPiQGqQ9DPrr (slug 0c604764-d8e7-4717-9564-37986b845aa3), boards Main, Page, Notices.
Rig = decks-stats-page/scratch-gen in /home/user/work (+ stubs/next-font.ts, build.mjs resolves next/font/local). base -> clone of main 92558d4; prop = worktree branch design/rules-history + proposal_rh.diff (git apply).
out/art = design_handoff_the99_public_landing/art/*.jpg + discovery_onboarding/r4/art/dogmeat-face.webp (entry overrides creatorNoteCopy.face). out/about -> public/about.
  ENTRY=entry-rules.tsx OUTJS=prop-r TREE=prop node build.mjs && TREE=prop OUT=prop.css SRC=/home/user/work/prop/src node css.mjs && node shot.mjs prop specs_r.json
  (css.mjs gains @source entry-rules.tsx). PIL png -> art/rh-*.webp + sizes.json; upload_asset; blobs.json; python3 gen_rh.py canvas/project; publish_files patch.
R2 2026-12-14: PageR2 board added (gen_rh2.py, specs_r2.json, FIX.r2 deck moves). proposal diff now in verdicts/scratch-gen/proposal_bv.diff (canvas 1 R2 + canvas 2).
