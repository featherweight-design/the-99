// How we use AI (open sign-up R6, Hugh 2026-12-22): the public page at /ai. Plain and short; it never sells. A line saying lore
// is written by a person joins `never` when the first commissioned piece is out.
import type { LegalDoc } from "./shared";

export const aiUseDoc: LegalDoc = {
  title: "How we use AI",
  updated: "December 28, 2026",
  intro: [{ kind: "p", text: "Some of the writing on The 99 is AI, and so are the tools that read your deck. Here is where we use it, why, and where we don’t." }],
  sections: [
    { id: "where", title: "Where we use it", blocks: [
      { kind: "list", items: [
        { lead: "Commander write-ups:", text: "the sentence that says how a commander’s decks tend to play." },
        { lead: "Overviews:", text: "the write-ups of precons and of your own decks." },
        { lead: "The smart tools:", text: "suggesting changes and cuts, helping you choose a commander or a deck, and drafting or upgrading a deck." },
        { lead: "Cheaper stand-ins:", text: "finding cards that can replace an expensive one." },
        { lead: "Sorting cards:", text: "some of the labels that say what a card does in a deck." },
        { lead: "Card scanning:", text: "image matching that works out which card your camera sees. Your photos stay on your phone." },
      ] },
      { kind: "p", text: "Look for {ai} beside a heading. It means the writing there is AI. Hover over it or press it for a link back to this page." },
    ] },
    { id: "why", title: "Why we use it", blocks: [
      { kind: "p", text: "There are more than 3,700 commanders with a write-up here, and no limit to the decks people build. That’s more than a person could write and keep current with every new set. We want the commander nobody else writes about to have something useful too." },
    ] },
    { id: "rules", title: "How we keep it in check", blocks: [
      { kind: "p", text: "It follows rules people wrote, with help from writers: what to cover, how to sound, and what never to claim. An Overview is checked against the deck’s real cards before you see it, and we test the tools on decks we know well." },
      { kind: "p", text: "Nobody reads every write-up before it goes up, so some will be wrong. If you spot one, tell us at {email} and we’ll fix it or take it down." },
    ] },
    { id: "never", title: "What we don’t use it for", blocks: [
      { kind: "list", items: [
        { lead: "Artwork.", text: "We never use AI-generated art. The art you see is from the cards, by the artists who made it." },
        { lead: "Facts we can look up.", text: "Card text, prices, legality and combos come from card data. Your stats come from your own games." },
      ] },
    ] },
    { id: "made", title: "How the app is made", blocks: [
      { kind: "p", text: "We design and build The 99 with AI tools, and a person decides what ships. That includes the logo and icons, which are simple shapes and lettering. We don’t count those as artwork, but we’d rather tell you than leave you wondering." },
    ] },
  ],
};
