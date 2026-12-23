import { SWITCH_FLAGS } from "../flags/flags";
import type { SwitchName } from "../flags/registry";
import { MOMENTS, type MomentId } from "./registry";

/**
 * The moments this reader may be shown: every one whose tool switch is on. Resolved from the reader's own env (`requestFlags`), so a moment follows its tool exactly as the screen
 * that draws the tool does. Server-side by its imports.
 */
export function liveMoments(env: NodeJS.ProcessEnv): MomentId[] {
  // Widened: one moment has a tool switch today (Guided build), and the literal registry would narrow `tool` to it.
  return MOMENTS.filter((m) => {
    const tool = m.tool as SwitchName | null;
    return tool === null || SWITCH_FLAGS[tool](env);
  }).map((m) => m.id);
}
