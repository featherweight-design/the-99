// Two abilities whose names hold one another are not one ability: Yuriko alone has commander ninjutsu, and her Ninjas have ninjutsu
// (Hugh, 2026-12-28: a discerning player sees the difference). Pure.

/** The longer name, and the ability it is taken for. */
const CLOSE: readonly { longer: string; shorter: string }[] = [
  { longer: "commander ninjutsu", shorter: "ninjutsu" },
  { longer: "manifest dread", shorter: "manifest" },
  { longer: "basic landcycling", shorter: "landcycling" },
];

/** Commander ninjutsu moves the commander alone: "commander ninjutsu on Yuriko puts Ninjas onto the battlefield" names the right card and is still wrong. */
const MOVES_OTHERS = /\bcommander ninjutsu\b[^.;]*?\b(?:puts?|lets?|brings?|gets?|sneaks?|drops?|returns?)\s+(?:[\w’']+\s+){0,2}(?:ninjas|creatures|attackers)\b/i;

type Abilities = { keywords?: readonly string[]; oracleText?: string | null };
/** Whether the card has the ability itself: "commander ninjutsu" is not ninjutsu. */
const has = (card: Abilities, { longer, shorter }: (typeof CLOSE)[number], which: "longer" | "shorter"): boolean => {
  const all = [...(card.keywords ?? []), card.oracleText ?? ""].join("\n").toLowerCase();
  return which === "longer" ? all.includes(longer) : new RegExp(`\\b${shorter}\\b`).test(all.replaceAll(longer, ""));
};

/**
 * The model's own words with a close ability set right: the longer name, in a sentence that names neither a card that has it nor the commander,
 * is said of cards that have the shorter one. Null when nothing in the deck has that either, or the sentence has the
 * commander's ability move other creatures, so it is wrong and not mended.
 */
export function mendAbility(own: string, named: readonly Abilities[], deck: readonly Abilities[]): string | null {
  if (MOVES_OTHERS.test(own)) return null;
  let out = own;
  for (const pair of CLOSE) {
    const longer = new RegExp(`\\b${pair.longer}\\b`, "gi");
    if (!longer.test(out)) continue;
    // "Your commander's commander ninjutsu" speaks of the card that has it.
    const ofCommander = /\bcommander\b/i.test(out.replace(longer, "")) && deck.some((c) => has(c, pair, "longer"));
    if (ofCommander || named.some((c) => has(c, pair, "longer"))) continue;
    if (!deck.some((c) => has(c, pair, "shorter"))) return null;
    out = out.replace(longer, pair.shorter);
  }
  return out;
}
