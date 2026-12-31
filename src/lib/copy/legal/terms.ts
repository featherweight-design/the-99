import { creditsPageCopy } from "../credits-page";
import { PACKS } from "../../payments/packs";
import { PAID_DAILY_LIMIT } from "../../model/allowance-rule";
import { ENTITY, LEGAL_UPDATED, OPEN_TERMS_UPDATED, type LegalDoc } from "./shared";

const pack = PACKS.pack40;
const packPrice = `$${pack.priceCents / 100}`;

export const termsDoc: LegalDoc = {
  title: "Terms",
  updated: LEGAL_UPDATED,
  intro: [
    { kind: "p", text: `These are the rules for using The 99, run by ${ENTITY}. By creating an account you agree to them.` },
  ],
  sections: [
    {
      id: "who-can-use-it",
      title: "Who can use it",
      blocks: [{ kind: "p", text: "You need to be 18 or older. The 99 is invite-only for now: you join through an invite from someone already on it." }],
    },
    {
      id: "your-account",
      title: "Your account",
      blocks: [{ kind: "p", text: "Keep your sign-in to yourself; what happens on your account is on you. You can delete it whenever you like (see Privacy)." }],
    },
    {
      id: "what-you-put-in",
      title: "What you put in",
      blocks: [{ kind: "p", text: "Your Collection, decks, and notes are yours. You let The 99 store them and use them to run the app for you: reading your decks, building from your Collection, and running the smart tools you ask for." }],
    },
    {
      id: "credits",
      title: "Credits",
      blocks: [
        { kind: "p", text: "Each run of a smart tool uses credits: 1 for the Overview, Proposed cuts, and Help me choose, 1 or 2 for Suggested changes, and the number shown for the others. Every card, deck, and Collection view stays free." },
        {
          kind: "list",
          items: [
            { text: `A pack is ${pack.units} credits for ${packPrice}, and pack credits don’t expire.` },
            // Literals, not `WELCOME_UNITS` / `WELCOME_DAYS`: their module opens the database, which a static page must not import. `facts.test.ts` pins them.
            { text: "New accounts get 15 welcome credits, which expire 30 days after the account is made." },
            { text: "Credits are spent in this order: your free allowance, then welcome credits, then plan credits, then gift credits, then pack credits." },
            { text: `Welcome, plan, gift, and pack credits share one daily limit on how many you can spend, ${PAID_DAILY_LIMIT} a day unless your account has a different one.` },
            { text: "A run that fails gives its credit back on its own." },
            { text: "Credits can’t be transferred to another account, and they have no cash value." },
            { text: "Credits left on an account when it’s deleted are forfeited." },
          ],
        },
      ],
    },
    {
      id: "buying-and-refunds",
      title: "Buying and refunds",
      blocks: [
        { kind: "p", text: "Checkout is managed by Stripe, and it takes US cards only. You need a verified email to buy. Tax is added at checkout. Your receipt comes from Stripe, and “Purchase history” on Credits links to it." },
        // One definition with the Credits page: the same three parts it draws, so a change there moves both.
        { kind: "p", text: `${creditsPageCopy.refunds.before}{email}${creditsPageCopy.refunds.after}` },
        { kind: "p", text: "When a payment is refunded, or a dispute over it is decided against us, we take back the credits from that payment that you haven’t spent. While a dispute is open, the unspent credits from that payment are held back, and they come back if the dispute is decided in our favor. A dispute also pauses buying on the account until we lift the pause." },
      ],
    },
    {
      id: "what-the-smart-tools-tell-you",
      title: "What the smart tools tell you",
      blocks: [{ kind: "p", text: "The smart tools are AI, and they can be wrong: about a card, about a combo, about a bracket. The bracket readings are partial by design; they flag what they can detect and say so. Treat every suggestion as a suggestion." }],
    },
    {
      id: "no-warranty",
      title: "No warranty",
      blocks: [{ kind: "p", text: `The 99 and its smart tools are provided “as is”, without warranties of any kind, express or implied. ${ENTITY} doesn’t promise the app will be uninterrupted, error-free, or right about any card, deck, or bracket.` }],
    },
    {
      id: "limit-of-liability",
      title: "Limit of liability",
      blocks: [{ kind: "p", text: `To the extent the law allows, ${ENTITY}’s total liability to you for anything to do with The 99 is limited to what you paid it in the 12 months before the claim.` }],
    },
    {
      id: "ground-rules",
      title: "Ground rules",
      blocks: [{ kind: "p", text: "Don’t try to break, overload, or scrape The 99, get around its credit limits, or use someone else’s account. If an account abuses the tools, we may limit or suspend it. A suspension never takes unused paid credits without a refund." }],
    },
    {
      id: "changes",
      title: "Changes",
      blocks: [{ kind: "p", text: "We’ll update these terms as The 99 changes. When we do, the date at the top moves and a short note goes in What’s new on the About page." }],
    },
    {
      id: "law",
      title: "Law",
      blocks: [{ kind: "p", text: `These terms are governed by the laws of the State of Colorado, where ${ENTITY} is organized. Any dispute goes to the state or federal courts in Colorado.` }],
    },
    {
      id: "questions",
      title: "Questions",
      blocks: [{ kind: "p", text: "Email {email}." }],
    },
  ],
};

