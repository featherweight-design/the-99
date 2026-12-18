import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Card art drawn as a CSS background fades in only through `ArtLayer` (card-art fades plan, PR 3). A host that
 * paints `url(...)` itself pops its art in, and a background has no load event, so nothing else can fade it.
 * This scan COMPUTES every place under `src/components` that builds a CSS url, and fails on any not listed
 * here, each with its count and its reason, so a new surface cannot ship unfaded and a listed file cannot
 * quietly grow a second use.
 */
const ALLOWED: Record<string, { count: number; reason: string }> = {
  "ui/art-wash-near.tsx": { count: 1, reason: "the primitive itself: ArrivingArt, which ArtLayer wraps" },
  "cards/card-modal-parts.tsx": { count: 3, reason: "the card details' main faces and zoom (`cardFace`, moved from card-modal.tsx for the demo modal to share): art the reader asked for, left unfaded (PR 1)" },
  "decks/hover-preview.tsx": { count: 1, reason: "the hover preview: art the reader asked for, left unfaded (PR 1)" },
  "tracker/icons.tsx": { count: 1, reason: "the tracker counters' official symbols drawn as a one-colour mask, not card art" },
  "sets/set-icon.tsx": { count: 2, reason: "a set symbol drawn as a mask, not card art" },
  "public/card-art.tsx": { count: 2, reason: "the public card and commander pages' card, front and back: the art the page exists to show, left unfaded as card details' is" },
  "public/card-page.tsx": {
    count: 1,
    reason: "the public card page's phone wash, the card's own art blurred: ArtLayer reaches lib/collection, which `check:public-reads` keeps off a public page",
  },
  "landing/hero-phone.tsx": {
    count: 2,
    reason: "the landing's hero phone: the commander art in a row and on the fanned cards, drawn static on a public page, where ArtLayer (it reaches lib/collection, which `check:public-reads` keeps off a public page) cannot go, as the public pages' own",
  },
  "public/commander-page.tsx": {
    count: 1,
    reason: "the public commander page's phone wash, as the card page's: ArtLayer reaches lib/collection, which `check:public-reads` keeps off a public page",
  },
  "release/release-fx.tsx": {
    count: 1,
    reason: "the release look's caustic light (Set release R12): a texture drawn once into a canvas data URL, not card art",
  },
  "public/deck-page.tsx": {
    count: 1,
    reason: "the public deck page's phone wash, the commander page's shell: ArtLayer reaches lib/collection, which `check:public-reads` keeps off a public page",
  },
};

const ROOT = join(process.cwd(), "src/components");
// `cssUrl(`, and a template url in any quoting: `url(${`, `url("${`, `url('${`.
const URL_BUILDERS = /cssUrl\(|url\(["']?\$\{/g;

function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = join(dir, e.name);
    if (e.isDirectory()) return files(p);
    return /\.tsx?$/.test(e.name) && !/\.test\.tsx?$/.test(e.name) ? [p] : [];
  });
}

describe("card art drawn as a CSS background", () => {
  it("goes through ArtLayer everywhere but the listed, reasoned exceptions", () => {
    const found: Record<string, number> = {};
    for (const f of files(ROOT)) {
      const n = (readFileSync(f, "utf8").match(URL_BUILDERS) ?? []).length;
      if (n > 0) found[relative(ROOT, f)] = n;
    }
    expect(found).toEqual(Object.fromEntries(Object.entries(ALLOWED).map(([f, a]) => [f, a.count])));
  });
});
