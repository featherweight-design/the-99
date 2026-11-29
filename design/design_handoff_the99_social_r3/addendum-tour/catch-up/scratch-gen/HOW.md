# Catch-up stop R1 (2026-11-29): how the boards were made
Builds on the walkthroughs generator (/mnt/project-files/help-panels/scratch-gen, approved R6).
Root: copy help-panels/canvas to <root>/project, help-panels/scratch-gen to <root>/gen and its src/ to <root>/src;
add face-giada.jpg and art-sai.jpg from design/design_handoff_the99_friend_decks/art to <root>/project/art; put these scripts in <root>/gen.
1. python3 gen/catchups.py <root>  (HTML states: /friends with a first friend + empty Pods; Colin's page on Decks with one deck)
2. cd /tmp && node <root>/gen/render_catchups.js <root>  (2x PNGs + src/cu-cuts.json)
3. python3 gen/gen_cu.py <root>  (composes art/v-cu-*.webp, writes Main/Card/Surfaces + canvas.json; removes R6 boards from <root>/project)
Spares frames reuse R6's v-sd-0 / v-sp-0. Previews: node gen/shot.js <root>/project <out> Main.dc.html Card.dc.html Surfaces.dc.html
Publish: copy project/ into the scratchpad (Artifact root must be under scratchpad or cwd), url https://claude.ai/artifact/PrXQFt7dqyYWskZae3gAhK.
