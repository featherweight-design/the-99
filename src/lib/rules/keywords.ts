// Keyword definitions: the reminder text Wizards prints on cards, word for word, with the keyword's number in the official
// rules. Nothing here is written by us or by a model. `as` and `card`: how the keyword reads on the card the text is from,
// where it carries a cost or a number.
export type Keyword = { name: string; rule: string; text: string; as?: string; card?: string };
export const RULES_URL = "https://magic.wizards.com/en/rules";
const k = (name: string, rule: string, text: string, as?: string, card?: string): Keyword => ({ name, rule, text, ...(as ? { as, card } : {}) });
export const KEYWORDS: readonly Keyword[] = [
  k("Affinity", "702.41", "This spell costs {1} less to cast for each artifact you control.", "Affinity for artifacts", "Emry, Lurker of the Loch"),
  k("Amass", "701.47", "Put a +1/+1 counter on an Army you control. It's also a Zombie. If you don't control an Army, create a 0/0 black Zombie Army creature token first.", "Amass Zombies 1", "Dreadhorde Invasion"),
  k("Annihilator", "702.86", "Whenever this creature attacks, defending player sacrifices two permanents of their choice.", "Annihilator 2", "Artisan of Kozilek"),
  k("Buyback", "702.27", "You may pay an additional {3} as you cast this spell. If you do, put this card into your hand as it resolves.", "Buyback {3}", "Reiterate"),
  k("Cascade", "702.85", "When you cast this spell, exile cards from the top of your library until you exile a nonland card that costs less. You may cast it without paying its mana cost. Put the exiled cards on the bottom in a random order."),
  k("Changeling", "702.73", "This card is every creature type."),
  k("Connive", "701.50", "Draw a card, then discard a card. If you discarded a nonland card, put a +1/+1 counter on this creature."),
  k("Convoke", "702.51", "Your creatures can help cast this spell. Each creature you tap while casting this spell pays for {1} or one mana of that creature's color."),
  k("Crew", "702.122", "Tap any number of creatures you control with total power 1 or more: This Vehicle becomes an artifact creature until end of turn.", "Crew 1", "Hedge Shredder"),
  k("Cumulative upkeep", "702.24", "At the beginning of your upkeep, put an age counter on this permanent, then sacrifice it unless you pay its upkeep cost for each age counter on it."),
  k("Cycling", "702.29", "{2}, Discard this card: Draw a card.", "Cycling {2}", "Sheltered Thicket"),
  k("Deathtouch", "702.2", "Any amount of damage this deals to a creature is enough to destroy it."),
  k("Defender", "702.3", "This creature can't attack."),
  k("Delve", "702.66", "Each card you exile from your graveyard while casting this spell pays for {1}."),
  k("Devoid", "702.114", "This card has no color."),
  k("Double strike", "702.4", "This creature deals both first-strike and regular combat damage."),
  k("Dredge", "702.52", "If you would draw a card, you may mill two cards instead. If you do, return this card from your graveyard to your hand.", "Dredge 2", "Dakmor Salvage"),
  k("Echo", "702.30", "At the beginning of your upkeep, if this came under your control since the beginning of your last upkeep, sacrifice it unless you pay its echo cost."),
  k("Equip", "702.6", "{1}: Attach to target creature you control. Equip only as a sorcery.", "Equip {1}", "Swiftfoot Boots"),
  k("Evolve", "702.100", "Whenever a creature you control enters, if that creature has greater power or toughness than this creature, put a +1/+1 counter on this creature."),
  k("Exalted", "702.83", "Whenever a creature you control attacks alone, that creature gets +1/+1 until end of turn."),
  k("Explore", "701.44", "Reveal the top card of your library. Put that card into your hand if it's a land. Otherwise, put a +1/+1 counter on this creature, then put the card back or put it into your graveyard."),
  k("Extort", "702.101", "Whenever you cast a spell, you may pay {W/B}. If you do, each opponent loses 1 life and you gain that much life."),
  k("Fear", "702.36", "This creature can't be blocked except by artifact creatures and/or black creatures."),
  k("Fight", "701.14", "Each deals damage equal to its power to the other."),
  k("First strike", "702.7", "This creature deals combat damage before creatures without first strike."),
  k("Flash", "702.8", "You may cast this spell any time you could cast an instant."),
  k("Flashback", "702.34", "You may cast this card from your graveyard for its flashback cost. Then exile it."),
  k("Flying", "702.9", "This creature can't be blocked except by creatures with flying or reach."),
  k("Foretell", "702.143", "During your turn, you may pay {2} and exile this card from your hand face down. Cast it on a later turn for its foretell cost."),
  k("Goad", "701.15", "Until your next turn, that creature attacks each combat if able and attacks a player other than you if able."),
  k("Haste", "702.10", "This creature can attack and {T} as soon as it comes under your control."),
  k("Hexproof", "702.11", "This creature can't be the target of spells or abilities your opponents control."),
  k("Indestructible", "702.12", "Effects that say \"destroy\" don't destroy this artifact.", "Indestructible", "Darksteel Ingot"),
  k("Infect", "702.90", "This creature deals damage to creatures in the form of -1/-1 counters and to players in the form of poison counters."),
  k("Investigate", "701.16", "Create a Clue token. It's an artifact with \"{2}, Sacrifice this token: Draw a card.\""),
  k("Kicker", "702.33", "You may pay an additional {4} as you cast this spell.", "Kicker {4}", "Burst Lightning"),
  k("Lifelink", "702.15", "Damage dealt by this creature also causes you to gain that much life."),
  k("Madness", "702.35", "If you discard this card, discard it into exile. When you do, cast it for its madness cost or put it into your graveyard."),
  k("Manifest", "701.40", "Put that card onto the battlefield face down as a 2/2 creature. Turn it face up any time for its mana cost if it's a creature card."),
  k("Menace", "702.111", "This creature can't be blocked except by two or more creatures."),
  k("Mill", "701.17", "To mill a card, a player puts the top card of their library into their graveyard."),
  k("Morph", "702.37", "You may cast this card face down as a 2/2 creature for {3}. Turn it face up any time for its morph cost."),
  k("Overload", "702.96", "You may cast this spell for its overload cost. If you do, change \"target\" in its text to \"each.\""),
  k("Partner", "702.124", "You can have two commanders if both have partner."),
  k("Partner with", "702.124", "When this creature enters, target player may put Merry into their hand from their library, then shuffle.", "Partner with Merry", "Pippin, Warden of Isengard"),
  k("Persist", "702.79", "When this creature dies, if it had no -1/-1 counters on it, return it to the battlefield under its owner's control with a -1/-1 counter on it."),
  k("Proliferate", "701.34", "Choose any number of permanents and/or players, then give each another counter of each kind already there."),
  k("Protection", "702.16", "This creature can't be blocked, targeted, dealt damage, enchanted, or equipped by anything white.", "Protection from white", "Archon of Absolution"),
  k("Prowess", "702.108", "Whenever you cast a noncreature spell, this creature gets +1/+1 until end of turn."),
  k("Reach", "702.17", "This creature can block creatures with flying."),
  k("Rebound", "702.88", "If you cast this spell from your hand, exile it as it resolves. At the beginning of your next upkeep, you may cast this card from exile without paying its mana cost."),
  k("Regenerate", "701.19", "The next time this creature would be destroyed this turn, instead tap it, remove it from combat, and heal all damage on it."),
  k("Scry", "701.22", "Look at the top card of your library. You may put that card on the bottom.", "Scry 1", "Path of Ancestry"),
  k("Shroud", "702.18", "This creature can't be the target of spells or abilities."),
  k("Station", "702.184", "Tap another creature you control: Put charge counters equal to its power on this Spacecraft. Station only as a sorcery. It's an artifact creature at 8+.", "Station", "Exploration Broodship"),
  k("Storm", "702.40", "When you cast this spell, copy it for each spell cast before it this turn. You may choose new targets for the copies."),
  k("Surveil", "701.25", "Look at the top card of your library. You may put it into your graveyard.", "Surveil 1", "Consider"),
  k("Suspend", "702.62", "Rather than cast this card from your hand, you may pay {G} and exile it with two time counters on it. At the beginning of your upkeep, remove a time counter. When the last is removed, you may cast it without paying its mana cost.", "Suspend 2—{G}", "Search for Tomorrow"),
  k("Trample", "702.19", "This creature can deal excess combat damage to the player or planeswalker it's attacking."),
  k("Undying", "702.93", "When this creature dies, if it had no +1/+1 counters on it, return it to the battlefield under its owner's control with a +1/+1 counter on it."),
  k("Unearth", "702.84", "{2}{B}: Return this card from your graveyard to the battlefield. It gains haste. Exile it at the beginning of the next end step or if it would leave the battlefield. Unearth only as a sorcery.", "Unearth {2}{B}", "Skorpekh Lord"),
  k("Vigilance", "702.20", "Attacking doesn't cause this creature to tap."),
  k("Ward", "702.21", "Whenever this creature becomes the target of a spell or ability an opponent controls, counter it unless that player pays {2}.", "Ward {2}", "Adrix and Nev, Twincasters"),
];
const BY = new Map(KEYWORDS.map((x) => [x.name.toLowerCase(), x]));

