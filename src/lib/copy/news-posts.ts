// The feature pages at `/new`: every word of each one, for Hugh to rewrite in the staging copy editor. What is not a word (the
// day, the switch, the pictures, the addresses) is in `lib/news/posts.ts`, keyed the same way.
//
// `note` (Hugh's own words, first on the page) and `went` (What went into it) are each ONE string whose paragraphs are parted
// by a blank line, so the editor opens the whole piece and a paragraph can be added or dropped (`isProse` in
// `lib/copy-editor/validate.ts`). `note` is the one place a draft stands in for Hugh until they rewrite it.

export type NewsPostCopy = {
  title: string;
  /** Under the title on the page. */
  hook: string;
  /** On Home's card and in the list. */
  line: string;
  /** The button under the hook. */
  press: string;
  note: string;
  steps: readonly { title: string; text: string }[];
  went: string;
  where: readonly { title: string; text: string; press: string }[];
};

export const newsPostsCopy = {
  rules: {
    title: "Rules at your table",
    hook: "Work out who has priority, see what you can respond to, and look up any keyword, all without leaving your game.",
    line: "Settle the stack, see if you can respond, and look up keywords.",
    press: "Open Rules",
    note: "The stack and priority have always confused my friends and me. We’re fine until two people respond at once. Then everyone has a different answer.\n\nWe’d end up searching Reddit for someone who had the same argument with the same cards and got a straight answer.\n\nI didn’t want a judge. I wanted something that asks the right questions: whose turn is it, what was played, and in what order? Once you’ve said that much out loud, the rules do the rest.\n\nI didn’t want AI anywhere near it, either. Magic already has the answers. We just needed them faster.",
    steps: [
      { title: "Follow the stack", text: "In the life tracker, open the Menu and choose Rules. Add what was played in order. It says who can act, what happens next, and which rule says so. Try it here with a game that’s already going." },
      { title: "Learn how it works", text: "Six small pictures explain the stack and priority. They’re on the Rules page and in the tracker when you need them." },
      { title: "See if you can respond", text: "Someone sacrificed a creature or tapped a land. Can you do anything about it? The usual arguments, each answered with the reason and the rule." },
      { title: "Look up a card", text: "Open any card to see what its keywords mean and what Wizards has said about how it works." },
    ],
    went: "We read what players argue about online and picked 30 real situations. Then we checked our answer to each one against Wizards’ official rules. 29 held up. The other was about triggers that set off more triggers, so the guide now asks about those.\n\nThe definitions are the reminder text printed on the cards. The rulings are Wizards’ own.\n\nThere’s no AI in this one. The guide follows the rules one step at a time, from what you tell it was played. Some cards change the rules and it can’t know that. When one does, check the card’s rulings.",
    where: [
      { title: "In the life tracker", text: "Open the Menu and choose Rules.", press: "Home" },
      { title: "On the Rules page", text: "From Home or your account menu.", press: "Rules" },
      { title: "In a card’s details", text: "See its keywords and rulings.", press: "Your collection" },
    ],
  },
  lore: {
    title: "Lore",
    hook: "One card every Monday: who it is, who painted it, and the story behind it. We start under the sea, with Nauctis.",
    line: "A card every Monday, with its artist and the story behind it.",
    press: "Read the first one",
    note: "This one started with a friend asking a simple question: where is Magic’s story?\n\nI didn’t have a good answer. It’s out there, and Wizards publishes all of it for free, but most of us only meet these characters as a mana cost and a rules box. I’ve sat across from plenty of commanders without knowing who they are.\n\nSo every Monday, we pick one card and tell you about it. It’s short enough to read while someone else takes a very long turn.\n\nI also wanted a person to write it. Colin Griffith does, and he’s much better at this than I am.",
    steps: [
      { title: "A new card every Monday", text: "Each run of stories follows one thread. The first is Into Nauctis, five weeks with the legends of the new set." },
      { title: "Read about the card and its artist", text: "A few minutes on who they are and how the art tells it, with a link to the full story from Wizards." },
      { title: "Find it from the card, too", text: "A card’s own page shows its flavor text, its artist, and its story when there is one." },
    ],
    went: "People write every piece. No AI writing here, and never any AI art.\n\nWizards’ writers made these stories, so we don’t repost them. We tell you enough to make you curious, then send you to theirs.\n\nEach run is planned around what’s happening in Magic: a new set, a returning plane, or one artist’s work across the years.\n\nIt’s free, and it always will be.",
    where: [
      { title: "On Home, every Monday", text: "In What’s new. You can turn it off in Settings.", press: "Home" },
      { title: "In Lore", text: "Every piece so far, in order.", press: "Lore" },
    ],
  },
  strategies: {
    title: "Strategies for your commander",
    hook: "There’s more than one good way to build a commander. See how most people play yours, then find a few less obvious strategies and the cards that make them work.",
    line: "See different ways to build a commander, the cards each one needs, and how many you already own.",
    press: "Browse commanders",
    note: "Most commanders have the deck everybody builds. You look yours up, see the same cards in every list, and a few games in you know exactly how the next one is going to go.\n\nFor me, this started with Kratos. What if I gave my opponents a bunch of creatures, then goaded them, or just stopped them from attacking me? It’s a strange way to play him, and it made me wonder what my other commanders could do.\n\nSo I tried Krenko. Everyone knows what Krenko does: goblins, then more goblins. One of the first strategies that came back was about becoming the monarch and using flash blockers to stay that way. Now I want to build it, even if I have to swap out 10 or 20 cards to get there.\n\nThat’s what I want this to do for you. If a commander is new to you, start with the way most people play it. If you’ve played it for years, maybe there’s something here you haven’t tried.",
    steps: [
      { title: "Compare strategies", text: "Every commander’s page starts with the typical strategy, the way most people play it. Popular commanders also get less obvious ones. Each says how many of its cards you own, and reading them is free." },
      { title: "Learn how it plays", text: "Open the typical strategy for what its decks build around and its key cards. The pictures here show Muldrotha, another commander we tested. Open a less obvious one for the job each card does, how to stay safe early, and what stops it." },
      { title: "Build the one you like", text: "Press Build with this and the strategy comes along to your new deck. Guided build drafts the rest for 3 credits. The other two ways to start are free." },
      { title: "Or bring it to a deck you have", text: "Refine strategy, in Tuning, shows how many of each strategy’s cards your deck already runs. If you like one, Suggested changes can find the swaps to get you there." },
    ],
    went: "The typical strategy comes from EDHREC, a site that counts the decks players share online. It shows what those decks build around and which cards they play most. AI writes the less obvious ones, following rules people wrote: say what each card is there to do, and be honest about what can go wrong.\n\nThen a second AI check compares each strategy with the full text of every card in it, and corrects what’s wrong. Our first big test covered 53 strategies for 19 commanders, and that check found something to correct in 51 of them.\n\nSome fixes were small, like saying your commander has to be on the battlefield first. Others mattered a lot. An Atla Palani strategy used Anger of the Gods to break its own Eggs, but that card exiles them, so nothing would have hatched.\n\nNext, we picked five strategies and had Guided build make a full deck from each. Four of the decks clearly followed their strategy. The fifth, for Brago, only partly did, because we’d given it too few cards to build around. Now a strategy for a whole deck comes with about a dozen.\n\nLess obvious strategies start with 103 commanders, including the 90 with the most decks on EDHREC. More are coming. Some strategies will still miss, so if you spot one, tell us.",
    where: [
      { title: "On a commander’s page", text: "Look for Strategies for this commander.", press: "Browse commanders" },
      { title: "In Guided build", text: "On the Strategy step of a new deck.", press: "New deck" },
      { title: "In a deck’s Tuning tab", text: "Open Refine strategy.", press: "Your decks" },
    ],
  },
  wins: {
    title: "How this deck wins",
    hook: "Every Overview now says how your deck means to win, and shows the cards that do it. If we got it wrong, tell us.",
    line: "Your deck’s plan in a few sentences, the cards behind it, and a place to correct us.",
    press: "Go to your decks",
    note: "Quick question: how does your deck win?\n\nI thought I knew for all of mine. Then I got to my Kilo deck. It has a few ways to win, none of them the main one, and sometimes it just tries to overwhelm people from every direction and hopes for the best. That’s not a plan. That’s a mood.\n\nIt turns out this is a really useful thing to have written down. It tells you what to protect, what to mulligan for, and which cards are only there because you like the art.\n\nIt also makes the rest of the app smarter. If The 99 is going to suggest cuts, it should know what the deck is trying to do first.",
    steps: [
      { title: "Read the plan", text: "Open your deck’s full Overview. How this deck wins says it in a few sentences, with the cards grouped by the job they do." },
      { title: "Tell us what we missed", text: "You know things a decklist doesn’t. Leave a note in your own words. Saving it is free." },
      { title: "Your tools follow it", text: "Suggested changes and Proposed cuts read the plan and your note, so they stop reaching for the cards that make the deck work." },
    ],
    went: "AI writes the plan. It starts from your commander’s text, how that commander is usually built, and our own labels for what every card does.\n\nBefore we released it, we set a bar: it had to get at least nine decks out of ten right with no hints from the player. Then we ran it on 51 decks: 28 precons, the ready-made decks Wizards sells, and 23 that Hugh built.\n\nWe compared 20 of the precon plans with published guides to those decks. 18 were right, and two were partly right.\n\nHugh graded the plans for ten of his own decks, since he knows how they really win. The Kratos deck in the pictures is one of them. Nine were right. The tenth, Yuriko, was partly right: it missed the cards that set up the top of the library, so we fixed that too.\n\nIt will still get some decks wrong. That’s what the note is for.",
    where: [
      { title: "In a deck’s Overview", text: "On the Analysis tab, open the full Overview. An older Overview may need Re-analyze first, which uses a credit.", press: "Your decks" },
    ],
  },
  guided: {
    title: "Guided build",
    hook: "Pick a commander, say how you want it to play, and get a full deck to start from, built from the cards you already own.",
    line: "Pick a strategy, a bracket and which cards it can use, and get a full deck to start from.",
    press: "Start a new deck",
    note: "I usually know which commander I want. It’s the other 99 cards that wear me out.\n\nSome of my decks took ages to get right. My Kratos and Atreus deck is the one I built from the ground up, and it went through several versions before it felt like mine. I love that part, eventually. I don’t love staring at a pile of 3,000 cards trying to remember what’s in it.\n\nSo I wanted something that could get me to version one: a real deck, from my own cards, with a plan I can argue with. Then I get to do the fun part.\n\nTo see if it was any good, I had it build decks I’ve already built. My Yuriko deck runs 27 lands on purpose, and it tried to give me 35. We had some work to do.",
    steps: [
      { title: "Tell it where to go", text: "It reads your commander and suggests themes. Keep the ones you like, remove the rest, or say it in your own words. Then pick a bracket and which cards it can use." },
      { title: "See why it chose what it did", text: "You get the cards that win the game, the reasoning behind the lands and the bracket, and what’s left to buy." },
      { title: "Make it yours", text: "It’s a normal deck from there. Swap anything, lock what you love, or undo the whole build and start over. A build costs 3 credits." },
    ],
    went: "AI drafts the deck, but it doesn’t get the last word. Code picks the cards it may choose from, then checks the finished deck: 100 cards, legal, in your colors, inside your bracket and your budget.\n\nWe tested it by building decks for 12 commanders. Five of them lead decks Hugh had already built, so he could compare its version with his own. The deck in the pictures is Thranduil, the Elvenking, the one we came back to most.\n\nTwo problems stood out. Hugh’s Yuriko deck runs only 27 lands, because its most expensive cards are there to be revealed, not cast. Early versions gave Yuriko 35 or more. They also kept leaving Approach of the Second Sun out of Brago, and that card can win his game by itself.\n\nSo now it reads the commander’s text before it picks a card, works out how the deck means to win, and saves room for cards that do it. In our last full test it built Yuriko three times, with 28 to 30 lands each time.\n\nIt’s a starting point. It hasn’t met your playgroup, and you have.",
    where: [
      { title: "On a new deck", text: "Choose Guided build once you’ve picked a commander.", press: "New deck" },
      { title: "From Help me choose", text: "Not sure who to build? Start there.", press: "Commanders" },
    ],
  },
  trades: {
    title: "Trade with friends",
    hook: "See which of your friends’ spares you need, offer some of yours, and keep both collections right when the cards change hands.",
    line: "Swap spares with the people you play with, and both collections stay right.",
    press: "Go to Friends",
    note: "The number of times I’ve bought a single only to realize I already owned one is embarrassing. The number of times a friend had three of them in a box is probably worse. I just never knew.\n\nWe all have spares. We’re just bad at knowing who needs what, and nobody wants to read out a binder over text.\n\nSo I wanted The 99 to do that part. It already knows what your decks are missing and what your friends aren’t using. It should be able to say, “Hey, you two should talk.”\n\nThe trading itself still happens at the table, the way it should.",
    steps: [
      { title: "See what matches", text: "Open a friend’s Spares. The cards on your wishlist or missing from your decks are marked, and so are the spares of yours they want." },
      { title: "Make an offer", text: "Pick cards from both sides. Your friend can say yes, say no, or send back a counter. Prices are there to help, and you two decide what’s fair." },
      { title: "Swap, then update", text: "Once you’ve traded in person, confirm it. Your collection takes in the new cards and lets go of the old ones." },
    ],
    went: "Most of the design time went into trust. A trade never changes your friend’s collection from your side: each of you confirms your own.\n\nYour friends see your spares only if you share them, and a card you’ve set aside for a deck never counts as a spare.\n\nIf a card in an offer stops being spare, because it went into a deck or to someone else, the trade tells you before anyone says yes.\n\nAn offer lasts 14 days, so nothing hangs over you forever. No AI in this one, just your cards and your friends.",
    where: [
      { title: "On a friend’s page", text: "Open Spares or Wishlist and press Trade.", press: "Your friends" },
      { title: "From what a deck needs", text: "Shopping shows when a friend has a spare.", press: "Your decks" },
    ],
  },
  tracker: {
    title: "Life tracker",
    hook: "Put one phone in the middle of the table and track everyone’s life, counters and commander damage. Then log the game to your deck.",
    line: "Track the whole table, then log the game to your deck.",
    press: "Play a game",
    note: "There are plenty of life trackers. I built one anyway, because I kept finishing a game, closing the tracker, and forgetting everything that happened.\n\nI wanted the game to go somewhere. Who won, how long it took, and what I was playing, all saved to the deck, so I can tell whether my changes are doing anything.\n\nThen we took it to a real table and learned some things. The buttons were too small for people reaching across snacks. Giving everybody rad counters from The Wise Mothman took far too many taps. And you couldn’t always tell if a tap had counted.\n\nAll of that is fixed. That’s the good thing about testing with friends: nobody is polite about it.",
    steps: [
      { title: "Seat the table", text: "Pick your friends, or type a name for anyone who isn’t on The 99. It seats two to six." },
      { title: "Play", text: "Tap to change life and hold to go faster. Commander damage, poison, rad, the monarch, the initiative, dice and turns are all there when you need them. If the table can’t agree on what happens first, open Rules in the Menu." },
      { title: "Log it", text: "When the game ends, the result is already filled in. Save it to your deck and it counts toward your stats." },
    ],
    went: "We drew every table shape from two players to six, so each number faces the person it belongs to.\n\nAfter the first playtest, the main buttons got bigger, taps got a visible flash, and rad and poison got one press that gives them to everyone.\n\nTurn tracking is optional. Some tables love it, and some just want the numbers.\n\nThe game stays on the phone it started on. If you close the app halfway through, Home has it right where you left it.",
    where: [
      { title: "On Home", text: "Press Play a game.", press: "Home" },
      { title: "With your pod", text: "Pick a pod to seat everyone in it at once.", press: "Your pods" },
    ],
  },
  changes: {
    title: "Suggested changes and Proposed cuts",
    hook: "Say what’s bugging you about a deck and pick from swaps that fix it. Or, if you’re over 99, find out what can go.",
    line: "Ask for swaps in your own words, or find the cards that can go.",
    press: "Go to your decks",
    note: "Nobody likes cutting cards. You get to 104, every one of them is in there for a reason, and now you have to be the bad guy.\n\nI wanted a second opinion that had actually read the deck. Not “this card is popular, so play it,” but “you have 14 ramp cards, and this is the one doing the least.”\n\nGetting there took a while. At one point it told me to cut Crawlspace from Kratos. Kratos punishes people whose creatures stay home, and Crawlspace is a big part of why they stay home. So, no.\n\nThat mistake made both tools better. Now they have to say what a card does for your deck before they’re allowed to cut it.",
    steps: [
      { title: "Say what you want", text: "More ways to keep creatures home, a cheaper list, no infinite combos. Your words lead. If you’re stuck, tap something we noticed." },
      { title: "Pick from more than you need", text: "Suggested changes gives you extra cards to add and to cut, each with a reason. You choose the ones that make sense, and nothing moves until you apply them. A run costs 1–2 credits." },
      { title: "Get back to 99", text: "Over the limit? Proposed cuts counts what your deck has too much of for free, then names the cards to cut." },
    ],
    went: "Most of the work is in something you never see. We’ve labeled what the cards in Commander do: ramp, draw, removal, what sets them off, and who they work with. That’s how the tools know a card that only helps Wolves isn’t much use to your Elves.\n\nAI picks the cards and writes the reasons. Then a second check reads the whole card text and drops any suggestion whose reason doesn’t hold up.\n\nCards that carry how your deck wins, and pieces of its combos, are protected from cuts unless you ask.\n\nYou pay for what holds up. If fewer than five swaps make it through, one credit comes back. If none do, you get both.\n\nThe pictures show that Kratos deck, the one that nearly lost its Crawlspace.",
    where: [
      { title: "On a deck’s Tuning tab", text: "Suggested changes needs a full 99. Proposed cuts opens when you’re over.", press: "Your decks" },
    ],
  },
  scan: {
    title: "Card scanning",
    hook: "Point your phone at a card and it’s in your collection. Tokens too.",
    line: "Add cards to your collection with your phone’s camera.",
    press: "Scan your cards",
    note: "The 99 only works if it knows what you own, and typing in a collection by hand is a terrible way to spend a weekend.\n\nLike most players, I have hundreds of cards tucked away in a big box. Every time I crack a few packs, a few more go in, and I have no idea what’s in there anymore.\n\nSo the bar was simple: I should be able to sit on the couch with a stack of cards and get through it without wanting to throw my phone.\n\nWe tested it on photos of my own cards, sleeves and bad lighting included. Sleeves are still the hardest part. Tilt the card away from the light and it does much better.",
    steps: [
      { title: "Point your camera at a card", text: "Auto adds each card as soon as it’s sure. Normal lets you pick the printing as you go." },
      { title: "Settle the close calls", text: "When it isn’t sure, it shows you the closest matches and you pick. A token is always yours to confirm." },
      { title: "Look it over, then save", text: "Fix a printing, mark foils, change the count. Nothing goes into your collection until you save, and you can undo it from History." },
    ],
    went: "Your photos never leave your phone. The scanner turns each picture into a short list of numbers that describes it, and only those numbers are sent to find the match.\n\nIt looks through more than 100,000 printings, counting every version of a card separately. New ones are added as sets come out. In a spoiler week, a brand new card can take a few days to show up.\n\nWe tested it on 360 photos Hugh took of his own cards. Its first guess was the right card in 340 of them, about 94%.\n\nThat still leaves one in 18 wrong, so it adds a card by itself only when it’s sure. It was sure about 83% of those photos, and it was right every time. For the rest, it asks you.\n\nMatching a picture to a card is a kind of AI, so it’s on our list of where we use it.",
    where: [
      { title: "In your Collection", text: "Press Add cards, then Scan. On a computer, it uses your webcam or photos.", press: "Your collection" },
    ],
  },
} as const satisfies Record<string, NewsPostCopy>;

export type NewsPostId = keyof typeof newsPostsCopy;
