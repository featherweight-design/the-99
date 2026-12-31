// Discovery R2 and R3 (plan `2026-10-16-discovery-r2-r3.md`): the showcase, the "?" on every screen, the
// first-run tour and tools where the need is. Handoff: `design/design_handoff_the99_discovery_onboarding/`,
// copy from `discovery-r2 · copy strings.ts` after /copy-review. Each PR of the line adds the strings it ships.

import type { AboutScreen, DeckView } from './about';
import { suggestedChangesV2Cost } from './suggested-changes-v2-price';
import { creditsCopy } from './credits';

/** Each screen's name as the Reference and the "?" print it (README-r2, "Screens: every entry's `screen`"). */
export const SCREEN_NAMES: Record<AboutScreen, string> = {
  home: 'Home',
  collection: 'Collection · Cards',
  'card-details': 'Card details',
  sets: 'Collection · Sets',
  proxies: 'Collection · Proxies',
  history: 'Collection · History',
  wishlist: 'Collection · Wishlist',
  upload: 'Upload a file',
  commanders: 'Commanders',
  discover: 'Discover',
  'new-deck': 'New deck and precons',
  decks: 'Decks',
  deck: 'A deck',
  cart: 'Shopping for all decks',
  friends: 'Friends',
  play: 'Play',
  account: 'Account menu',
  settings: 'Settings',
  credits: 'Credits',
};

export const DECK_VIEW_NAMES: Record<DeckView, string> = {
  'your-deck': 'Your deck',
  shopping: 'Shopping',
  stats: 'Stats',
  notes: 'Notes',
  analysis: 'Analysis',
  tuning: 'Tuning',
  games: 'Games',
  versions: 'Versions',
};

/** `A deck · Shopping`, or a screen with no view by its own name. */
export function screenName(place: { screen: AboutScreen; view?: DeckView }): string {
  const screen = SCREEN_NAMES[place.screen];
  return place.view ? `${screen} · ${DECK_VIEW_NAMES[place.view]}` : screen;
}

// ---- R2·5 · About's tabs and the Tools tab (README-r2 C1 to C3, R2b). /copy-review 2026-10-17: the none-lines speak
// of a full deck, never 99 (R2 gap 2); the options-A/B keys are dropped (R2 gap 14); every tool that needs a deck has a
// none-line, and Friends' spares' names no friend, since nothing the page reads can say which one.

export const aboutShapeCopy = {
  title: 'About The 99',
  referenceSub: 'Every entry, by the screen it lives on.',
  reference: 'Reference',
} as const;

export type ToolCopy = {
  name: string;
  line: string;
  /** Where Try it goes for a tool that opens no deck, drawn as the card's footer (an arrow ring follows it). */
  press?: string;
  /** What the tool needs when no deck fits it. */
  none?: string;
  /** Somewhere useful to go when none fits. */
  door?: string;
};

/** Find a deck and Stats for your decks open a page, but read the reader's decks: with none, they say so. */
const NEEDS_A_DECK = 'Needs a deck, and you have none yet.';
const NEEDS_A_FULL_DECK = 'Needs a full deck. None of yours is full yet.';
/** What Suggested changes v2 does: the Written for you row's `what`, swapped in by `writtenForYou` (`showcase.ts`; its
 *  switch, SUGGESTED_CHANGES_V2_ENABLED, retired 2026-12-21). v2 asks how many, 1 to 15. The tool card's line is its own. */
const SUGGESTED_V2_LINE = '1 to 15 swaps, as many as you ask for. Your words lead, then your games, their notes, and the list.';

