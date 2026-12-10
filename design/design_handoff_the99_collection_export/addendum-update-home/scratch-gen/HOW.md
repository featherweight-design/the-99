# Collection update home R1 (2026-12-10): how the frames were made
Canvas https://claude.ai/artifact/ECbK2KDKUJhZkFuZAAiC9q (slug 6ae520f8-80cd-4ec6-ac42-db1123ef8124), boards Main, Menu, Icon, Tour.
Pipeline = collection-export/scratch-gen/HOW.md (scratch /home/user/work, npm deps, playwright symlink, stubs/, out/fonts, out/mana, out/art from design_handoff_the99_deck_tokens/art t-*.jpg + card_scan/art/*.jpg).
Trees: base -> clone of main f28a9cd7; prop -> worktree of main + proposal.diff (git apply).
entry.tsx: the export round's Cards page (spreadsheet part dropped) wrapped in TargetsProvider; FIX.tour mounts PageTour over COLLECTION_TOUR_STOPS (FIX.lone = update stop alone, catchUp); __act.spendPageTourAction -> {claimed:true}. shot.mjs: spec `wait` before clicks (2200 for the tour's 600ms arrive + claim).
    TREE=prop node build.mjs && TREE=prop OUT=prop.css node css.mjs && node shot.mjs prop specs.json [filter]   (base: same with TREE=base, for the TODAY frames)
PIL png -> ../art/uh-<id>.webp q86 (crops: head 1500,70,2580,180 of rest-1300; menu rows 0,1220,780,1688 of menu-390); upload_asset; urls in blobs.json; python3 gen.py canvas <dir>/project; publish_files patch.
R2 (Hugh 9:23 PM MT): the ⋯ -> labeled File chip (Sort's chip look). specs2.json = phone frames; art uh2-*; gen_r1.py is R1.
