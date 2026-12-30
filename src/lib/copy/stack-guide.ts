// The stack guide's copy (stack guide R1 to R4): Rules in the life tracker's Menu, and The stack on the Rules page. Every line
// that names a player has a "you" form, and goes through `personText`, so a friend's name is never a plain string. No line
// claims to be a judge: it goes by what the table added.
import { personText, type PersonParts, type ThirdPartyName } from "../person-name";

export type Who = { name: string | ThirdPartyName; you: boolean };
/** What an item on the stack is called: a card, or "Ben's spell". */
type Label = string | PersonParts;
const can = (w: Who): string | ThirdPartyName => (w.you ? "you" : w.name);
const Can = (w: Who): string | ThirdPartyName => (w.you ? "You" : w.name);
const s = (w: Who): PersonParts => (w.you ? ["Your"] : personText`${w.name}’s`);
const their = (w: Who): PersonParts => (w.you ? ["your"] : personText`${w.name}’s`);

export const stackGuideCopy = {
  menuRow: "Rules",
  menuLine: "Settle the stack, see if you can respond, and look up keywords.",
  title: "Rules",
  close: "Close",
  undo: "Undo the last step here",
  turnAround: "Turn to face the next side",
  tabsAria: "Rules",
  tabs: { stack: "The stack", respond: "Can I respond?", keywords: "Keywords" },
  empty: {
    title: "Who has priority?",
    body: "Add what was played, in the order it happened. This keeps the stack and tells you who can act.",
    whose: "Whose turn is it?",
    add: "Add what was played",
    how: "How the stack works",
    example: "See an example",
  },
  clear: { title: "The stack is empty", body: (w: Who) => personText`${Can(w)} ${w.you ? "act" : "acts"} first. If everyone passes now, the game moves to the next step.`, over: "Start over" },
  has: (w: Who) => personText`${Can(w)} ${w.you ? "have" : "has"} priority`,
  /** On the line that goes from the last player back to the first. */
  turnOrder: (w: Who) => personText`Turn order, starting with ${can(w)}`,
  /** The example, between the last pass and what it leads to. */
  allPassed: { title: "Everyone passed", line: "Nobody added anything, so the top one happens." },
  why: {
    turn: (w: Who) => (w.you ? ["It’s your turn, so you act first."] : personText`It’s ${w.name}’s turn, so ${w.name} acts first.`),
    turnOut: (w: Who) => personText`The player whose turn it is has left, so ${can(w)} ${w.you ? "act" : "acts"} next.`,
    played: (w: Who) => personText`${Can(w)} acted last, so ${can(w)} can add more before anyone else.`,
    triggers: (w: Who) => personText`Triggers go on before anyone acts. Now ${can(w)} ${w.you ? "go" : "goes"} next.`,
    passed: (p: Who, w: Who) => personText`${Can(p)} passed, so ${can(w)} ${w.you ? "go" : "goes"} next.`,
    resolved: (w: Who) => personText`After anything resolves, the player whose turn it is acts first. That’s ${can(w)}.`,
    special: (p: Who) => personText`${Can(p)} did something, so everyone has to pass again.`,
    left: (p: Who) => personText`${Can(p)}${p.you ? "’re" : " is"} out and everything ${p.you ? "you" : "they"} had on the stack left too.`,
    stepEnds: (w: Who) => personText`Everyone passed with nothing waiting, so the game moves on. In the next step, ${can(w)} ${w.you ? "act" : "acts"} first.`,
  },
  rule: (n: string) => `Rule ${n}`,
  /** The viewer, under their face and in the made-up game. */
  you: "You",
  seats: "Who has passed",
  passed: "Passed",
  acts: "To act",
  next: "Resolves next",
  goesBy: "This goes by what you’ve added, in this order.",
  item: (w: Who, kind: "spell" | "ability" | "trigger") => personText`${s(w)} ${kind}`,
  split: "Split second",
  splitLine: (name: Label) => personText`${name} has split second. Until it resolves, players can only add triggers and tap for mana.`,
  respond: (w: Who) => personText`${Can(w)} ${w.you ? "respond" : "responds"}`,
  trigger: "Add a trigger",
  pass: (w: Who) => personText`${Can(w)} ${w.you ? "pass" : "passes"}`,
  everyone: "Everyone passes",
  resolved: {
    title: (name: Label) => personText`${name} resolves`,
    line: "Do what it says, then carry on.",
    ask: "Did it counter anything?",
    none: "No",
    triggered: "Something triggered",
  },
  batch: (w: Who, last: Who) =>
    personText`${w.you ? "Yours" : s(w)} went on first because it’s ${their(w)} turn. The last one on resolves first, so ${last.you ? "yours" : s(last)} happens before ${w.you ? "yours" : s(w)}.`,
  options: { gone: "Countered or removed", splitOn: "It has split second", splitOff: "No split second" },
  add: {
    title: "What was played?",
    back: "Back",
    who: "Who?",
    what: "What was it?",
    kinds: { spell: "Spell", ability: "Ability", trigger: "Trigger" },
    kindsAria: "What was it?",
    name: "Name it, if it helps",
    placeholder: "Search cards or type anything",
    use: (q: string) => `Use “${q}”`,
    useLine: "Good for tokens or with no signal.",
    clear: "Clear the name",
    submit: "Add to the stack",
    more: "Another trigger",
    with: "Going on together",
    alreadyPassed: (w: Who) => personText`${Can(w)} already passed. By the rules, ${can(w)} can act again only once someone else does something.`,
    splitOnly: (name: Label) => personText`Only triggers can go on until ${name} resolves.`,
  },
  order: {
    title: (w: Who) => personText`${Can(w)} ${w.you ? "pick" : "picks"} this order`,
    line: "The top one resolves first. Everyone else’s place is set by the turn.",
    first: "Resolves first",
    up: (name: Label) => personText`Move ${name} up`,
    down: (name: Label) => personText`Move ${name} down`,
    chained: "Another trigger set this one off",
    submit: "Put them on the stack",
  },
  /** The visual guide (stack guide R2), here and on the Rules page. The names are a made-up game's. */
  how: {
    title: "How the stack works",
    turnOrder: "Turn order",
    waits: { title: "Spells wait on the stack", text: "Casting a spell doesn’t make it happen yet. It waits so players can respond. Abilities and triggers wait too." },
    priority: { title: "Priority is your chance to act", text: "It starts with whoever just acted. If they pass, the next player in turn order gets a chance, all the way around the table." },
    top: { title: "Responses go on top", text: "Each new one goes above the rest. Then everyone gets another chance to act." },
    passes: { title: "Everyone passes, so the top one happens", text: "Only the top one. Then the player whose turn it is gets the first chance to act." },
    order: { title: "Last on, first to happen", text: "Swan Song stops Counterspell, so Craterhoof Behemoth still gets through.", marks: ["First", "Countered", "Last"] },
    skips: { title: "Some things skip the stack", text: "They happen right away, so nobody can respond.", list: ["Playing a land", "Tapping a land for mana", "Paying a cost"] },
    source: "From the official rules on priority and the stack.",
  },
  /** The example (stack guide R2): one short game, played a press at a time on the guide's own screen. */
  example: {
    kicker: (n: number, of: number) => `Example, ${n} of ${of}`,
    back: "Back",
    next: "Next",
    done: "Done",
    again: "Start again",
    replay: "Play again",
    steps: [
      { title: "Ana casts Craterhoof Behemoth", text: "It goes on the stack and waits. Ana acted last, so Ana can do more before anyone else." },
      { title: "You respond with Counterspell", text: "Ana, Ben, and Cal pass, so it’s your chance to act. Counterspell goes on top." },
      { title: "Ana responds with Swan Song", text: "You pass and it comes back around to Ana. Swan Song goes on top of Counterspell." },
      { title: "Everyone passes", text: "Only the top one happens. Swan Song resolves and counters your Counterspell." },
      { title: "Craterhoof is still waiting", text: "Counterspell is gone. It’s Ana’s turn, so Ana gets the first chance to act." },
      { title: "Everyone passes again", text: "Craterhoof Behemoth resolves. Its own ability triggers next, so there’s one more chance to respond." },
    ],
  },
  respondTab: {
    line: "Some things happen without a chance to respond.",
    yes: "Yes",
    no: "No",
    depends: "It depends",
    did: (w: Who) => personText`${Can(w)} just did this`,
    outro: "Still stuck? Look at the card’s rulings, in its details.",
  },
} as const;

