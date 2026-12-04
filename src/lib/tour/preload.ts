"use client";
// Tour preload: every tour (Home's first run, Friends, the page tours) calls this once as it mounts, so nothing pops in
// as a stop opens. It fetches each capture the run can show, in the theme in force, and asks the browser for the display
// face's weights the cards set their titles in. `next/font` is `preload: false` on every display face (fonts.ts), so a family is
// only fetched on first paint of an element that uses it; a title on a tour card is such an element, so without this the
// card draws in the fallback face and swaps.

import { useEffect } from "react";
import { tourPictureSrc, type Picture } from "../discovery/tour-steps";

/** The weight the tour cards' titles draw at (`font-semibold`); a face with no 600 file matches its nearest one. */
const DISPLAY_WEIGHTS = [600] as const;

/** Pictures already requested this page life, by URL, so a second tour (or a replay) asks for nothing again. */
const requested = new Set<string>();

export function preloadTour(theme: string | undefined, pictures: readonly Picture[]): void {
  if (typeof window === "undefined") return;
  for (const picture of pictures) {
    const src = tourPictureSrc(theme, picture);
    if (requested.has(src)) continue;
    requested.add(src);
    const image = new Image();
    image.decoding = "async";
    image.src = src;
  }
  // The resolved `--font-display-face` of the theme in force is the family list the display text draws in.
  const family = getComputedStyle(document.documentElement).getPropertyValue("--font-display-face").trim();
  if (!family || !document.fonts) return;
  for (const weight of DISPLAY_WEIGHTS) void document.fonts.load(`${weight} 16px ${family}`).catch(() => undefined); // silent-catch: expected: offline, a face that cannot load draws the fallback face
}

/** Preload once the host commits, and again when the theme or the picture list a host passes changes. */
export function useTourPreload(theme: string | undefined, pictures: readonly Picture[]): void {
  const key = pictures.join("|");
  useEffect(() => {
    preloadTour(theme, key ? (key.split("|") as Picture[]) : []);
  }, [theme, key]);
}
