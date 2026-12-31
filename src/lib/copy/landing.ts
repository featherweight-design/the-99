// The signed-out landing page, first half (public landing PR 4a): the hero, the launch panel, the theme switch, the numbers
// strip, the close and the footer's credit line. Transcribed from `design_handoff_the99_public_landing` (R4, approved) with
// READINESS-audit's Copy table applied: the hero line is the TIGHTEN, the footer's Design line is shortened to the two sources
// the shipped Fan Content passages do not already credit. Strings marked shipped are reused verbatim from their module's
// wording. US English, no em dashes. The open-sign-up wording is not here: it ships with the PR that opens sign-up.

import { creditsCopy } from "./credits";

export const landingCopy = {
  /** The link preview and search result for `/` while the landing draws. Caps: title 60, description 155. The description is the tag line (Hugh, 2026-12-29; `tag-line.test.ts` holds its places together). */
  meta: {
    title: "The 99: You bring the cards. We find the commander.",
    description: "Analyze the commanders in your collection, build decks around them, trade with friends, and more",
  },
  /** The admin-only preview route's banner (`/preview/landing`); never drawn on `/`. */
  preview: {
    note: "Preview of the landing page. Nothing you enter is saved. Only admins can see this.",
  },
  /** The short sign-in page `/` draws while the landing's switch is off. */
  fallback: {
    sublabel: "THE NINETY-NINE",
    invite: "Invite-only · access by request",
    inviteMore: "· a Commander companion",
  },
  topBar: {
    /** Shipped (the public pages' signed-out block). */
    signIn: "Sign in",
    homeLabel: "The 99, home",
    wordmark: "The Ninety-Nine",
    wordmarkPhone: "The 99",
  },
  hero: {
    /** Shipped: the tagline. */
    kicker: "99 problems, but your commander ain’t one.",
    /** Headline A, chosen. */
    title: "Your next commander is already in your binder.",
    /** READINESS-audit: the tricolon tightened. */
    line: "Find every commander in your collection, build decks around them, and trade and play with your friends.",
  },
  /** The hero phone is drawn with a made-up collection; the fit figures belong to the example, not to anyone. */
  phone: {
    label: "An example of the Commanders page, drawn with a made-up collection",
    /** Fit per commander, by Scryfall name. The example's own figures. */
    fits: { "Jace, Multiverse Architect": 84, "Y'shtola, Night's Blessed": 79, "Tam, the Possibility": 72 } as Readonly<Record<string, number>>,
  },
  launch: {
    regionLabel: "Launch list",
    title: "Join when The 99 is ready for launch",
    /** Ships as written: invite-only until launch, and the list is told the day it opens. */
    body: "The 99 is invite-only until launch. Leave your email and we’ll tell you the day it opens to everyone.",
    /** The sign-up page's line (`joinCopy.fine`), said plainly: where the link is. */
    fine: "Saw our flyer? Scan its QR code to join.\nHave an invitation? Open the link in the email we sent you.",
    /** Shipped (`joinCopy`). */
    emailLabel: "Your email",
    emailPlaceholder: "name@example.com",
    /** Shipped (`flyerJoinCopy.listPress`). */
    press: "Tell me at launch",
    sending: "Sending…",
    /** Shipped (`flyerJoinCopy.listedTitle`). */
    sentTitle: "You’re on the list",
    /** Shipped (`flyerJoinCopy.listedBody`): the address in the middle is drawn emphasized. */
    sentBody: (email: string) => ["We’ll email ", { em: email }, " the day The 99 opens to everyone."] as const,
    /** Shipped (`joinCopy.notAnEmail`). */
    notAnEmail: "Enter an email address, like name@example.com.",
    /** Shipped (`creditsPageCopy.throttled`). */
    throttled: "Too many tries. Wait a little, then try again.",
    /** The action threw: the address may or may not have been kept, and sending it again is safe. */
    failed: "That didn’t go through. Try again in a moment.",
  },
  theme: {
    label: "See it in",
  },
  numbers: {
    regionLabel: "The catalog today",
    commanders: "commanders",
    commandersWithProse: "with descriptions about their build type",
    precons: "precons",
    combos: "combos tracked",
    cards: "cards",
  },
  loop: {
    eyebrow: "How it works",
    /** READINESS-audit finding 13: "binder" stays in the headline alone; the collection is "your cards" everywhere else. */
    title: "There’s something hidden in that beat-up cardboard box",
    /** READINESS-audit Copy table: the Free chip and "always, no credits, no limits" cut, said once. */
    free: "All four are free.",
    steps: [
      { icon: "collection", title: "Bring your collection", line: "Upload a CSV from the app you use now, or paste a list.", points: ["Reads counts, sets, and foils", "Sync a newer export any time"] },
      { icon: "commanders", title: "See what you can build", line: "Every commander your cards can build, ranked by what you already have to support it.", points: ["Why each one fits, in a sentence", "Discover the ones you don’t own yet"] },
      { icon: "decks", title: "Build from what you own", line: "The 99 fills the deck from your cards first and marks what’s missing.", points: ["Analysis, stats, and brackets", "Combos you’re one card from"] },
      { icon: "cart", title: "Buy only what’s missing", line: "One shopping list across your decks, surfacing cheaper stand-ins and friends’ spares.", points: ["Choose your preferred card vendor", "Trade with friends before you buy"] },
    ],
  },
  /** The Guided build, after How it works: drawn while the build is on app-wide and the demo holds its run, whose deck the picture shows. */
  guided: {
    eyebrow: "Guided build",
    title: "You pick the plan. We do the rest.",
    lead: "Pick a commander and guide the build with your input. The 99 helps you build an entire deck fine-tuned to your specifications.",
    steps: [
      { icon: "guided", title: "Choose your direction", line: "Up to three themes, a bracket, and whether it can buy cards. Add anything else in your own words." },
      { icon: "decks", title: "Get the whole deck", line: "Every slot is filled and checked against your picks, mana base included." },
      { icon: "overview", title: "Review the plan", line: "How it plays, how it wins, and each key card\u2019s role in the deck." },
    ],
    cost: (creditCount: number) => `${creditCount} credits a build`,
    /** Only while welcome credits are on and cover a build. */
    welcome: (creditCount: number) => `You get ${creditCount} when you join.`,
    /** The picture's accessible name. */
    frameLabel: (deck: string) => `An example of a finished Guided build, ${deck}`,
    open: "See the whole build in the demo ›",
    /** The three tools under the build, by `tools` id: their names, tips and examples are that list's own. */
    more: { title: "Tools for the decks you already have", ids: ["suggested", "deeper", "which"] },
  },
  /** What players do together (Hugh, 2026-12-30): trading, then the life tracker, each beside its picture. */
  friends: {
    eyebrow: "Friends",
    title: "Trade cards and play together",
    lead: "Add your friends to share decks, wishlists, and spares.",
    free: "Free",
    trade: {
      title: "Trade with your friends",
      line: "Find out who has the card you need and offer something from your collection’s spares.",
      points: ["See what each side of the trade is worth", "Update your collection once you’ve finalized the trade"],
      /** The picture's accessible name. */
      frameLabel: "An example of a trade with a friend",
      /** The words in the picture, as the trade itself writes them (`tradesCopy`), with a made-up friend. */
      shot: { title: "Jace’s offer", them: "From Jace", you: "From you", cards: (cardCount: number) => (cardCount === 1 ? "1 card" : `${cardCount} cards`), yes: "Yes", no: "No", counter: "Counter" },
    },
    tracker: {
      title: "Play with the life tracker",
      line: "Track life totals, commander damage, counters, and turns for the whole table on one phone or tablet.",
      points: ["Compare everyone’s decks to have a more informed Rule\u00a00 before you start the game", "Log the outcome of every game with each deck to know where it’s doing well and where it needs to improve"],
      frameLabel: "An example of the life tracker with four players",
      open: "Try the life tracker in the demo ›",
    },
  },
  /** The page's own navigation: a link to each main section, by the section's key. */
  nav: {
    label: "On this page",
    soon: "Soon",
    items: {
      guided: { name: "Deck building" },
      friends: { name: "Friends" },
      lore: { name: "Lore", soon: true },
      releases: { name: "Set releases", soon: true },
      demo: { name: "Demo" },
      credits: { name: "Credits" },
    },
  },
  /** The tag on Lore and Set releases. Reword each section as it opens: Set releases on February 5, 2027, Lore on February 15. */
  soon: "Coming soon",
  lore: {
    name: "Lore",
    title: "A new story every Monday",
    line: "Each week we pick one card and tell the story behind it, from the character on the card to the artist that painted it.",
    first: (date: string) => `The first story is out ${date}`,
    from: (date: string) => `From ${date}`,
    /** Salinae's printed flavor text and credit, as Scryfall has them. */
    quote: { text: "When the ancient world was drowning, the Ocean Mother answered a plea\u00a0.\u00a0.\u00a0.", art: "Art by Svetlin Velinov" },
    /** One line for each arc the section shows, by its id (`lib/lore/arcs.ts`). An arc with no line here draws its name and date alone. */
    arcs: {
      "into-nauctis": "The new plane and the legends who live there",
      "back-to-strixhaven": "Five students from the first Strixhaven, one college a week",
      "kamigawa-titanbreach": "A look back at Neon Dynasty, then the new set’s legends",
    } as Readonly<Record<string, string>>,
  },
  releases: {
    name: "Set releases",
    title: "See what each new set brings to your decks",
    line: "Find the cards that fit, meet the new commanders, and check how much of each Commander deck you already own.",
    first: (set: string, date: string) => `First up is ${set} on ${date}`,
  },
  /** Bring your collection (public landing PR 7a). The export guides are `collection-sources.ts`, shared with the first run. */
  bring: {
    eyebrow: "Bring your collection",
    title: "Start with the cards you already own",
    lead: "The 99 leans on your collection as a foundation, so it comes in first.",
    firstTimer: {
      title: "New to all this?",
      /** Audit: "Start here" dropped. */
      lead: "No collection app, just a box of cards? Once you join, start building your collection in The 99.",
      steps: [
        { b: "Pick the precons you own.", rest: "Every card in the precon can be automatically added to your collection." },
        { b: "Add the rest as you go.", rest: "Search for cards by name or scan them with your phone’s camera." },
      ],
    },
    appsLabel: "Already use an app?",
  },
  written: {
    eyebrow: "Commander and precon pages",
    /** READINESS-audit finding 11: "Most", never "Every". The figure is the catalog's own count. */
    title: (commanderCount: number) => `Overviews for how to build around ${commanderCount.toLocaleString("en-US")} commanders`,
    /** The count is missing: say what the page does, claim no figure. */
    titleNoCount: "Commander pages say why to build them",
    /** Finding 11: "Almost every precon". Said by the sentences that are true of what was drawn. */
    leadBoth: "Descriptions about each commander’s play style, plus a detailed overview of (almost) every single precon ever released.",
    leadCommanders: "Most commander pages open with why it’s worth building. It’s free to read.",
    leadPrecon: "Almost every precon has an Overview. It’s free to read.",
    commanderKicker: "Why this commander",
    /** Shipped link wording (`commanderPagePath`'s callers say "Open its page"). */
    open: "Open its page ›",
    preconTag: "Precon Overview",
    /** The precon card's kicker with its commander, the button under the lead, and the block after the whole Overview in the modal. */
    preconKicker: (commander: string) => `Precon Overview \u00b7 ${commander}`,
    preconOpen: "Read the whole Overview \u203a",
    preconTeaser: "That\u2019s the whole Overview, free to read. Members get one for almost every precon, and can have one written for their own decks.",
  },
  /**
   * Try it, the live dummy app (public landing, 5l; design handoff `Demo-390` / `Demo-Desktop`). The player is the fixture's
   * made-up `player` (Chandra), named by the caller; every figure is the exported data's own. Nothing here is typed by a
   * visitor and nothing is saved: the words say so once, at the start.
   */
  demo: {
    /** The section's header, as on the board: it stays through the start, every step and the end. */
    eyebrow: "Try it",
    title: "See it work before you join",
    lead: (toolCountText: string) => `A simulated player’s collection with The 99’s tools, giving you an idea of how they work.`,
    /** The start card, inside the frame: its heading, its paragraph and its button. */
    startTitle: (player: string) => `Try it on ${player}\u2019s cards`,
    startBody: (player: string, toolCountText: string) => `${player} is a made-up player with a real-looking collection. Step through ${toolCountText} of the tools, the way you would with your own cards.`,
    start: "Start",
    /** Start's label while the demo's data loads, and the line under it when that fails (pressing Start again retries). */
    loading: "Loading",
    loadFailed: "The demo didn\u2019t load. Check your connection, then press Start to try again.",
    stage: (player: string) => `Live demo \u00b7 ${player}\u2019s cards`,
    step: (stepNumber: number, stepCount: number) => `Step ${stepNumber} of ${stepCount}`,
    skip: "Skip to the end",
    back: "Back",
    next: "Next",
    seeEnd: "See the end",
    /** The section's main button after the dialog was closed mid-way, beside the quiet Start over (the page's reload clears both). */
    carryOn: (stepNumber: number) => `Carry on from step ${stepNumber}`,
    /** The dialog's \u2715 (its accessible name) and the end's quiet Close. */
    closeAria: "Close the demo",
    close: "Close",
    /** Step 1's count line above the grid: the cards drawn, of the binder's whole count. */
    collectionCount: (shown: number, total: string, player: string) => `${shown} of ${player}\u2019s ${total} cards`,
    /** Step 4's counter under the key, and the control that expands the shipped list in place. */
    markedCount: (markedCount: number, total: number) => `${markedCount} of ${total} \u00b7 the cards with a mark`,
    showAll: (total: number) => `Show all ${total}`,
    /** Step 2's count line above the commanders, the lane\u2019s own sentence said of the made-up player. */
    commandersCount: (commanderCount: number, player: string) => `${commanderCount.toLocaleString("en-US")} ${commanderCount === 1 ? "commander" : "commanders"} ${player} owns and hasn\u2019t built`,
    /** Step 4's line under the commander, the deck's own split: copies built of 99, owned, and to buy. */
    deckFigure: (built: number, owned: number, toBuy: number) => `${built} / 99 \u00b7 ${owned} owned \u00b7 ${toBuy} to buy`,
    /** Step 4's note under the list, drawn only when a row is short because another deck holds the player\u2019s one copy: the
     *  card's name (bold) leads, then this. */
    shortNoteRest: (player: string) => ` is short: ${player}\u2019s one copy is in two decks. The first deck to commit keeps it; the other shows it to buy.`,
    /** The demo's card details: Find a deck is drawn disabled, and this line says who it is for. */
    fitsLocked: "For members: it reads your own decks for where this card fits.",
    /** Step 4's coach where there is no hover (a phone): it rings a card row instead of a mark. */
    pressCoarse: "Select a card",
    /** The tab row of Get it to 99: each tab names the tool it opens, as the signed-in app names it. */
    tabs: {
      aria: "Tools",
      cuts: "Proposed cuts",
      topOff: "Top off",
      mana: "Mana Balance",
      /** Each tab says what it costs itself (Hugh, 2026-11-15): the step above them carries no chip. */
      cost: {
        cuts: { kind: "credit", label: "1 credit" },
        topOff: { kind: "free", label: "Free" },
        mana: { kind: "free", label: "Free" },
      },
    },
    /** The ten steps that are always there, in order: the step's title, the chips it carries, the line under it (a blank line starts a new paragraph) and the label on the ring. */
    steps: [
      { id: "collection", title: (playerName: string) => `${playerName}\u2019s collection`, tags: [{ kind: "free", label: "Free" }], line: (playerName: string, cardCountText: string, opens = false, shown = 0) => `${playerName} is a made-up player (though you might know her well).\n\nThis demo will walk you through The 99 using her collection: ${cardCountText}. Here\u2019s a sampling of them.${opens ? " Select any card to open it." : ""}`, press: "Select a card" },
      { id: "commanders", title: (playerName: string) => `The commanders ${playerName} can build`, tags: [{ kind: "free", label: "Free" }], line: (playerName: string) => `Here we see every commander in her collection, ranked by how much of its typical deck ${playerName} already owns. Select a commander to dive deeper.`, press: "Why it fits" },
      { id: "choose", title: () => "Help me choose", tags: [{ kind: "credit", label: "1 credit" }], line: (playerName: string) => `Here ${playerName} describes a deck she\u2019s been thinking about building: “A lantern-lit artifact deck that builds a little army and wins slowly.”\n\nThe 99 takes that input and ranks commanders that would be a good fit, owned or not.`, press: "Select a commander" },
      { id: "deck", title: (playerName: string) => `${playerName}\u2019s decks`, tags: [{ kind: "free", label: "Free" }], line: (playerName: string) => `Each of ${playerName}\u2019s decks references her collection.\n\nMarkers can show ownership, if it needs to be bought, or if it\u2019s proxied, as well as when a card is a game changer, tutor, foil, etc.\n\nThe 99 labels everything consistently so she always knows the state of her collection and decks.`, press: "Hover a mark" },
      { id: "analysis", title: () => "Analysis and Overview", tags: [{ kind: "credit", label: "1 credit" }], line: (playerName: string) => `Once a deck list is complete, ${playerName} can run an Analysis to make sure it aligns with her plan and get some deeper insights.\n\nThrough Analysis she gets a high-level Overview of the entire deck, a bracket according to the latest rulings, as well as several other data points to help her win.`, press: "Select a finding" },
      { id: "suggested", title: () => "Suggested changes", tags: [{ kind: "credit", label: "1–2 credits" }], line: (playerName: string) => `${playerName} lost pretty badly with her new deck. But she learned some things and knows she needs more interaction.\n\nThe 99 helps pick some potential additions and cuts, ordered by most impactful, and outlines its reasoning.`, press: "Select a card" },
      { id: "which", title: () => "Which deck needs it most?", tags: [{ kind: "credit", label: "1 credit" }], line: (playerName: string) => `${playerName} found Through the Breach in a box of old cards. It’s a cool card that she wants to use, but she’s unsure where it would have the biggest impact.\n\nWith “Find a deck for it”, The 99 compares this card against every deck that could legally play it, determines which strategies it would support the most, and suggests a card to swap out for it.`, press: null },
      { id: "get-to-99", title: () => "Get it to 99", tags: [], line: (playerName: string) => `Every deck needs 99 additional cards to be legal (well, most of them). The 99 helps you get there in a few different ways:\n\n“Proposed cuts” names what a deck can stand to drop.\n\n“Top off” fills a deck under 99 from ${playerName}\u2019s collection.\n\n“Mana Balance” helps to fine-tune your rocks and lands, redistributing or cutting as needed.`, press: null },
      { id: "buy", title: () => "Buy only what\u2019s missing", tags: [{ kind: "free", label: "Free" }], line: (playerName: string) => `Not every card in the deck is in ${playerName}’s collection yet.\n\nEach deck has its own Shopping list that records the cards she still needs, alongside their prices at her preferred card vendor.\n\nHowever, before she buys, there are a couple of alternatives. If ${playerName} sets a max budget per card from a deck’s Shopping list (say, $10), The 99 will suggest cheaper alternatives that do a similar job.\n\nAnd, if ${playerName}’s friends are sharing their Spares with her, she can see when they have a card she needs and reach out. Maybe Jace is open to a trade?`, press: null },
      { id: "play", title: () => "Game night", tags: [{ kind: "free", label: "Free" }], line: (playerName: string) => `The moment she’s been waiting for... game night!\n\nAfter a ton of research, scouring card shops, and making some trades, ${playerName}’s deck is ready.\n\n${playerName} snags a slice of pizza, sits down with her new deck, and starts a game on The 99 with her pod. Each player picks the deck they’ll be running, they have a quick Rule 0 chat, and the game kicks off. During the game, The 99 keeps track of life totals, table effects, counters, and turn order.\n\nOnce the game is complete, the outcomes are recorded across every deck. If ${playerName} adds some notes about the outcome, these can be used in future Tuning sessions.\n\nThe life tracker on this page is fully functional, so give it a whirl!`, press: null },
    ],
    /** How many tools the demo steps through, in words, for the lead and the start card: ten, plus one each while the Guided build and Upgrade steps are in. */
    toolCount: (toolCount: number) => (toolCount === 12 ? "twelve" : toolCount === 11 ? "eleven" : "ten"),
    /** Step 5, the Guided build: its chip is built from `GUIDED_V2_UNITS`. Left out when the fixture has no run or the build is off. */
    guidedStep: {
      id: "guided",
      title: () => "Guided build",
      line: (playerName: string, commander: string, budget: string | null) => `This is part of The 99\u2019s secret sauce.\n\n${playerName} pulled a sweet, full-art ${commander}, but doesn\u2019t know where to start. She knows she wants a High-Power deck, has ${budget ? `a ${budget} budget` : "only her own cards"}, and is willing to pull from her current Elves deck.\n\nWith “Guided build” she can get a brand new deck tailored to her needs and review the entire plan before committing.`,
      /** Over the stage in place of `stage`: this build isn't the demo player's. */
      stage: "Example build",
      press: "Select a card",
    },
    /** Step 8 of 12, Precon Upgrade (addendum A5b). Its chip is built from the claim's units (`credits.one`, `credits.many`), never typed; the step is left out when the fixture has no run or Upgrade is off. */
    upgradeStep: {
      id: "upgrade",
      title: () => "Upgrade this precon",
      line: (playerName: string, swaps: number) => `${playerName} picked up Prismari Artistry because who doesn\u2019t love a mean Strixhaven spellslinger? But she heard the alternate commander could be better and wants to play around with upgrading the precon.\n\nHere, she can do just that, building around Muddle, bumping up to Bracket 3, and refining the strategy.`,
      press: "Select a card",
    },
    end: {
      /** The frame's top row, in the place of "Step N of 12". */
      label: "The end",
      title: (player: string) => `Ready to join ${player} in The 99?`,
      lead: "Create your free account, upload your collection, and take it for a spin!",
      /** In `lead`'s place while The 99 is invite-only: nobody can make an account from here yet. */
      leadInviteOnly: "Upload your collection and take it for a spin the day we launch!",
      skipped: (from: number, endStep: number) => `You skipped steps ${from} to ${endStep}.`,
      goBack: (stepNumber: number) => `Go back to step ${stepNumber}`,
      startOver: "Start over",
    },
  },
  credits: {
    eyebrow: "Free and credits",
    /** Shipped (`creditsPageCopy.title` echoes it): the core is free, writing is what credits are for. */
    title: "The core is free. Credits for tailored responses.",
    /** The credits page's line, one source: `creditsCopy.viewsFree`. */
    lead: creditsCopy.viewsFree,
    welcome: {
      label: "welcome credits",
      note: (dayCount: number) => `when you join, for ${dayCount} days`,
    },
    /** READINESS-audit finding 11 DEFECT: "1 free credit a day", and it comes back 24 hours after use (never "+1", never "free run"). */
    daily: { figure: "1", label: "free credit a day", note: "back 24 hours after you use it" },
    /** Reward credits: the free credits are weekly, and there is more to earn. */
    weekly: { figure: "3", label: "free credits a week", note: "plus more you can earn" },
    /** The picture under the block: a diamond per credit, for three runs of each writing tool. */
    threeTimes: (creditCount: number) => `${creditCount} credits = each writing tool, three times`,
    /** "Every writing tool three times": drawn only while welcome credits are on and the grant is exactly three runs of each of the five tools. */
    enough: "That covers every writing tool three times over before you spend a thing.",
    /** R1b (addendum credits, Hugh 2026-11-12): while Upgrade this precon and the Guided build are listed the picture is a cost strip,
     *  one tile per paid tool with a diamond per credit a run takes, and the sentence says twice, drawn only when the grant covers
     *  every tool twice. */
    costStrip: "What one run costs",
    twice: "That covers every tool at least twice before you spend a thing.",
    /** Reward credits: drawn only when the grant covers every listed tool once. */
    once: "That covers every tool once before you spend a thing.",
    keepGoing: "If you like the results, you can purchase a credit pack or a monthly plan.",
    /** Welcome credits off: no "keep going" without a first stretch to keep going from. */
    moreCredits: "More credits come in a pack or a monthly plan.",
    costLink: "What credits cost",
    free: {
      title: "Free, always",
      sub: "No credits needed.",
      items: ["Your collection", "Commanders, Discover, and Help me choose", "Deck building and sample hands", "Analysis and stats", "The shopping list", "Combos, friends, and pods", "The life tracker and game log"],
    },
    paid: {
      title: "With credits",
      sub: "Each time one of these writes for you. Select ⓘ for what each one does.",
      /** The shipped "per run" style, as a chip: Suggested changes can take 2 under the v2 rule. */
      chip: "1–2 per run",
      /** While the Guided build is listed (it rides Upgrade's switch): its run is the dearest, at 3 (`GUIDED_V2_UNITS`). */
      chipGuided: "1–3 per run",
      chipOne: "1 per run",
    },
    one: "1 credit",
    suggestedV2: "1–2 credits",
    many: (creditCount: number) => `${creditCount} credits`,
  },
  tools: [
    {
      id: "overview", short: "Overview", name: "Overview of a deck", icon: "overview",
      tip: "A written read of your deck: its game plan from the first turns to the win, what to keep in an opening hand, and where it’s weak.",
      example: { ask: null, rows: [["Early", "", "Rocks set up evoke by turn two."], ["Mid", "", "Each sacrifice is a second cast."], ["Close", "", "Jeska’s Will ends it."]] },
    },
    {
      id: "suggested", short: "Changes", name: "Suggested changes", icon: "changes",
      tip: "Tweak the deck in your own words and give certain restrictions. This will pick cards to add and cut, sorted by impact, with reasoning to back the decision.",
      example: { ask: "“More interaction.”", rows: [["+", "Chaos Warp", "removes anything"], ["+", "Abrade", "an instant answer"], ["−", "Smokebraider", "the curve is low without it"]] },
    },
    {
      id: "deeper", short: "Cuts", name: "Proposed cuts", icon: "deeper",
      tip: "When a deck runs over 99, this names cards to cut by impact and why each one should go.",
      example: { ask: "3 over 99", rows: [["−", "Inferno Titan", "weakest six-drop"], ["−", "Mind Stone", "a rock too many"], ["−", "Rolling Thunder", "slow removal"]] },
    },
    {
      id: "choose", short: "Choose", name: "Help me choose: Describe the deck", icon: "choose",
      /** The list row's own wording: the full name does not fit beside the ⓘ and the cost on a phone, so the row carries the field's name and the tooltip and its label the whole of it. */
      row: "Describe the deck",
      tip: "Describe the deck you’re after in your own words, and it ranks the commanders that fit, owned or not.",
      example: { ask: "“Something red and fast.”", rows: [["1", "Ashling", "92"], ["2", "Jace", "71"], ["3", "Giada", "64"]] },
    },
    {
      id: "which", short: "Which deck", name: "Which deck needs it most?", icon: "which",
      tip: "Got a new card? This will check it against every deck you own and tell you where it would fit best.",
      example: { ask: null, rows: [["", "Through the Breach → Ashling", "Drops in an Elemental for a turn, and Ashling copies it."]] },
    },
  ] as const,
  /** The last paid row while `PRECON_UPGRADE_ENABLED` is on app-wide (addendum credits, call 6). Its tip opens with the words of the
   *  in-app Where credits work row (`writtenForYouCopy`), so the two lists describe it alike. */
  upgradeTool: {
    id: "upgrade", short: "Upgrade", name: "Upgrade this precon", icon: "upgrade",
    tip: "Swaps 12 to 18 of a precon’s cards toward the strategy you pick.",
    example: { ask: "Prismari Artistry · Spells · bracket 3", rows: [["−", "Thopter Engineer", "off the plan"], ["+", "Veyran, Voice of Duality", "spell triggers twice"], ["+", "Storm-Kiln Artist", "Treasure on every spell"]] },
  },
  /** The first paid row, on Upgrade this precon's switch (the Guided build rides `PRECON_UPGRADE_ENABLED`; About refresh
   *  R2, G7). Its tip is the in-app Where credits work row's words (`writtenForYouCopy`), as Upgrade's is. */
  guidedTool: {
    id: "guided", short: "Guided", name: "Guided build", icon: "guided",
    tip: "Drafts the whole 99 toward the themes you pick, then checks it against your bracket and budget.",
    example: { ask: "Thranduil · Elves · bracket 3", rows: [["+", "Elvish Archdruid", "a green mana per elf"], ["+", "Heritage Druid", "three elves, three mana"], ["+", "Ezuri, Renegade Leader", "wins with a wide board"]] },
  },
  tip: {
    open: (name: string) => `What is ${name}?`,
    youGet: "What you get",
    example: "Example",
  },
  sheet: {
    title: "What credits cost",
    close: "Close",
    pack: { name: "Credit pack", line: (creditCount: number) => `${creditCount} credits that never expire` },
    plan: { name: "Monthly plan", price: (price: string) => `${price} a month`, line: (creditCount: number) => `${creditCount} credits a month; unused ones roll over` },
    foot: "Credits are bought once you have an account. Browsing stays free either way.",
  },
  close: {
    title: "There’s a killer deck in there somewhere.",
  },
  footer: {
    /** READINESS-audit finding 12: Scryfall and Mana Pool are credited in the Fan Content passages that follow. */
    credit: "Commander data from EDHREC. Combos from Commander Spellbook.",
  },
} as const;
