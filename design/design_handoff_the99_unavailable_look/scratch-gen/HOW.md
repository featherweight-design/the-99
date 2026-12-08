# Unavailable look R1 (2026-12-08): how the frames were made
Canvas https://claude.ai/artifact/1iW8EURonRrooyhLcGT1ZJ (slug 05cb717c-298f-472c-8edb-0c402db5c6f1), boards Main, Frames.
Scratch /home/user/w3: base -> worktree .worktrees/base-8406 (main 8406e772), prop -> .worktrees/unavailable-look (branch design/unavailable-look) = main + proposal.diff. node_modules -> /home/user/work/node_modules; out/fonts, out/art linked from w2.
    for T in base prop; do TREE=$T node build.mjs && TREE=$T OUT=$T.css node css.mjs; done
    node shot.mjs base specs.json; node shot.mjs prop specs.json   (dspecs.json = dialog crops)
entry.tsx: specimen of real PrimaryButton/GhostButton/accent button/text press/OptInCheckbox (Ready/Unavailable/Waiting), kind dialog = FolderCreateDialog empty.
aa.py = contrast table (opacity over --bg/--surface/--elevated, six themes).
webp: PIL quality 88, prefix ul-; python3 gen.py canvas <dir>/project | gen.py repo <handoff>; publish_files patch.
