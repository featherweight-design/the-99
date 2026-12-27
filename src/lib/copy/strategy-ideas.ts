// Strategies for this commander (`design/design_handoff_the99_commander_strategies/`): the commander page's section.
import type { StrategyOut } from "../commander-strategies/kept";
import type { StrategyKind, StrategyNeeds, StrategyRole } from "../commander-strategies/types";

/** The missing cards in a sentence: with none of them in, there are no others. */
const others = (k: number, none: boolean) => (none ? (k === 1 ? "it" : "them") : k === 1 ? "the other one" : `the other ${k}`);

const count = (n: number, of: number) => (n === of ? `All ${of} of its cards` : `${n} of its ${of} cards`);

export const strategyIdeasCopy = {
  /** On a strategy the lower brackets take apart. */
  needs: {
    name: (bracket: string) => `Needs ${bracket}.`,
    why: ({ out, of, why }: StrategyNeeds) => (out === 1 && of > 1
      ? `1 of its ${of} cards ${{ lands: "is mass land denial", turns: "takes an extra turn", changers: "is a Game Changer" }[why]}, and lower brackets leave it out.`
      : `${count(out, of)} ${{ lands: "are mass land denial", turns: "take extra turns", changers: "are Game Changers" }[why]}, and lower brackets leave them out.`),
  },
  heading: "Strategies for this commander",
  typical: "Typical strategy",
  less: "Less obvious strategies",
  decks: (n: number) => `${n.toLocaleString("en-US")} ${n === 1 ? "deck" : "decks"}`,
  kind: { build: "Whole deck", add: "Addition" } satisfies Record<StrategyKind, string>,
  role: {
    strategy: "A plan to build around",
    win: "Another way to win",
    layer: "Works beside your main plan",
    flex: "Fills a few open slots",
    defense: "Keeps you alive",
  } satisfies Record<StrategyRole, string>,
  own: (n: number, of: number) => `You own ${n} of its ${of} cards`,
  ownTypical: (n: number, of: number) => `You own ${n} of its ${of} key cards`,
  how: "How it works",
  shut: "Show less",
  /** Spoken in place of the words above, which say the same thing on every card. */
  howAria: (name: string) => `How ${name} works`,
  shutAria: (name: string) => `Show less of ${name}`,
  themes: "What its decks build around",
  inclusion: (pct: number) => `In ${pct}% of its decks`,
  why: "Why it works",
  cards: "Key cards",
  early: "Before it gets going",
  stops: "What stops it",
  hinge: (card: string) => `It leans on one card, ${card}.`,
  showAll: (n: number) => `Show all ${n} cards`,
  showFewer: "Show fewer",
  owned: "owned",
  noPrice: "—",
  noPriceAria: "not owned, no price",
  build: "Build with this →",
  buildAria: (name: string) => `Build with ${name}`,
  buildNote: "Starts a new deck with that strategy. Free, or 3 credits with Guided build.",
  /** The reader's deck with this commander that runs the most of a strategy's cards. */
  deckRuns: (n: number, of: number, deck: string) => (n === 0 ? `None are in ${deck}` : `${n} of ${of} ${n === 1 ? "is" : "are"} in ${deck}`),
  deckUse: "Use it there →",
  deckUseAria: (name: string, deck: string) => `Use ${name} in ${deck}`,
  /** Tuning's Refine strategy. */
  refine: {
    name: "Refine strategy",
    purpose: "Every strategy for this commander, measured against this deck.",
    cost: "free to read · swaps 1–2 credits",
    now: "How this deck wins",
    edit: "Edit in the full Overview →",
    pick: (commander: string) => `Strategies for ${commander}`,
    inDeck: (n: number, of: number) => (n === 0 ? "This deck has none of its cards" : n === of ? `This deck has all ${of} of its cards` : `This deck has ${n} of its ${of} cards`),
    more: (n: number) => `You own ${n} more`,
    row: "in this deck",
    maybe: (n: number) => `Send the other ${n === 1 ? "one" : n} to the Maybeboard`,
    maybeAria: (n: number, name: string) => `Send the other ${n === 1 ? "card" : `${n} cards`} of ${name} to the Maybeboard`,
    /** Every card the deck is missing is there. */
    sent: (n: number) => (n === 1 ? "The other one is on the Maybeboard" : `The other ${n} are on the Maybeboard`),
    undo: "Undo",
    undoAria: (name: string) => `Undo sending ${name} to the Maybeboard`,
    swaps: "See the swaps →",
    swapsAria: (name: string) => `See the swaps for ${name}`,
    foot: "See the swaps opens Suggested changes, aimed at that strategy. A run costs 1–2 credits, and nothing changes until you accept a swap. The Maybeboard is free.",
    loading: "Reading the strategies",
    failed: {
      tag: "Couldn’t load",
      heading: "We couldn’t load the strategies",
      body: "Open Refine strategy again to retry.",
      kept: "your list is untouched · nothing was spent",
    },
  },
  /** Suggested changes aimed at a strategy. */
  toward: {
    label: "Toward",
    change: "Change",
    has: (n: number, of: number) => `Your deck has ${n === 0 ? "none" : n} of its ${of} cards. ${of - n === 1 ? "This one is" : `These ${of - n} are`} missing:`,
    bracketSet: (name: string, bracket: string) => `${name} needs ${bracket}. For another bracket, choose a different strategy.`,
    lead: "We suggest a card to take out for each missing card. You pick which swaps to make.",
    also: "Anything else we should know?",
    /** Which missing cards Kept for this deck leaves out: by name when there are one or two. */
    limits: (out: readonly string[], of: number) => {
      const left = of - out.length;
      const which = out.length <= 2 ? new Intl.ListFormat("en-US").format(out) : left === 0 ? `all ${of} cards` : `${out.length} of the ${of} cards`;
      return `These limits leave out ${which}, so ${left === 0 ? "there’s nothing to swap in" : `we’ll suggest ${left} ${left === 1 ? "swap" : "swaps"}`}.`;
    },
    /** Why one of the typical strategy's cards comes in: how many of the commander's decks run it. */
    typicalWhy: (pct: number | null) => (pct === null ? "One of the cards this commander’s decks are built around." : `${pct}% of this commander’s decks run it.`),
    /** Over a run's results and in History: what it was aimed at. */
    aimed: (name: string) => `Toward ${name}`,
  },
  /** The Strategy, Bracket and Cards steps of Guided build. */
  guided: {
    /** The Bracket step, when a picked strategy sets it. */
    bracketSet: (name: string, bracket: string) => `${name} needs ${bracket}. For another bracket, choose a different strategy.`,
    change: "Change strategy",
    /** The bracket the build doesn't offer by itself. */
    unlimited: (n: number, name: string) => `Built like High-Power, plus the ${n === 1 ? "card" : `${n} cards`} from ${name} that ${n === 1 ? "takes" : "take"} it further.`,
    sub: "Swap the typical strategy for one of these, add one beside it, or skip them. No extra cost.",
    press: { build: "Use this plan", add: "Add this", remove: "Remove" },
    pressAria: (what: "build" | "add" | "remove", name: string) => `${{ build: "Use", add: "Add", remove: "Remove" }[what]} ${name}`,
    head: "You’re building toward",
    plan: "Your plan",
    also: "Also adding",
    planLine: (themes: string | null) => (themes === null ? "This plan leads the build. Remove it to go back." : `This plan leads the build in place of ${themes}. Remove it to go back.`),
    confirm: "Build this plan",
    /** Under Only cards I own, before and after it is selected. Absent when the player owns them all. */
    ownLine: (own: number, of: number) => own === 0
      ? `You own none of your strategy’s ${of} cards, so the deck will follow it loosely.`
      : `You own ${own} of your strategy’s ${of} cards. The other ${of - own} ${of - own === 1 ? "stays" : "stay"} out.`,
    /** What the build keeps of a strategy, under the card choice picked now. */
    keeps: (n: number, of: number, name: string) => (n === 0 ? `None of the cards from ${name}` : n === of ? `${of} cards from ${name}` : `${n} of the ${of} cards from ${name}`),
  },
  /** Guided build's wait: what a finished step says about the strategy. */
  wait: {
    pool: (n: number, kind: StrategyKind) => `${n} from your ${kind === "build" ? "plan" : "addition"}`,
    toward: (name: string) => `Building toward ${name}`,
    plus: (name: string) => `plus ${name}`,
    held: (n: number, kind: StrategyKind) => (n === 1 ? `its 1 ${kind === "build" ? "plan" : "addition"} card still in` : `all ${n} ${kind === "build" ? "plan" : "addition"} cards still in`),
  },
  /** The built deck's Ready screen. */
  ready: {
    plan: "Plan",
    also: "Also added",
    head: { build: "Your plan", add: "Your addition" } satisfies Record<StrategyKind, string>,
    all: (of: number) => `All ${of} of its cards are in.`,
    some: (n: number, of: number) => (n === 0 ? `None of its ${of} cards are in.` : n === 1 ? `1 of its ${of} cards is in.` : `${n} of its ${of} cards are in.`),
    /** Why the others are out, said only when it is why. */
    out: {
      owned: (k: number, none: boolean) => `You don’t own ${others(k, none)}, and this build buys nothing.`,
      held: (k: number, none: boolean) => `You have no spare copy of ${others(k, none)}, and this build buys nothing.`,
      price: (k: number, none: boolean, cap: string) => (none ? `New copies cost more than ${cap} each.` : `${k === 1 ? "A new copy of the other one costs" : `New copies of the other ${k} cost`} more than ${cap}${k === 1 ? "" : " each"}.`),
      unsold: (k: number, none: boolean) => `We found no price for ${others(k, none)}.`,
      budget: (k: number, none: boolean) => `Your budget didn’t stretch to ${others(k, none)}.`,
      bracket: (k: number, none: boolean) => `Your bracket rules out ${others(k, none)}.`,
      words: (k: number, none: boolean) => `You asked us to leave out ${others(k, none)}.`,
      limits: (k: number, none: boolean) => `The limits you set rule out ${others(k, none)}.`,
    } satisfies Record<StrategyOut | "limits", (k: number, none: boolean, cap: string) => string>,
    showAll: (n: number) => `Show all ${n}`,
    showFewer: "Show fewer",
    how: "How to play it",
    less: "Show less",
  },
};
