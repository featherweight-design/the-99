import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { staleNamedEntries } from "../../../scripts/lib/named-files.mjs";
import { parseThemeBlocks } from "./parse-css";

// import.meta.url, not __dirname: Vitest runs tests as ESM.
const SRC = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

// Every exemption is a decision, and every decision states its reason here.
const ALLOWED = new Set([
  // Card-art placeholder gradients, sampled from card art rather than chrome.
  // These are art, not theme surface, and do not move between themes.
  // An email has no stylesheet and no theme system: a mail client reads inline literals, and the dark shell is one fixed palette
  // in every client. Its hexes are copied from Low Sun's tokens (cohesion pass E1), not read from them.
  "lib/email/shell.ts",
  // The same email palette, drawn once into the invite email's hand PNG by `next/og`, which reads no stylesheet.
  "components/email/invite-hand-image.tsx",
  "lib/cards/gradients.ts",
  // Each release's look (Set release R12, C25): the set's own light, smoke and neon, drawn only inside the release
  // layers; the kicker, text, CTA and ✕ keep the theme's tokens.
  "lib/releases/themes.ts",
  // The release-day takeover's moment (R13): the set's ink, debris and crest colours, as the themes' own.
  "components/release/release-takeover.tsx",
  "lib/cards/gradients.test.ts",
  // Archidekt writes a card's label with its color, `^Have,#rrggbb^`: pasted text these parse, never drawn.
  "lib/manabox/paste.test.ts",
  "lib/decks/import.test.ts",
  "lib/decks/paste-count.test.ts",
  // The web app manifest is JSON a launcher reads, so its colours must be literals. `manifest.test.ts`
  // pins the value to the default theme's `--bg` read out of globals.css, so it cannot drift.
  "app/manifest.ts",
  // A friend link's QR code is dark ink on a light plate in every theme, so a phone camera can read it; the ink
  // is not chrome and must not follow a theme.
  "components/social/add-friend-dialog.tsx",
  // The invite QR (invites PR 4) is drawn on the same light plate with the same ink, for the same camera.
  "components/social/invite-qr.tsx",
  // Friend links R1: the reusable link's QR is drawn on the same light plate, for the same camera.
  "components/social/friend-link-sheet.tsx",
  // The flyer print page's Download QR paints the same dark ink on a light plate into a PNG a camera reads.
  "components/admin/flyer-print-bar.tsx",
  // The iPhone guidance sheet draws Safari's own Share and Add glyphs in iOS's system blue (push handoff, iPhone board),
  // so the reader matches them to the buttons on their phone; that blue is Apple's, not a theme's.
  "components/settings/push-how-sheet.tsx",
  // The custom sign-in's and sign-up's Continue with Google press draws Google's own four-color "G" (Small items 11 A2,
  // P1 and Q1), as Google's sign-in branding requires; those colors are Google's, not a theme's.
  "components/sign-in/auth-parts.tsx",
  // The card page's link-preview image (F3 PR 2b) is drawn once into a PNG by `next/og`, which reads no stylesheet, so
  // its colours are literals. A visitor always gets the default theme, and `og-card-image.test.tsx` pins every ink to
  // that theme's tokens read out of globals.css, so it cannot drift.
  "components/public/og-card-image.tsx",
  // The commander's link-preview image, the same way: its inks are `og-card-image.tsx`'s `INK`; its one literal is the shade.
  "components/public/og-commander-image.tsx",
  // The public deck's link-preview image, the commander image with the deck in place: same inks, same one literal shade.
  "components/public/og-deck-image.tsx",
  // A set symbol in its rarity's color (scanner release, R5): Magic's own silver, gold and orange, which a player reads
  // on the card itself, so they stay the same in every theme.
  "components/sets/rarity-icon.tsx",
  // The theme library's own tests are about hex values, so they contain them.
  "lib/theme/color.test.ts",
  "lib/theme/parse-css.test.ts",
  "lib/theme/contract.test.ts",
  "lib/theme/no-hex.test.ts",
  // The wash's contrast proof composites the brightest pixel art can contain
  // against each theme's own tokens. `#FFFFFF` there is a worst case being
  // measured, not a surface being painted.
  "lib/theme/wash-contrast.test.ts",
]);