/** The two sections that read differently once anyone can make an account, by section id. */
export const OPEN_TERMS: Readonly<Record<string, string>> = {
  "who-can-use-it": "You need to be 18 or older.",
  "what-the-smart-tools-tell-you": "The smart tools, commander write-ups, and Overviews use AI, and they can be wrong: about a card, about a combo, about a bracket. The bracket readings are partial by design; they flag what they can detect and say so. Treat every suggestion as a suggestion.",
};

/** The credits lines that change with reward credits (`REWARD_CREDITS_ENABLED`): each shipped line's opening words, then what stands in its place. */
export const REWARD_TERMS: readonly (readonly [string, readonly string[]])[] = [
  ["New accounts get 15 welcome credits", [
    // Literals too; `facts.test.ts` pins them to `REWARD_WELCOME_UNITS`, `WELCOME_DAYS` and `WEEKLY_FREE_CREDITS`.
    "New accounts get 10 welcome credits, which expire 30 days after the account is made. After that, accounts get 3 free credits a week, which don’t add up if they aren’t used. An offer you joined with, such as a card shop’s code, can give more.",
    "Some features give 1 credit the first time you use them. Earned credits don’t expire. We can take back credits earned by faking games, trades, or accounts.",
  ]],
  ["Credits are spent in this order:", ["Credits are spent in this order: your free allowance, then welcome credits, then plan credits, then earned credits, then gift credits, then pack credits."]],
  ["Welcome, plan, gift, and pack credits share", [`Welcome, plan, earned, gift, and pack credits share one daily limit on how many you can spend, ${PAID_DAILY_LIMIT} a day unless your account has a different one.`]],
];

/** The Terms while `REWARD_CREDITS_ENABLED` is on app-wide. */
export function rewardTerms(doc: LegalDoc): LegalDoc {
  return {
    ...doc,
    updated: OPEN_TERMS_UPDATED,
    sections: doc.sections.map((s) => ({
      ...s,
      blocks: s.blocks.map((b) =>
        b.kind === "list" ? { ...b, items: b.items.flatMap((item) => REWARD_TERMS.find(([opening]) => item.text.startsWith(opening))?.[1].map((text) => ({ text })) ?? [item]) } : b),
    })),
  };
}

/** The Terms while `OPEN_SIGN_UP_ENABLED` is on. */
export function openTerms(): LegalDoc {
  return {
    ...termsDoc,
    updated: OPEN_TERMS_UPDATED,
    sections: termsDoc.sections.map((s) => (OPEN_TERMS[s.id] ? { ...s, blocks: [{ kind: "p", text: OPEN_TERMS[s.id] }] } : s)),
  };
}
