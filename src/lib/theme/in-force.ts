// What the app is wearing right now, which is not always what the server said: `applyTheme` writes `data-theme` on the
// document, and a `theme` prop was resolved from the cookie at the last navigation, before any choice made since.

import { useSyncExternalStore } from "react";
import { isThemeKey, type ThemeKey } from "./themes";

export function themeInForce(fallback: ThemeKey): ThemeKey {
  if (typeof document === "undefined") return fallback;
  const painted = document.documentElement.dataset.theme;
  return isThemeKey(painted) ? painted : fallback;
}

/** Follows `data-theme` on the document, whoever writes it: the Themes sheet, the tour, the landing's switch. */
export function subscribeToTheme(onChange: () => void): () => void {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  return () => observer.disconnect();
}

/** The theme in force, redrawn when it changes. */
export function useThemeInForce(fallback: ThemeKey): ThemeKey {
  return useSyncExternalStore(subscribeToTheme, () => themeInForce(fallback), () => fallback);
}
