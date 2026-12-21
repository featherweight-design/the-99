// The strategies a deck can be built or tuned toward: the name and one plain sentence each, as the Guided build and Upgrade
// sheets draw them. Keyed by EDHREC theme slug (`precons/upgrade/detect.ts` holds how a card is matched to one). The build's
// prompts read the same words, so an edit here also changes how the model is told about the strategy.

export const strategiesCopy = {
  known: {
    artifacts: { label: "Artifacts", blurb: "Play many artifacts and reward each one." },
    tokens: { label: "Tokens", blurb: "Make creature tokens and use them in numbers." },
    treasure: { label: "Treasure", blurb: "Make Treasure tokens for mana and payoffs." },
    counters: { label: "+1/+1 counters", blurb: "Put +1/+1 counters on creatures and grow them." },
    "1-1-counters": { label: "+1/+1 counters", blurb: "Put +1/+1 counters on creatures and grow them." },
    "-1-1-counters": { label: "-1/-1 counters", blurb: "Shrink creatures with -1/-1 counters." },
    flying: { label: "Fliers", blurb: "Win in the air with evasive creatures." },
    lifegain: { label: "Lifegain", blurb: "Gain life and turn it into advantage." },
    sacrifice: { label: "Sacrifice", blurb: "Sacrifice permanents for value." },
    graveyard: { label: "Graveyard", blurb: "Fill the graveyard and use it." },
    reanimator: { label: "Reanimator", blurb: "Return big creatures from the graveyard." },
    spellslinger: { label: "Spells", blurb: "Cast many instants and sorceries and reward each one." },
    enchantments: { label: "Enchantments", blurb: "Play many enchantments and reward each one." },
    equipment: { label: "Equipment", blurb: "Equip creatures with Equipment." },
    auras: { label: "Auras", blurb: "Enchant creatures with Auras." },
    voltron: { label: "Voltron", blurb: "Make one creature huge and win through it." },
    landfall: { label: "Landfall", blurb: "Play lands for a trigger each time." },
    lands: { label: "Lands", blurb: "Get extra lands and use them." },
    ramp: { label: "Ramp", blurb: "Make extra mana to cast big spells early." },
    draw: { label: "Card draw", blurb: "Draw many cards and use them." },
    blink: { label: "Blink", blurb: "Flicker creatures to use their enters-the-battlefield effects again." },
    burn: { label: "Burn", blurb: "Deal direct damage to creatures and players." },
    mill: { label: "Mill", blurb: "Put cards from libraries into graveyards." },
    wheels: { label: "Wheels", blurb: "Make every player discard and draw a new hand." },
    theft: { label: "Theft", blurb: "Take and cast other players' cards." },
    group: { label: "Group hug", blurb: "Give every player something and benefit from it." },
  },
  /** The plan a precon's stored Overview already names, offered beside the ones above. */
  overview: "The Overview's plan",
  /** A creature type's strategy ("Dragons"), which has no entry above. */
  tribal: (typeName: string) => `Play many ${typeName} and reward each one.`,
};
