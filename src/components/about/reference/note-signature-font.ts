import localFont from "next/font/local";

// The signature's face: Mr De Haviland, a pen script, subset to the four glyphs of "Hugh" (about 1 KB; fetched from
// google/fonts, cut with pyftsubset, its name records changed because the licence reserves the original name). It lives here and not in `src/app/fonts.ts` so that only the letters load it:
// `preload: false` makes the browser fetch it when a letter first draws, and nothing app-wide carries it. The licence
// (OFL) is `note-signature-LICENSE.txt` beside it. Neither sits in `src/app/fonts/`, because `layout-fonts.test.ts`
// holds that folder to the faces `fonts.ts` declares. `block`, not `swap`: a name flashing from serif to script reads
// as a glitch, and the line holds its height while it waits.
export const noteSignatureFont = localFont({
  src: [{ path: "./note-signature.woff2", weight: "400", style: "normal" }],
  display: "block",
  preload: false,
  adjustFontFallback: false,
});
