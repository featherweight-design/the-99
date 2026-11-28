# Tuning intro R1 (2026-11-28): how the boards were made
Hand-drawn over the deck details refresh kit: gen_dd.py and kit_games.py are copies from
design/design_handoff_the99_deck_details_refresh/scratch-gen/ (gen.py execs gen_dd.py up to its boards section).
Run: mkdir -p <root>/project/art; copy fonts + p-top.png, p-tabbar-decks.png, rail-decks.png, c-heartless-act.jpg (R2 also c-bloodline-keeper, c-swords, c-arlinn from design_handoff_the99_suggested_changes_v2/art, c-ashling) from
design_handoff_the99_deck_details_refresh/art into <root>/project/art; python3 gen.py <root> (writes project/*.dc.html, canvas.json, copy.json).
Previews: node shot.js <root>/project <outdir> Main.dc.html Desktop.dc.html Phone.dc.html (run from a dir where require('playwright') works, e.g. /tmp).
Publish: Artifact publish url https://claude.ai/artifact/28KPwLczF3RscGfBfHxvrS, root=<root>, files project/... (canvas.json only when the layout changes).