// Words any reminder text may hold, so sharing them proves nothing.
const COMMON = new Set("a an and as be can creature for if in it its may of on or permanent spell ability target that the this to with you your".split(" "));
const telling = (text: string) => new Set((text.toLowerCase().replace(/\{[^}]*\}/g, " ").match(/[a-z']+/g) ?? []).filter((w) => !COMMON.has(w)));
/** How much of a keyword's own definition a card's text in parentheses says, from 0 to 1. */
function said(text: string, k: Keyword): number {
  const held = [...telling(k.text)];
  const words = telling(text);
  return held.filter((w) => words.has(w)).length / held.length;
}
/** Section 701, the verbs (Scry, Fight): their printed text hardly varies, so a match has to be closer. */
const isAction = (k: Keyword) => k.rule.startsWith("701.");
/** Whether that text explains this keyword alone, and not a mana symbol or (also) another keyword the card has. */
const explains = (text: string, k: Keyword, all: readonly Keyword[]) => said(text, k) >= (isAction(k) ? 0.5 : 0.25) && !all.some((o) => o !== k && said(text, o) >= 0.75);

/**
 * The keywords a card has that we hold a definition for, in the order they stand on the card. The card's own printed
 * reminder text wins, because it carries this card's cost or number. An ability word (Landfall) has no definition in the
 * rules, so it is never one of these.
 */
export function keywordsOnCard(names: readonly string[], oracleText: string): Keyword[] {
  // "Partner with Merry" is not "Partner": the card data lists both, and only the pair may lead together.
  const named = names.some((n) => n.toLowerCase() === "partner with") ? names.filter((n) => n.toLowerCase() !== "partner") : names;
  const all = named.flatMap((n) => BY.get(n.toLowerCase()) ?? []);
  return all
    .map((x) => {
      // An action is a verb: a card says "it fights" or "is goaded".
      const word = x.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + (isAction(x) ? "(?:e?s|e?d)?" : "");
      const at = oracleText.search(new RegExp(`\\b${word}\\b`, "i"));
      // "Ward {3} (…)" and "Ward—Pay 3 life. (…)"; never across a comma or a semicolon, where the text belongs to the next keyword.
      // A partner's name can hold a comma ("Partner with Okaun, Eye of Chaos").
      const stop = x.name === "Partner with" ? ";.\\n(" : ",;.\\n(";
      const own = [...oracleText.matchAll(new RegExp(`\\b${word}\\b[^${stop}]*\\.?\\s?\\(([^)]+)\\)`, "gi"))].map((m) => m[1]).find((t) => explains(t, x, all));
      return { at: at < 0 ? Infinity : at, k: own ? { name: x.name, rule: x.rule, text: own } : x };
    })
    .sort((a, b) => (a.at === b.at ? 0 : a.at - b.at))
    .map((x) => x.k);
}
