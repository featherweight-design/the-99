// Cards you might add R1 (2026-12-04): a Zimone deck fixture over fx.tsx's shell.
import { card, fact, img, crop, NEW, slug } from "./fx";
export const ZCARDS = [
  card("Avenger of Zendikar", "Creature — Elemental", "Creatures", "other", 7, { manaCost: "{5}{G}{G}" }),
  card("Primeval Titan", "Creature — Giant", "Creatures", "ramp", 6, { manaCost: "{4}{G}{G}", printedName: "Astral Titan", notLegal: true }),
  card("Cemetery Prowler", "Creature — Wolf", "Creatures", "other", 3, { manaCost: "{1}{G}{G}" }),
  card("Polyraptor", "Creature — Dinosaur", "Creatures", "other", 8, { owned: false, price: fact(1450), manaCost: "{6}{G}{G}" }),
  card("Tatyova, Benthic Druid", "Legendary Creature — Merfolk Druid", "Creatures", "other", 5, { manaCost: "{3}{G}{U}" }),
  card("Aesi, Tyrant of Gyre Strait", "Legendary Creature — Serpent", "Creatures", "other", 6, { manaCost: "{4}{G}{U}" }),
  card("Negate", "Instant", "Instants", "removal", 2, { manaCost: "{1}{U}" }),
  card("Spell Pierce", "Instant", "Instants", "removal", 1, { manaCost: "{U}" }),
  card("Mystical Tutor", "Instant", "Instants", "other", 1, { manaCost: "{U}" }),
  card("Moonmist", "Instant", "Instants", "other", 2, { manaCost: "{1}{G}" }),
  card("Cultivate", "Sorcery", "Sorceries", "ramp", 3, { manaCost: "{2}{G}" }),
  card("Kodama's Reach", "Sorcery", "Sorceries", "ramp", 3, { manaCost: "{2}{G}" }),
  card("Sol Ring", "Artifact", "Artifacts", "ramp", 1, { manaCost: "{1}" }),
  card("Arcane Signet", "Artifact", "Artifacts", "ramp", 2, { manaCost: "{2}" }),
  card("Exploration", "Enchantment", "Enchantments", "ramp", 1, { manaCost: "{G}" }),
  card("Burgeoning", "Enchantment", "Enchantments", "ramp", 1, { owned: false, price: fact(620), manaCost: "{G}" }),
  card("Forest", "Basic Land — Forest", "Lands", "land", 0, { quantity: 8, price: fact(5) }),
  card("Island", "Basic Land — Island", "Lands", "land", 0, { quantity: 7, price: fact(5) }),
  card("Breeding Pool", "Land — Forest Island", "Lands", "land", 0),
  card("Simic Growth Chamber", "Land", "Lands", "land", 0),
];

