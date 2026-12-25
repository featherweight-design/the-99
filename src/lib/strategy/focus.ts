/**
 * A deck's focus: the one or two strategies a player picks in Tuning, which Suggested changes builds toward and Proposed cuts keeps (handoff
 * `design/design_handoff_the99_strategy_focus/`). Any strategy the scores can name can be the focus, scored on this deck
 * or not, so the check is against the vocabulary rather than the deck's top five.
 */
import { JUDGED_THEMES } from "../labels/judged-themes";
import { THEMES } from "../labels/types";
import { FIXED_AXES } from "./axes";
import { CREATURE_TYPES } from "./creature-types.generated";
import { focusKeys, toFocus, type Focus } from "./focus-pick";
import type { StrategyKey } from "./score";

const NAMED: ReadonlySet<string> = new Set<string>([...THEMES, ...JUDGED_THEMES, ...FIXED_AXES, ...CREATURE_TYPES.map((t) => `typal:${t}`)]);

/** A stored focus as the vocabulary knows it: a key it no longer names is dropped, and none left is no focus. */
export function parseFocus(value: unknown): Focus | null {
  return typeof value !== "string" ? null : toFocus(focusKeys(value as Focus).flatMap((k) => parseStrategyKey(k) ?? []));
}

/** The key as a strategy, or null for anything the vocabulary does not name (a crafted action argument, a retired key). */
export function parseStrategyKey(value: unknown): StrategyKey | null {
  return typeof value === "string" && NAMED.has(value) ? (value as StrategyKey) : null;
}
