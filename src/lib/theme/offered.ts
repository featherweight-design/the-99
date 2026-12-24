// Which themes each surface offers. The registry holds every theme that can be painted; a theme that comes with a set is
// painted from the day it is built and offered from the set's street date, in the reader's own date, as the release is.

import { releaseByCode } from "../releases/records";
import { THEMES, type ThemeKey } from "./themes";

export type Theme = (typeof THEMES)[number];

/** The themes that come with a set, by the release's code (`lib/releases/records.ts`, which holds its street date). */
export const SET_THEMES: Partial<Record<ThemeKey, string>> = { nauctis: "nau" };

/** The ten every reader has, in the sheet's order. */
export const EVERYDAY_THEMES: readonly Theme[] = THEMES.filter((t) => !(t.key in SET_THEMES));

/** How many the landing's switch shows: today's six, on one line on a phone. */
const LANDING_THEMES = 6;

/** A list that leaves out the theme being worn gives it the last place, so the one in force is always there, checked. */
function withWorn(list: readonly Theme[], worn: ThemeKey | null): readonly Theme[] {
  if (worn === null || list.some((t) => t.key === worn)) return list;
  return [...list.slice(0, -1), THEMES.find((t) => t.key === worn)!];
}

/** The Themes sheet: every theme whose day has come. `today` is the reader's local date, `YYYY-MM-DD`. */
export function themesInSheet(today: string, worn: ThemeKey): readonly Theme[] {
  return THEMES.filter((t) => {
    const code = SET_THEMES[t.key];
    if (code === undefined || t.key === worn) return true;
    const release = releaseByCode(code);
    return release !== null && release.streetDate <= today;
  });
}

/** The first-run tour: the everyday ten. A set's theme is found in the account menu. */
export const themesInTour = (worn: ThemeKey): readonly Theme[] => withWorn(EVERYDAY_THEMES, worn);

/** The public landing's switch. */
export const themesOnLanding = (worn: ThemeKey | null): readonly Theme[] => withWorn(EVERYDAY_THEMES.slice(0, LANDING_THEMES), worn);
