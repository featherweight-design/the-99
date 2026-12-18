# PR #3920 copy canvas (2026-12-18)
Canvas https://claude.ai/artifact/5ecc4jRmydDUgkNkWjJYuq (slug 25a50426-df3b-46e8-961d-4fa396a42dfc), boards Main (Notices), Pickers.
Rig /home/user/work (ephemeral; stats-page rig + stubs). Trees: m3920 = git worktree of origin/main, p3920 -> /home/user/impl (branch fix/rules-notice-copy).
build.mjs aliases react/react-dom to /home/user/work/node_modules (else two Reacts with impl's node_modules).
  for t in m3920 p3920; do ENTRY=entry-n.tsx OUTJS=$t-n TREE=$t node build.mjs && TREE=$t OUT=$t.css node css.mjs && node shot.mjs $t specs_n.json; done
PNG -> art/c-*.webp (base- prefix for main), upload_asset, blobs.json, python3 gen.py ../canvas/project, publish_files patch.
