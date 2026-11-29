import localFont from "next/font/local";

// The signature's face: Cormorant Garamond italic 600, subset to the four glyphs of "Hugh" (about 2 KB). It lives here
// and not in `src/app/fonts.ts` so that only the creator note loads it: `preload: false` makes the browser fetch it when
// the note first draws, and nothing app-wide carries it. The upright Cormorant stays the one theme face, and the licence is `src/app/fonts/cormorant-garamond-LICENSE.txt` (OFL; the file was fetched from Google Fonts with `&text=Hugh`). It sits here, not in `src/app/fonts/`, because `layout-fonts.test.ts` holds that folder to the faces `fonts.ts` declares.
export const noteSignatureFont = localFont({
  src: [{ path: "./cormorant-garamond-italic-signature.woff2", weight: "600", style: "italic" }],
  display: "swap",
  preload: false,
  adjustFontFallback: "Times New Roman",
});
