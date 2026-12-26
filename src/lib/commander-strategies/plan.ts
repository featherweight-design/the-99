import type { RunStrategy } from "./types";

/** The strategy key a run is stored under when a whole-deck strategy leads it: no theme's key, so it draws no theme's icon. */
export const PLAN_KEY = "plan";

/** A strategy in the draft's words: what it does, how it wins, and how its turns go. */
export const strategyBlurb = (s: Pick<RunStrategy, "pitch" | "wins" | "turns">): string => [s.pitch, s.wins, s.turns].filter(Boolean).join(" ");