export type Answer = { q: string; a: "yes" | "no" | "depends"; text: string; rule: string; ask?: { q: string; options: readonly { label: string; a: "yes" | "no"; text: string }[] }; special?: boolean };
/** Checked against the official rules of Nov 6, 2026. */
export const ANSWERS: readonly Answer[] = [
  { q: "Someone casts a spell", a: "yes", text: "You can respond before it resolves. You can’t stop it from being cast, because it’s already on the stack.", rule: "601.2a" },
  { q: "Someone sacrifices something", a: "depends", text: "It depends on whether the sacrifice is a cost.", rule: "601.2h", ask: { q: "Where does the card say to sacrifice?", options: [
    { label: "Before a colon or “as an additional cost”", a: "no", text: "It’s a cost, so it’s already gone. You can still respond to the spell or ability it paid for." },
    { label: "In the effect", a: "yes", text: "It isn’t sacrificed until the spell or ability resolves, so you can respond first." }] } },
  { q: "Someone taps a land for mana", a: "no", text: "Mana is made right away. It still counts as doing something, so everyone has to pass again.", rule: "605.3b", special: true },
  { q: "Someone plays a land", a: "no", text: "Playing a land doesn’t use the stack. If it triggers something, you can respond to the trigger.", rule: "116.2a" },
  { q: "Someone turns a card face up", a: "no", text: "You can’t respond to the turn itself. If it triggers something, you can respond to the trigger.", rule: "116.2b", special: true },
  { q: "I kill the creature that triggered", a: "no", text: "That doesn’t stop the trigger. Once it’s on the stack, it doesn’t need the creature.", rule: "113.7a" },
  { q: "Combat damage is dealt", a: "no", text: "It all happens at once. Act after blockers are declared or after the damage.", rule: "510.2" },
  { q: "I target something with ward", a: "yes", text: "Ward is a trigger that goes on above your spell. You pay when the trigger resolves, before your spell does.", rule: "702.21a" },
  { q: "A commander dies", a: "no", text: "Its owner picks the command zone right away, before any triggers go on the stack.", rule: "903.9a" },
  { q: "The card says “instead”", a: "no", text: "It changes what happens and never goes on the stack. This guide can’t settle those, so check the rulings.", rule: "614.1" },
  { q: "The turn is ending", a: "depends", text: "Players can act in the end step. In cleanup, they can only if something triggers then.", rule: "514.3a" },
];