export const showcaseCopy = {
  /** A tool card's picture. */
  pictureAlt: (name: string) => `${name}, on a real screen of the app`,
  /** Every tool that reads the reader's decks, when they have none. */
  needsADeck: NEEDS_A_DECK,
  /** Collection Sync with no earlier upload to merge against (G14): the card still offers the upload. */
  syncNoBase: 'Needs a file you uploaded before. Your first one starts it.',
  /** A deck card's one button (About R4 board 5), and so its accessible name. */
  tryOn: (deck: string) => `Try it on ${deck}`,
  tools: {
    'help-me-choose': { name: 'Help me choose', line: 'Say what you want, and we’ll rank commanders by how well they fit it, owned or not.', press: 'Open Help me choose' },
    precons: { name: 'Precons', line: 'Any Commander precon, with how many of its cards you already own.', press: 'Browse precons' },
    'top-off': { name: 'Top off', line: 'Ranks cards for a deck’s open slots, prioritizing the ones you own. Nothing is added until you say so.', none: 'Needs a deck with open slots. All of yours are full.' },
    'proposed-cuts': { name: 'Proposed cuts', line: 'Counts where a deck runs long. Name the cuts to see which cards.', none: 'Needs a deck that runs long. None of yours does.' },
    'suggested-changes': {
      name: 'Suggested changes',
      // Suggested changes v2's Try it line, verbatim from its handoff (`suggested-changes-v2 · copy strings.ts`,
      // about.tryIt), as the About-Errata board draws it. v10's line went with v2's switch (retired 2026-12-21).
      line: 'Say what to change. Pick from more cards to add and to cut than you need.',
      none: NEEDS_A_FULL_DECK,
    },
    'mana-balance': { name: 'Mana Balance', line: 'Counts every source of each color against the mana costs of your cards.', none: NEEDS_A_FULL_DECK },
    'stand-ins': { name: 'Cheaper stand-ins', line: 'For a card over your price limit: cards that can do a similar job for less.', none: 'Needs a card over a deck’s price limit. None of yours has one.' },
    'friend-spares': { name: 'Friends’ spares', line: 'A friend’s spare copy of a card your deck still needs, before you buy one.', none: 'Needs a friend with a spare of a card you’re missing. No one has one right now.', door: 'Open Friends →' },
    'find-a-deck': { name: 'Find a deck', line: 'Reads your decks for the one a card you own fits best.', press: 'Try it on a card', none: NEEDS_A_DECK },
    wishlist: { name: 'Wishlist', line: 'Cards you want that no deck is asking for. A card leaves once you have enough.', press: 'Open your wishlist' },
    'collection-sync': { name: 'Collection Sync', line: 'Merges a new file with what you changed in The 99, card by card, and only calls out the differences.', press: 'Upload a file' },
    matchups: { name: 'Matchups', line: 'Splits a deck’s games by the commander, colors, or opponents.', none: 'Needs a game logged with who you played against.' },
    lineup: { name: 'Stats for your decks', line: 'Every deck side by side: when each last played, and how it went.', press: 'Open Stats', none: NEEDS_A_DECK },
    friends: { name: 'Friends and pods', line: 'Add the people you play with, then seat them when you log a game.', press: 'Open Friends' },
  } satisfies Record<string, ToolCopy>,
} as const;

/**
 * Written for you (R2b): the spenders the welcome sheet lists, from the fewest credits a run to the most
 * (Hugh, 2026-12-26). The first five are the credits entry's caption lines as
 * they rendered while every switch they followed was retired (always on), held here now the About catalog is retiring;
 * Upgrade this precon and the Guided build are written here and listed while the reader's PRECON_UPGRADE_ENABLED is on
 * (`writtenForYou`; the Guided build rides that switch).
 * `tour` is the row's chip on the first-run tour's Credits stop (Hugh's walkthrough, 2026-11-29); `short` stays the
 * sheet's and the landing page's pill.
 */
export const writtenForYouCopy = {
  rows: [
    { id: 'overview', name: 'Overview', where: 'A deck’s Analysis tab', what: 'Reads the whole list and says what the deck does and how it wins.', cost: '1 credit each', short: 'each', tour: '1 per deck', tourCost: '1 credit per deck' },
    { id: 'look-deeper', name: 'Proposed cuts', where: 'A deck’s Tuning tab', what: 'Names the cards to cut, not just where the deck runs long.', cost: '1 credit per run', short: 'per run', tour: '1 per run', tourCost: '1 credit per run' },
    { id: 'help-me-choose', name: 'Help me choose: Describe the deck', where: 'New deck', what: 'Reads what you type and ranks commanders against it.', cost: '1 credit per search', short: 'per search', tour: '1 per run', tourCost: '1 credit per run' },
    { id: 'find-a-deck-read', name: 'Which deck needs it most?', where: 'A card in no deck', what: 'Takes a card through each deck’s plan and names the ones it really helps.', cost: '1 credit per read', short: 'per read', tour: '1 per run', tourCost: '1 credit per run' },
    { id: 'suggested', name: 'Suggested changes', where: 'A deck’s Tuning tab', what: 'Up to five swaps, read from your games, their notes, and the list.', cost: '1 credit per run', short: 'per run', tour: '1 per run', tourCost: '1 credit per run' },
    // A 2-credit tool (the Guided build below is 3): the number leads its pill, as the Suggested changes v2 row's `2 per run`
    // does; the five 1-credit pills stay bare. Listed while the reader's PRECON_UPGRADE_ENABLED is on (`writtenForYou`). Run 12 to 18
    // swaps (`MIN_SWAPS`, `MAX_SWAPS`), flat 2 credits (`UPGRADE_UNITS`).
    { id: 'upgrade', name: 'Upgrade this precon', where: 'A precon’s page', what: 'Swaps 12 to 18 of a precon’s cards for a more focused game plan, at the same bracket or higher.', cost: '2 credits per run', short: '2 per run', tour: '2 per run', tourCost: '2 credits per run' },
    // About refresh R2, G7 (Hugh 2026-12-20): the Guided build on New deck's build choice, flat 3 credits since guided v2 (`GUIDED_V2_UNITS`). It rides
    // Upgrade's switch, so it is listed with it, last. Its words describe the v2 draft (the choice row's v2 line); this copy ships with the v2 launch, so it never states v1's price.
    { id: 'guided', name: 'Guided build', where: 'New deck, or a commander’s page', what: 'Drafts the whole 99 toward the themes you pick, then checks it against your bracket and budget.', cost: '3 credits per build', short: '3 per build', tour: '3 per build', tourCost: '3 credits per build' },
  ],
  /** The `suggested` row's words for Suggested changes v2 (Hugh 2026-10-30; its switch retired 2026-12-21): v2 asks how many
   *  cards to change, 1 to 15 (`MIN_COUNT`, `MAX_COUNT`), and costs 1 credit below 5 and 2 from there.
   *  `writtenForYou` swaps them in. */
  suggestedV2: {
    what: SUGGESTED_V2_LINE,
    cost: suggestedChangesV2Cost,
    short: '1–2 per run',
    tour: '1–2 per run',
    tourCost: suggestedChangesV2Cost,
  },
  free: 'Finding a deck’s bracket is free, and so is reopening a past Help me choose.',
} as const;

