// Sample hand copy (design_handoff_the99_sample_hand, approved R4 2026-12-18). US English. No em dashes.

export const sampleHandCopy = {
  title: "Sample hand",
  count: (n: number) => (n === 1 ? "1 card" : `${n} cards`),
  /** The caption is lands, then spells, joined by " · " in the box. */
  lands: (n: number) => (n === 1 ? "1 land" : `${n} lands`),
  spells: (n: number) => (n === 1 ? "1 spell" : `${n} spells`),
  mulligan: (n: number) => (n === 1 ? "free mulligan" : `mulligan ${n}`),
  newHand: "New hand",
  mulliganButton: "Mulligan",
  draw: "Draw",
  draws: "DRAWS",
  turn: (t: number) => `Turn ${t}`,
  libraryEmpty: "No cards left to draw.",
  mulliganCap: "Six mulligans is the most a hand can take here.",
  drawAria: (name: string, t: number) => `${name}, turn ${t}`,
  pick: (n: number) => (n === 1 ? "Choose 1 card to put on the bottom." : `Choose ${n} cards to put on the bottom.`),
  picked: "BOTTOM",
  putBottom: "Put on the bottom",
  tooFew: (n: number) => `A hand needs 7 cards. This deck has ${n} besides the commander.`,
  odds: "LAND ODDS",
  rows: {
    opening: "2 to 4 lands in your 7",
    freeMulligan: "Same, with the free mulligan",
    turn3: "3 lands by turn 3",
    turn4: "4 lands by turn 4",
  },
  foot: (lands: number, library: number) =>
    lands === 1
      ? `Odds from 1 land in ${library} cards, drawing on turn 1. Ramp spells aren't counted as lands.`
      : `Odds from ${lands} lands in ${library} cards, drawing on turn 1. Ramp spells aren't counted as lands.`,
  doorClause: (pct: number, lands: number) => `${pct}% of opening 7s hold 2 to 4 of your ${lands} lands`,
  /** The chevron is drawn beside it, hidden from screen readers. */
  doorPress: "Draw a hand",
  /** The deck header button (both widths); icon-only under 480px on a phone, this stays its name. */
  headerButton: "Sample hand",
  handAria: (n: number, lands: number) =>
    lands === 1 ? `Sample hand, ${n} cards, 1 land` : `Sample hand, ${n} cards, ${lands} lands`,
};
