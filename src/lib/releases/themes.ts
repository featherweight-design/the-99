/**
 * Each release's look (Set release R12 "E", R13 takeover; readiness C25, G6): the light that runs the border, the
 * ambient layer behind the hero and Home's release card, the particles, and the takeover's one big moment. Ported from
 * the approved prototype (`design/design_handoff_the99_set_release/prototype/fx.js`) under the compositor-only rule
 * (G7): every moving layer moves by transform or opacity, nothing blurs or blends while it moves.
 *
 * The set colours stay inside the release layers (these entries, the layers' inline styles and `app/release-fx.css`'s
 * particle and glow colours); the kicker, text, CTA and ✕ keep the app's theme tokens. A release with no theme of its
 * own wears `plain`: the border light alone, with still cards.
 */

export const RELEASE_THEME_IDS = ["nauctis", "darkhold", "kamigawa", "zhalfir", "plain"] as const;
export type ReleaseThemeId = (typeof RELEASE_THEME_IDS)[number];

/** What lives behind the cards: water light, red smoke and glyphs, neon rain, a sun-dial with rings of time, or nothing. */
export type ReleaseAmbient = "caustics" | "smoke" | "rain" | "dial" | "none";
/** What rises through the card: bubbles, embers, sparks, motes of light. */
export type ReleaseParticle = "bubble" | "ember" | "spark" | "mote";
/** The takeover's one moment (D): a wave washes over, a sun sweep, ink drinks back to a point, a titan's footfall. */
export type ReleaseBig = "wave" | "sun" | "ink" | "footfall";

export type ReleaseTheme = {
  id: ReleaseThemeId;
  /** The border light's conic stops: the dim run, the bright edge, the white-hot point, the trailing colour. */
  ring: readonly [string, string, string, string];
  /** The ambient light's colour, as an RGB triple (rays, caustics). */
  light: readonly [number, number, number];
  ambient: ReleaseAmbient;
  particle: ReleaseParticle | null;
  /** Light rays slanting down from above (Nauctis, Zhalfir). */
  rays: boolean;
  /** Darkhold's glyphs drifting up through the smoke. */
  runes: boolean;
  /** Kamigawa's border light flickers like a failing sign. */
  flicker: boolean;
  /** The glow along the card's foot, or null (Nauctis has none: its takeover is the wash alone, T6). */
  foot: string | null;
  /** The takeover's big moment, or null (`plain` settles at once). */
  big: ReleaseBig | null;
  /** The takeover's cover before the moment: deep, mid, shallow. */
  deep: readonly [string, string, string];
};

export const RELEASE_THEMES: Readonly<Record<ReleaseThemeId, ReleaseTheme>> = {
  nauctis: {
    id: "nauctis",
    ring: ["rgba(70,170,205,.18)", "rgba(130,228,240,.95)", "#f4ffff", "rgba(70,170,215,.85)"],
    light: [150, 225, 255],
    ambient: "caustics",
    particle: "bubble",
    rays: true,
    runes: false,
    flicker: false,
    foot: null,
    big: "wave",
    deep: ["rgba(6,30,52,.96)", "rgba(8,40,66,.82)", "rgba(10,48,76,.6)"],
  },
  darkhold: {
    id: "darkhold",
    ring: ["rgba(150,20,40,.22)", "rgba(230,40,70,.95)", "#ffd0d6", "rgba(160,10,40,.85)"],
    light: [255, 60, 90],
    ambient: "smoke",
    particle: "ember",
    rays: false,
    runes: true,
    flicker: false,
    foot: "linear-gradient(to top, rgba(150,10,35,.45), transparent)",
    big: "ink",
    deep: ["rgba(20,2,8,.97)", "rgba(40,4,14,.85)", "rgba(60,6,20,.6)"],
  },
  kamigawa: {
    id: "kamigawa",
    ring: ["rgba(255,40,200,.2)", "rgba(255,60,220,.95)", "#e6fbff", "rgba(40,230,255,.9)"],
    light: [80, 230, 255],
    ambient: "rain",
    particle: null,
    rays: false,
    runes: false,
    flicker: true,
    foot: "linear-gradient(to top, rgba(255,50,210,.35), transparent)",
    big: "footfall",
    deep: ["rgba(10,6,24,.97)", "rgba(20,8,40,.85)", "rgba(30,10,60,.6)"],
  },
  zhalfir: {
    id: "zhalfir",
    ring: ["rgba(220,170,60,.2)", "rgba(250,200,90,.95)", "#fff8e0", "rgba(60,190,170,.85)"],
    light: [255, 215, 130],
    ambient: "dial",
    particle: "mote",
    rays: true,
    runes: false,
    flicker: false,
    foot: "linear-gradient(to top, rgba(240,190,80,.3), transparent)",
    big: "sun",
    deep: ["rgba(30,22,6,.95)", "rgba(40,30,8,.8)", "rgba(50,38,10,.55)"],
  },
  // G6: a set with no theme of its own wears a plain border light in the app's accent, and nothing else.
  plain: {
    id: "plain",
    ring: ["color-mix(in srgb, var(--accent) 18%, transparent)", "var(--accent)", "var(--fg)", "color-mix(in srgb, var(--accent) 80%, transparent)"],
    light: [255, 255, 255],
    ambient: "none",
    particle: null,
    rays: false,
    runes: false,
    flicker: false,
    foot: null,
    big: null,
    deep: ["var(--bg)", "var(--bg)", "var(--bg)"],
  },
};

export const releaseTheme = (id: ReleaseThemeId | null | undefined): ReleaseTheme => RELEASE_THEMES[id ?? "plain"] ?? RELEASE_THEMES.plain;

/**
 * A small seeded generator, so the particles' places and clocks are the same on the server and in the browser (no
 * hydration mismatch) and the same on every visit. mulberry32.
 */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A seed from a release code, so each release's particles fall differently. */
export function seedOf(code: string): number {
  let h = 2166136261;
  for (const ch of code) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return h >>> 0;
}
