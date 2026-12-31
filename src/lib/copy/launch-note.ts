// The launch note: Hugh's one-time thank-you to everyone who had an account before sign-up opened, with what changes about
// free credits. It opens over Home, once per account, from a week before launch. In Hugh's voice; his to rewrite.

export const launchNoteCopy = {
  title: "Thank you for testing The 99",
  byline: { name: "Hugh", role: "creator of The 99" },
  paragraphs: [
    "You were one of the first people to try The 99. Every deck, game, and bit of feedback helped.",
    "On January 28, The 99 opens to everyone. Here’s what changes that day:",
    "Credits you already have stay yours. Thank you for being here first.",
  ],
  factsAt: 1,
  facts: {
    /** The bonus as it stands: `BONUS_BASE` plus one for each day the app was opened, up to the cap. It lands on launch day. */
    bonus: (creditCount: number, base: number, most: number) => ({ mark: String(creditCount), head: `${creditCount} bonus credits so far`, sub: `${base} from me, plus 1 for each day you’ve used the app, up to ${most}.` }),
    /** Only for a reader whose own free credits become weekly. */
    weekly: { mark: "3", head: "3 free credits a week", sub: "Until then, it’s still 1 a day." },
    earn: { mark: "+1", head: "More you can earn", sub: "1 credit each for trying six features. What you’ve already done counts." },
  },
  signOff: "Cheers,",
  signature: "Hugh",
  done: "Got it",
  close: "Close",
  pack: { line1: "THANK YOU", line2: "BOOSTER", numeral: "99" },
} as const;
