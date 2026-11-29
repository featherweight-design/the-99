Wanted cards in the trade picker (approved R1, 2026-11-29). Canvas https://claude.ai/artifact/JBedN18pSgAqDm34o1aete
- head.py = the picker-search generator (addendum-picker-search), promised.py = the promised addendum's helpers (addendum-promised/scratch-gen/gen.py lines 11-164), both unchanged. blobs.json is an empty stub head.py reads.
- python3 gen.py <root> --files  writes <root>/project/*.dc.html + canvas.json; images point at art/<name>.jpg (copy ../canvas/art to <root>/project/art).
  The files in ../canvas/ are that output, flattened (canvas/project/* -> canvas/*).
- previews: python3 prev.py <root>/project && node shot.js <abs project dir> Main W1-Their-side W2-Same-chip
  (PNG -> webp at quality 82 for ../previews/). Prices on the boards are placeholders.