const F = (name: string, typeLine: string, group: string, role: string, cmc: number, manaCost: string, over: any = {}) => card(name, typeLine, group, role, cmc, { manaCost, ...over });
export const FILL = [
  F("Rampaging Baloths", "Creature — Beast", "Creatures", "other", 6, "{4}{G}{G}"), F("Field of the Dead", "Land", "Lands", "land", 0, ""),
  F("Lotus Cobra", "Creature — Snake", "Creatures", "ramp", 2, "{1}{G}"), F("Tireless Provisioner", "Creature — Elf Scout", "Creatures", "ramp", 3, "{2}{G}"),
  F("Hydroid Krasis", "Creature — Jellyfish Hydra Beast", "Creatures", "draw", 2, "{X}{G}{U}"), F("Uro, Titan of Nature's Wrath", "Legendary Creature — Elder Giant", "Creatures", "draw", 3, "{1}{G}{U}"),
  F("Oracle of Mul Daya", "Creature — Elf Shaman", "Creatures", "ramp", 4, "{3}{G}"), F("Azusa, Lost but Seeking", "Legendary Creature — Human Monk", "Creatures", "ramp", 3, "{2}{G}"),
  F("Scute Swarm", "Creature — Insect", "Creatures", "other", 3, "{2}{G}"), F("Sylvan Awakening", "Sorcery", "Sorceries", "other", 3, "{2}{G}"),
  F("Explore", "Sorcery", "Sorceries", "draw", 2, "{1}{G}"), F("Growth Spiral", "Instant", "Instants", "ramp", 2, "{G}{U}"),
  F("Three Visits", "Sorcery", "Sorceries", "ramp", 2, "{1}{G}"), F("Nature's Lore", "Sorcery", "Sorceries", "ramp", 2, "{1}{G}"),
  F("Rhystic Study", "Enchantment", "Enchantments", "draw", 3, "{2}{U}"), F("Retreat to Coralhelm", "Enchantment", "Enchantments", "other", 3, "{2}{U}"),
  F("Beast Within", "Instant", "Instants", "removal", 3, "{2}{G}"), F("Cyclonic Rift", "Instant", "Instants", "wipe", 2, "{1}{U}"),
  F("Pongify", "Instant", "Instants", "removal", 1, "{U}"), F("Rapid Hybridization", "Instant", "Instants", "removal", 1, "{U}"),
  F("Arcane Denial", "Instant", "Instants", "removal", 2, "{1}{U}"), F("Evolution Sage", "Creature — Elf Druid", "Creatures", "other", 3, "{2}{G}"),
  F("Sakura-Tribe Elder", "Creature — Snake Shaman", "Creatures", "ramp", 2, "{1}{G}"), F("Solemn Simulacrum", "Artifact Creature — Golem", "Creatures", "ramp", 4, "{4}"),
  F("Fact or Fiction", "Instant", "Instants", "draw", 4, "{3}{U}"), F("Harmonize", "Sorcery", "Sorceries", "draw", 4, "{2}{G}{G}"),
  F("Krosan Grip", "Instant", "Instants", "removal", 3, "{2}{G}"), F("Nature's Claim", "Instant", "Instants", "removal", 1, "{G}"),
  F("Ancient Greenwarden", "Creature — Elemental", "Creatures", "other", 6, "{4}{G}{G}"), F("Splendid Reclamation", "Sorcery", "Sorceries", "other", 4, "{3}{G}"),
  F("Crucible of Worlds", "Artifact", "Artifacts", "other", 3, "{3}"), F("Mind Stone", "Artifact", "Artifacts", "ramp", 2, "{2}"),
  F("Fabled Passage", "Land", "Lands", "land", 0, ""), F("Misty Rainforest", "Land", "Lands", "land", 0, ""), F("Hinterland Harbor", "Land", "Lands", "land", 0, ""),
  F("Yavimaya Coast", "Land", "Lands", "land", 0, ""), F("Command Tower", "Land", "Lands", "land", 0, ""), F("Castle Garenbrig", "Land", "Lands", "land", 0, ""),
  F("Lotus Field", "Land", "Lands", "land", 0, "", { owned: false, price: fact(890) }), F("Dryad Arbor", "Land Creature — Forest Dryad", "Lands", "land", 0, ""),
  F("Eternal Witness", "Creature — Human Shaman", "Creatures", "other", 3, "{1}{G}{G}"), F("Courser of Kruphix", "Enchantment Creature — Centaur", "Creatures", "draw", 3, "{1}{G}{G}"),
  F("Dryad of the Ilysian Grove", "Enchantment Creature — Nymph Dryad", "Creatures", "ramp", 3, "{2}{G}"), F("Ramunap Excavator", "Creature — Naga Cleric", "Creatures", "other", 3, "{2}{G}"),
  F("Titania, Protector of Argoth", "Legendary Creature — Elemental", "Creatures", "other", 5, "{3}{G}{G}"), F("World Shaper", "Creature — Merfolk Shaman", "Creatures", "other", 4, "{3}{G}"),
  F("Springbloom Druid", "Creature — Elf Druid", "Creatures", "ramp", 3, "{2}{G}"), F("Wood Elves", "Creature — Elf Scout", "Creatures", "ramp", 3, "{2}{G}"),
  F("Mystic Snake", "Creature — Snake", "Creatures", "removal", 4, "{1}{G}{U}{U}"), F("Kiora, Behemoth Beckoner", "Legendary Planeswalker — Kiora", "Planeswalkers", "draw", 3, "{2}{G/U}"),
  F("Ponder", "Sorcery", "Sorceries", "draw", 1, "{U}"),
  F("Brainstorm", "Instant", "Instants", "draw", 1, "{U}"), F("Heroic Intervention", "Instant", "Instants", "other", 2, "{1}{G}"), F("Scapeshift", "Sorcery", "Sorceries", "other", 4, "{2}{G}{G}"),
];
export const zcommander: any = { oracleId: "zimone", name: "Zimone, All-Questioning", colorIdentity: ["G", "U"], manaCost: "{1}{G}{U}", cmc: 3,
  typeLine: "Legendary Creature — Human Wizard", oracleText: null, imageUri: img("Zimone, All-Questioning"), artCropUri: crop("Zimone, All-Questioning"), owned: true };
export function deckOf(cards: any[], over: any = {}): any {
  const built = cards.reduce((s, c) => s + c.quantity, 0);
  const toBuy = cards.filter((c) => !c.owned).length;
  return { id: "d1", name: "Prime Time", createdAt: new Date("2026-09-01"), filled: true, commander: zcommander, partner: null, cards,
    unresolvedRows: [], built, ownedCount: built - toBuy, coveredCount: built - toBuy, toBuyCount: toBuy, total: built, declaredBracket: 3,
    intent: null, intentSeeded: false, noteCounts: { gameChanger: 1, extraTurns: 0, tutor: 1 }, limits: { capCents: 1000, sets: [], ownedOnly: false }, ...over };
}
/** Pad the deck with Forests to `n` cards. */
export function deckAt(n: number, extra: any[] = []): any {
  const cards = [...ZCARDS, ...FILL, ...extra].map((c: any) => c.manaCost === "" ? { ...c, manaCost: null } : c);
  const now = cards.reduce((s, c) => s + c.quantity, 0);
  return deckOf(cards.map((c) => c.name === "Forest" ? { ...c, quantity: c.quantity + (n - now) } : c));
}
export const ZDECK = deckAt(99);
