import type { EdhrecTag } from "../edhrec/parse";
import { FORMAT_LABELS } from "../edhrec/tag-kinds";
import { MECHANIC_LABELS } from "../edhrec/tag-kinds.generated";

/** How many of a commander's most tied cards its typical strategy shows. */
export const TYPICAL_CARDS = 13;
/** The themes the open card counts, most played first. */
export const TYPICAL_THEMES = 6;

const FORMATS = new Set(FORMAT_LABELS);
const MECHANICS = new Set(MECHANIC_LABELS);

/** EDHREC's themes for the commander, most played first, without the labels that name a format. */
export function typicalThemes(tags: readonly EdhrecTag[]): { label: string; count: number }[] {
  return tags.filter((t) => !FORMATS.has(t.label))
    .toSorted((a, b) => b.count - a.count)
    .slice(0, TYPICAL_THEMES)
    .map(({ label, count }) => ({ label, count }));
}

/** "Reanimator and graveyard": a mechanic drops its capitals mid-sentence, and a creature type or an abbreviation keeps them. */
const midSentence = (label: string) =>
  MECHANICS.has(label) ? label.replace(/\b[A-Z](?=[a-z])/g, (c) => c.toLowerCase()) : label;

/** The typical strategy's name, from its two most played themes. Null where EDHREC names none. */
export function typicalName(themes: readonly { label: string }[]): string | null {
  const [first, second] = themes;
  if (!first) return null;
  return second ? `${first.label} and ${midSentence(second.label)}` : first.label;
}
