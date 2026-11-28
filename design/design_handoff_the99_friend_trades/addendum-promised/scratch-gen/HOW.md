Promised cards in the trade picker (approved R2, 2026-11-28). Canvas https://claude.ai/artifact/F9gMWGVsdT4rvYxw7HMN73
- head.py = the picker-search generator's tokens, geometry, box, switch and sheet frame (addendum-picker-search/scratch-gen/gen.py lines 1-366), unchanged.
- python3 gen.py <root> --files  writes <root>/project/*.dc.html + canvas.json; images point at art/<name>.jpg (copy ../canvas/art to <root>/project/art).
  The files in ../canvas/ are that output, flattened (canvas/project/* -> canvas/*).
- previews: python3 prev.py <root>/project && node shot.js <abs project dir> Main Y1-Your-side Y2-Promise-popover T1-Their-side S1-States-and-readers
  (PNG -> webp at quality 82 for ../previews/). Prices on the boards are placeholders.
