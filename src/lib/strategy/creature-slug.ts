import { CREATURE_TYPES } from "./creature-types.generated";

const TYPES = new Set(CREATURE_TYPES.map((t) => t.toLowerCase()));

/** The singulars a plural theme slug can stand for: `elves` Elf, `zombies` Zombie, `allies` Ally, `merfolk` itself. Lower case. */
export function singularForms(slug: string): string[] {
  const forms = [slug];
  if (slug.endsWith("ves")) forms.push(`${slug.slice(0, -3)}f`);
  if (slug.endsWith("ies")) forms.push(`${slug.slice(0, -3)}y`);
  if (slug.endsWith("s")) forms.push(slug.slice(0, -1));
  return forms;
}

/** Whether a theme slug names a creature type (`dragons`), against Scryfall's catalog. */
export const isCreatureSlug = (slug: string): boolean => singularForms(slug).some((f) => TYPES.has(f));
