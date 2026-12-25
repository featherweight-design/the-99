/**
 * Strategy focus (handoff `design/design_handoff_the99_strategy_focus/`): the name each strategy goes by on the ring's
 * legend, the focus line and Suggested changes' focus chip. Title case, because a legend row is a name. Names the handoff
 * draws (Tokens, Spells matter, +1/+1 counters, Equipment and Auras, Creatures costing 6+) are taken as drawn; the rest
 * through /copy-review.
 */
import type { StrategyTheme } from "../strategy/score";
import type { FixedAxis } from "../strategy/axes";
import { focusKeys, type Focus } from "../strategy/focus-pick";
import type { StrategyKey } from "../strategy/score";

const THEME_NAMES: Record<StrategyTheme, string> = {
  counters: "+1/+1 counters", pump: "Pump", haste: "Haste", evasion: "Evasion", etbDraw: "Draws on entering",
  draw: "Card draw", tokens: "Tokens", treasure: "Treasure", protection: "Protection", recursion: "Recursion",
  blink: "Blink", finisher: "Finishers", castFree: "Free casts", mill: "Mill", sacOutlet: "Sacrifice outlets",
  deathTrigger: "Death triggers", lifegain: "Life gain", drain: "Drain", spellslinger: "Spells matter",
  landfall: "Landfall", tribal: "Tribal", graveyardHate: "Graveyard hate", discard: "Discard", stax: "Stax",
  clones: "Clones", theft: "Theft", poison: "Poison", goad: "Goad", doublers: "Doublers", fog: "Fogs",
  groupHug: "Group hug", pillowFort: "Pillow fort", bigMana: "Big mana", politics: "Politics",
};

const AXIS_NAMES: Record<FixedAxis, string> = {
  artifacts: "Artifacts", enchantments: "Enchantments", voltron: "Equipment and Auras", vehicles: "Vehicles",
  bigCreatures: "Creatures costing 6+", planeswalkers: "Planeswalkers", sagas: "Sagas", proliferate: "Proliferate",
  storm: "Storm", monarch: "Monarch", extraTurns: "Extra turns", extraCombats: "Extra combats",
  minusCounters: "-1/-1 counters", burn: "Burn",
};

/** Plurals the endings rules below get wrong. Unchanged in the plural: listed as themselves. */
const IRREGULAR: Record<string, string> = {
  Dwarf: "Dwarves", Elf: "Elves", Wolf: "Wolves", Werewolf: "Werewolves", Fungus: "Fungi", Homunculus: "Homunculi",
  Pegasus: "Pegasi", Cyclops: "Cyclopes", Cyberman: "Cybermen", Mouse: "Mice", Ox: "Oxen", Child: "Children",
  Hero: "Heroes",
  Djinn: "Djinn", Efreet: "Efreet", Elk: "Elk", Kor: "Kor", Vedalken: "Vedalken", Nephilim: "Nephilim", Bison: "Bison",
  Squid: "Squid", Naga: "Naga", Azra: "Azra", Surrakar: "Surrakar", Aurochs: "Aurochs", Astartes: "Astartes",
  Custodes: "Custodes", Fish: "Fish", Jellyfish: "Jellyfish", Starfish: "Starfish", Sheep: "Sheep", Samurai: "Samurai",
  Thalakos: "Thalakos", Drix: "Drix", Primarch: "Primarchs", Yeti: "Yetis",
};

/** A creature type as a legend names its deck: `Elf` → `Elves`, `Merfolk` → `Merfolk`, `Time Lord` → `Time Lords`. */
export function creatureTypePlural(type: string): string {
  const irregular = IRREGULAR[type];
  if (irregular) return irregular;
  if (/(folk|kin|born|i)$/.test(type)) return type; // Eldrazi, Dauthi, Soltari
  if (/[^aeiou]y$/.test(type)) return `${type.slice(0, -1)}ies`;
  if (/(s|x|z|ch|sh)$/.test(type)) return `${type}es`;
  return `${type}s`;
}

/** A strategy's name, as the legend, the focus line and the focus chip write it. */
export function strategyName(key: StrategyKey): string {
  if (key.startsWith("typal:")) return creatureTypePlural(key.slice("typal:".length));
  return key in AXIS_NAMES ? AXIS_NAMES[key as FixedAxis] : THEME_NAMES[key as StrategyTheme];
}

/** Two picks in one line. */
const pair = (names: readonly string[]) => names.join(" and ");

/** A focus by name, both strategies when it holds two ("Drain and Burn"). */
export const focusName = (focus: Focus): string => pair(focusKeys(focus).map(strategyName));

/**
 * The strategy block on Analysis. The heading and sub are Hugh's (README, Copy); the rest are the handoff's placeholders,
 * through /copy-review.
 */
export const strategyFocusCopy = {
  heading: "The deck’s strategy",
  sub: "The themes your deck is built around and how many cards support each strategy.",
  kicker: "Pick up to two",
  /** The kicker once both are picked: the rest of the legend is unavailable until one is cleared. */
  kickerFull: "2 of 2 picked. Clear one to change it.",
  /** A legend row's count: the committed count, then what changed since the last commit. */
  cards: (cardCount: number) => (cardCount === 1 ? "card" : "cards"),
  /** Marks the focus's own row when its strategy is outside the top five. */
  outsideTop: "your focus",
  /** The box's band: how many themes the ring holds, and (desktop) where the pick stands. */
  themes: (n: number) => `${n} ${n === 1 ? "theme" : "themes"}`,
  noFocusClause: "no focus yet",
  focusClause: (name: string) => `Focus · ${name}`,
  /** The box's foot: what the pick does, and the one press that goes with it. */
  footNone: "Pick one or two. Suggested changes builds toward them, and Proposed cuts keeps the cards that carry them.",
  footFocus: (names: readonly string[]) => `Suggested changes builds toward ${pair(names)}. Proposed cuts keeps the cards that carry ${names.length > 1 ? "them" : "it"}.`,
  openSuggested: "Open Suggested changes ›",
  clearFocus: "Clear focus",
  /** The Suggested changes intake's focus row: the pick, its card count, and the way back to the pick. */
  intakeRow: { label: "Focus", change: "Change ›" },
  /** Read aloud for the ring, which is drawn for the eye alone. */
  ringLabel: (names: string[]) => `Strategies by card count: ${names.join(", ")}.`,
  refused: "That didn’t save. Try again.",
  none: {
    lead: "No strategy stands out yet.",
    body: "One shows once five or more cards share a theme or a type more often than Commander cards usually do. Until then Suggested changes keeps the deck balanced.",
  },
  tooSmall: {
    lead: "Too early to read.",
    body: (nonland: number, min: number) => `The deck’s strategy shows once it has ${min} cards besides lands. This one has ${nonland}.`,
  },
};
