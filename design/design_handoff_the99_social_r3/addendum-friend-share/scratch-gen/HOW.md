# Regenerating the boards

Reference only: never imported by the app.

- `python3 gen.py <out-dir>` writes every board for the canvas (images as the canvas's `/_blob/<id>` uploads).
- `python3 gen.py <out-dir> --files` writes them with `art/<name>.jpg` paths, as in this folder.
- `node prevshot.js <dir> Main T-Phone T-Desktop E-Phone E-Desktop W-Settings N-Ask` renders each board flat to
  `previews/*.png` (Playwright); convert to webp with PIL.
- The shell (rail, phone header, tab bar) is drawn from `src/components/shell/nav.tsx` at eb415ab; re-read it if the
  shell changes before redrawing.
