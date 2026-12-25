// The launch note: Hugh's one-time thank-you to everyone who had an account before sign-up opened, with what changes about
// free credits. It opens over Home, once per account, from a week before launch. In Hugh's voice; his to rewrite.

export const launchNoteCopy = {
  title: "Thank you for testing The 99",
  byline: { name: "Hugh", role: "creator of The 99" },
  paragraphs: [
    "You were one of the first people to try The 99. Every deck, game and bit of feedback helped.",
    "On January 28, The 99 opens to everyone. To cover the cost of more players, free credits change that day:",
    "Thanks for being here first. See you at the table!",
  ],
  factsAt: 1,
  facts: {
    /** Only for a reader whose own free credit becomes weekly. */
    weekly: { mark: "1", head: "1 free credit a week", sub: "Until then, you still get 1 a day." },
    earn: { mark: "+1", head: "More you can earn", sub: "1 credit each for trying six features. What you’ve already done counts." },
    kept: { mark: "✓", head: "Your other credits stay put", sub: "Nothing changes for the ones you already have." },
  },
  signOff: "Cheers,",
  signature: "Hugh",
  done: "Got it",
  close: "Close",
  pack: { line1: "THANK YOU", line2: "BOOSTER", numeral: "99" },
} as const;