/**
 * The free group of the one credits modal (D9, C7): the free tools that have a landing, each drawn as its name and its
 * where line (the link), with no cost text, since the group's own heading (`landingCopy.credits.free`) says free.
 */
export const welcomeFreeCopy = {
  rows: [
    { id: 'consider', name: 'Consider', where: 'A deck’s Tuning tab' },
    // Mana Balance is the second free Tuning tool, its name the hub's own.
    { id: 'mana-balance', name: showcaseCopy.tools['mana-balance'].name, where: 'A deck’s Tuning tab' },
    { id: 'find-a-deck', name: 'Find a deck', where: 'A card in no deck' },
  ],
} as const;

// ---- R2·6a · the Reference tab (README-r2 C5, R2b's note). /copy-review 2026-10-17: the search's none and note lines
// replace the shipped title-only ones (G17); `reachesThis` names the shipped How it works row an entry points at.

/** Where each screen lives, printed beside its head (`/collection`, `a deck`). */
export const SCREEN_WHERE: Record<AboutScreen, string> = {
  home: '/',
  collection: '/collection',
  'card-details': 'any card',
  sets: '/collection/sets',
  proxies: '/collection/proxies',
  history: '/collection/history',
  wishlist: '/collection/wishlist',
  upload: '/collection/replace',
  commanders: '/commanders',
  discover: '/discover',
  'new-deck': '/decks/new',
  decks: '/decks',
  deck: 'a deck',
  cart: '/decks/shopping',
  friends: '/friends',
  play: '/play',
  account: 'everywhere',
  settings: '/settings',
  credits: '/credits',
};

export const creatorNoteCopy = {
  title: 'A note from the creator',
  close: 'Close',
  /** The byline under the title: the name, then the role. */
  byline: { name: 'Hugh', role: 'creator of The 99' },
  /** The signature's caption, under the name. */
  signatureRole: 'Creator of The 99',
  /**
   * Hugh's card, drawn beside the title and on About's row: Dogmeat, Ever Loyal, pip 340, the printing Hugh's own account
   * uses as its signature card. Pinned rather than read live: the note shows to signed-out readers, so there is no viewer
   * grant to read his profile under. Its own art crop from Scryfall, never a file from `design/`. The face is decoration,
   * so it carries no alt.
   */
  face: {
    artCrop: 'https://cards.scryfall.io/art_crop/front/e/c/ecda442d-cee3-4c92-b84b-bc6851d2c046.jpg?1783912307',
  },
  /** The letter's closing sentence starts here; it is drawn pulled out, centered between hairlines. */
  pullStart: 'Something for nerds',
  /** About's row (handoff Note board): the title is `title`; the line under it and the press. */
  row: {
    line: 'Why I built The 99, and who it’s for.',
    press: 'Read it',
  },
} as const;

// ---- R2·8 · the ? (README-r2 C4; design table `discovery-r2-8-help.md`). Its panel retired with About visual PR 6a:
// the ? now opens its screen's About page.

export const helpPanelCopy = {
  /** The aria-label of the ? in the rail and the header. */
  button: 'About this screen',
} as const;

/**
 * `Take the tour` (discovery R3·2, plan decision 6): the account menu's row directly under About The 99, and About's
 * head press after the subtitle, drawn as `Open the Reference →` is. Both go to `TOUR_HREF`. Its own export, so the shell
 * carries these two strings and not the tour's.
 */
export const tourAgainCopy = { menu: 'Take the tour', aboutPress: 'Take the tour →' } as const;

