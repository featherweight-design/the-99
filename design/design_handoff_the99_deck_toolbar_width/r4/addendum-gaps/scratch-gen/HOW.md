R4 addendum (two undrawn states). addendum.diff is the clean change and applies on top of ../../r4/scratch-gen/proposal.diff
(both checked against main 26e73995): group-toggle.tsx (G1: provenance spans drop md:ml-auto; GroupToggle returns null
when Notes is open with no open notes) and decklist.tsx (G2: Shopping caption line carries toolbarNote, right-aligned).
Rendered in the R4 scratch tree (main d1c34a30 + render hooks) with tb4.tsx frames G-stats/G-notes/G-notesn at
1440/1024/768/390, G-shop-1024/390, G-shop0-1024, G-768-down; render-only hook __PV stands in for pendingVersion on Shopping.
Render: as R4 HOW.md, TAG=g1 node dz/shoot.cjs G. Canvas: python3 gen.py, publish_files patch.
