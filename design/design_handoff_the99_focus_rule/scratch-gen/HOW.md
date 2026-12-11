# Focus rule R1 (2026-12-11): how the frames were made
Canvas https://claude.ai/artifact/KGRAhgUrNPTXNVhKKyRvR1 (slug 93eb8bc9-085c-4b9c-a2cc-9c92dd6c4ce4), 8 boards.
Rig = decks-stats-page scratch-gen (build.mjs css.mjs page.mjs stubs) in /home/user/work; base -> main 007834cf clone, prop -> worktree
.worktrees/focus-rule (branch design/focus-rule) = main + proposal.diff. out/fonts from src/app/fonts; out/art from design_handoff_the99_card_scan/art (gisa.jpg).
  TREE=<t> node build.mjs && TREE=<t> OUT=<t>.css node css.mjs && [THEME=phyrexia] node shot2.mjs <t> [filter]
entry.tsx renders the shipped components (ComboPartnersDetail, DismissButton, QuickFilterStrip, SegmentedSwitch, WaysGroup, PreconTile, SearchField, Primary/GhostButton).
shot2.mjs: per targets.json target x state (rest, held = mouse down, after = released, key = Shift then el.focus()), clips its section; writes the ring box per frame to out/ring-<tree>-<theme>.json.
fv.mjs: checks Chromium's focus-visible after a pointer-closed panel returns focus (none).
Art: PIL png -> ../art/fr-<tree>[-theme]-<w>-<target>-<state>.webp q86 + sizes.json; python3 gen.py keys lists the used ones; upload_asset; blobs.json; python3 gen.py canvas ../canvas/project; publish_files patch.
