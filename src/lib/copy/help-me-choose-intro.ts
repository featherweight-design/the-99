// Help me choose intro — copy (Help me choose intro PR 2).
//
// Transcribed verbatim from the handoff's `help-me-choose-intro · copy strings.ts`
// (design/design_handoff_the99_help_me_choose/addendum-intro, READINESS Yellow, G4), then run through
// /copy-review on 2026-11-24 with every string kept. The paid tile's `1 credit` pill is not here: it
// draws `helpMeChooseCopy.read.cost`, the same words the form's press carries.

export const helpMeChooseIntroCopy = {
  kicker: "How it works",
  title: "Describe the deck and see which commanders fit.",
  lead: "Every commander is ranked by how many of its possible decks match your answers. The 99 gives you its reasoning for each suggestion.",
  exampleAsk: "Example · Dinosaurs · under $150",
  exampleName: "Ghalta, Primal Hunger",
  /** The example's fit line: the figure, then the rest of the line. */
  exampleFitFigure: "91%",
  exampleFit: "of its decks are Dinosaurs",
  exampleOwn: "you own 79 of its 99 · about $135 to buy",
  steps: [
    { title: "Set your constraints", line: "Colors, themes, sets, budget, bracket. Every answer is optional." },
    { title: "See who fits", line: "The closest fits lead, each with a figure showing how it ranks." },
    { title: "Build it", line: "Pick a commander to start a deck with one of The 99’s building tools." },
  ],
  free: { title: "Free", line: "Searching commanders against your constraints based on EDHREC data, ranking recommended results, and reviewing past runs in your History." },
  paid: {
    title: "Describe the deck",
    line: "Optional · Describe a deck in your own words and The 99 uses it to get more accurate results against the Free pool of recommendations.",
    jump: "Go to “Describe the deck”",
    /** The jump link's trailing arrow, set off by a non-breaking space. */
    jumpArrow: "\u00a0\u2193",
    /** The reader's own daily limit. Omitted while credits are off. */
    weekly: "3 free credits a week, shared by every tool",
    daily: (free: number) => (free === 1 ? "1 free credit a day, shared by every tool" : `${free} free credits a day, shared by every tool`),
  },
  hide: "Hide",
  folded: "How Help me choose works",
  foldedTail: "Free · 1 credit with “Describe the deck”",
  foldedAria: "Show how Help me choose works",
} as const;