/** Where both presses go: Home, which starts the tour and strips the parameter. */
export const TOUR_PARAM = 'tour';
export const TOUR_HREF = `/?${TOUR_PARAM}=1`;

/**
 * The first-run tour (discovery R3·1b; handoff `discovery-r3 · copy strings.ts`, `tourCopy`). The card is a modal
 * dialog labelled by its title; `lit` names what each step points at, for the dialog's description.
 */
export const tourCopy = {
  kicker: (stepNumber: number, stepCount: number, place: string) => `${stepNumber} of ${stepCount} · ${place}`,
  progressAria: (stepNumber: number, stepCount: number) => `Step ${stepNumber} of ${stepCount}`,
  /** The ✕'s accessible name on every tour card, the lone card included (discovery r4: no card carries a foot line). */
  skip: 'Close to skip',
  back: 'Back',
  next: 'Next',
  finish: 'Finish',
  litAria: (control: string) => `Pointing at ${control}.`,
  lit: {
    collection: 'Add your collection',
    /** The tour taken again on a dashboard (R3·2): step 1 points at the Collection slot. */
    collectionSlot: 'Collection',
    commanders: 'Commanders',
    decks: 'Decks',
    account: 'the account menu',
    banner: 'the line on Home',
    welcome: 'your welcome credits',
    install: 'the Install button',
    rules: 'Rules',
  },
  steps: {
    collection: {
      place: 'Collection',
      title: 'Start with what you own',
      body: 'Everything here is built from your collection, so drop in a file from ManaBox, Moxfield, Archidekt, or Deckbox to get started. You can upload a new file when it changes or use The 99 as your collection’s new home.',
      /** The middle part is the shipped `Precons I own`, drawn in `--fg` 600. */
      precons: { lead: 'No file?', rest: 'adds every card in the boxes you have. Scan your cards or Add cards by hand to add your collection manually.' },
      /** The tour taken again with the nav unlocked (R3·2); a locked dashboard keeps `body`. /copy-review 2026-10-17. */
      replayBody: 'Everything here is built from your collection. Drop in a new file whenever it changes.',
    },
    commanders: {
      place: 'Commanders',
      title: 'See what you could build',
      body: 'Browse every commander in your collection, ranked by how much of the 99 you already own. Unlocked once you import your collection.',
      pictureAlt: 'Commanders, on a real collection',
      /** Unlocked replay (R3·2): the shipped body less its lock sentence. */
      replayBody: 'Browse every commander in your collection, ranked by how much of the 99 you already own.',
    },
    decks: {
      place: 'Decks',
      title: 'Build it, play it, tune it',
      body: 'Import your existing decks or pick a commander to lead a new one. Build it for free using EDHREC and your collection, or The 99 can help you with a Guided build. Then analyze it, fine-tune it, and log some games.',
      pictureAlt: 'A deck page, on a real deck',
    },
    buying: {
      place: 'Buying',
      title: 'When something’s missing',
      body: 'Each deck’s Shopping list shows the cards you still need and what they cost, with one link to buy them.',
      pictureAlt: 'A deck’s Shopping, on a real deck',
    },
    /**
     * The Credits stop (welcome credits addendum, 2026-11-12), /copy-review. It lights the welcome strip, drawn only while
     * the strip is. The body is the credits page's own line (`creditsCopy.viewsFree`, Hugh 2026-11-28), one source for
     * every surface that says what is free.
     */
    credits: {
      place: 'Credits',
      title: 'Where your credits go',
      body: creditsCopy.viewsFree,
    },
    /** Rules' card on Home (rules R3), and the menu row that is on every page. */
    rules: {
      place: 'Rules',
      title: 'Settle it at the table',
      body: 'Look up what a keyword means and see every bracket change. Open Rules from here or from your account menu on any page.',
    },
    look: {
      place: 'Your look',
      title: 'Pick your look',
      body: 'Ten themes to match your playmat. Change it any time in your account menu, under Theme.',
    },
    whatsNew: {
      place: 'What’s new',
      title: 'News lands here',
      /** Dropped when Home draws no line to light (R3 gap 6). */
      body: 'As updates are released or when you have a notification, we’ll let you know on the Home page. This one opens the About page, which tells you more about every part of The 99.',
      noteLead: 'There are a lot of Magic: The Gathering apps out there and a lot of them do really great things…',
      notePress: 'Read the note ›',
    },
    /**
     * The Install stop (install onboarding, /copy-review 2026-11-14): last, at 390 only, while the header's Install slot
     * draws. Its body follows the slot's ask; only Safari's names alerts (brief §3: push from a Chrome or Firefox install
     * is unconfirmed).
     */
    install: {
      place: 'Install',
      title: 'Access from your home screen',
      body: 'Installing The 99 on your home screen gives you a faster, full screen experience.',
    },
  },
} as const;
