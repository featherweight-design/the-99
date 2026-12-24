import { DEFAULT_THEME, type ThemeKey } from "../theme/themes";

/**
 * The themes About's and the tours' pictures are captured in (`ALL_THEMES` in scripts/capture-about.mjs). A reader in any
 * other theme sees the default theme's pictures; add a theme here in the PR that brings its captures. On its own so the
 * tours can read it without the captures' manifest.
 */
export const CAPTURED_THEMES = [
  "amonkhet", "kamigawa", "ixalan", "phyrexia", "eldraine", "kaldheim", "edge", "theros", "avishkar", "bloomburrow", "nauctis",
] as const satisfies readonly ThemeKey[];

/** The theme whose captures a reader in `theme` sees. */
export function capturedTheme(theme: string | undefined): ThemeKey {
  return CAPTURED_THEMES.find((key) => key === theme) ?? DEFAULT_THEME;
}