// A theme-aware colour written as rgba() is invisible to a hex scan and stays
// Low Sun under every theme, so the scan looks for both spellings.
const HEX = /#[0-9A-Fa-f]{6}\b/;

// Derived from globals.css rather than listed here. Hand-written triples went
// stale the moment the accent moved: the list still named the pre-rebrand brass
// rgba(201,162,75) and knew nothing of rgba(207,135,69), so the one spelling the
// guard exists to catch was the one it let through. Deriving them means a token
// cannot change without the guard following it.
const CHANNELS = [...parseThemeBlocks(readFileSync(join(SRC, "app/globals.css"), "utf8")).values()]
  .flatMap((tokens) => [...tokens.values()])
  .filter((value) => /^#[0-9A-Fa-f]{6}$/.test(value))
  // Long Night's ground is true black, and rgba(0,0,0,…) is every theme's shadow, not a tint of that ground.
  .filter((value) => value !== "#000000")
  .map((hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(",\\s*"));

// The trailing comma matters: without it the last channel is a prefix match, so
// rgba(207, 135, 690, …) — a different colour — would trip the guard.
const BRAND_RGBA = new RegExp(`rgba\\(\\s*(${[...new Set(CHANNELS)].join("|")})\\s*,`);

function* sources(dir: string, prefix = ""): Generator<string> {
  for (const entry of readdirSync(join(SRC, dir), { withFileTypes: true })) {
    const rel = prefix + entry.name;
    if (entry.isDirectory()) yield* sources(join(dir, entry.name), rel + "/");
    else if (/\.tsx?$/.test(entry.name)) yield rel;
  }
}

const files = [...sources(".")].filter((f) => !ALLOWED.has(f));

describe("colour comes from tokens", () => {
  // An exemption that outlives its colour (or its file) excuses the next hex written at that path.
  it("exempts only files that still name a colour the scan would catch", () => {
    expect(
      staleNamedEntries(
        "no-hex",
        "ALLOWED",
        [...ALLOWED].map((rel) => ({ path: `src/${rel}`, holds: (text: string) => text.split("\n").some((l) => HEX.test(l) || BRAND_RGBA.test(l)), what: "a hex or brand rgba() colour" })),
      ),
    ).toEqual([]);
  });

  it("scans a plausible number of files", () => {
    expect(files.length).toBeGreaterThan(100);
  });

  // A guard that matches nothing passes every file and reports success. These
  // two pin the ends: the live accent must be caught, and a colour one digit
  // away from it must not be.
  it("recognises the accent it is derived from", () => {
    expect(BRAND_RGBA.test("rgba(207, 135, 69, 0.1)")).toBe(true);
    expect(BRAND_RGBA.test("rgba(207, 135, 690, 0.1)")).toBe(false);
    expect(BRAND_RGBA.test("rgba(0, 0, 0, 0.5)")).toBe(false);
  });

  // Every scanned path is src-relative, which is what makes ALLOWED's
  // src-relative entries — lib/cards/gradients.ts — line up with them.
  it("scans from src, not from this directory", () => {
    expect(files).toContain("components/ui/button.tsx");
  });

  // Both spellings checked in one case per file, off one read. Split across two
  // it.each blocks this opened and line-split all 316 files twice.
  it.each(files)("%s names colour by token", (file) => {
    const lines = readFileSync(join(SRC, file), "utf8").split("\n");
    expect(
      lines.find((l) => HEX.test(l)),
      `${file} still names a colour by hex. Use a Tailwind token utility (bg-surface, text-fg-muted) or var(--token). If the value is genuinely not chrome, add the file to ALLOWED above with a reason.`,
    ).toBeUndefined();
    expect(
      lines.find((l) => BRAND_RGBA.test(l)),
      `${file} tints with a brand rgba(), which no theme can override. Use color-mix(in oklab, var(--accent) 8%, transparent).`,
    ).toBeUndefined();
  });
});
