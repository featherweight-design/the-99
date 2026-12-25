// The tester thank-you note (flyer trial addendum): Hugh's letter, as he wrote it ("it's paces" corrected to "its paces"; apostrophes curled).
// Rules that hold for the real words: "free credit" never "free run", no launch-gift amount, "The 99" on one line.
export const testerNoteCopy = {
  title: "Thanks for testing The 99",
  byline: { name: "Hugh", role: "creator of The 99" },
  paragraphs: [
    "Hey, I’m Hugh, a developer by day and a Magic junkie on the weekends. The 99 gave me an opportunity to bring those two worlds together and I’m finally ready to let it out into the wild. This app is a labor of love and you’ll be one of the first players outside of my own pod to give it a shot, so, to start: Thank you.",
    "Almost everything you see is something I wanted for my own use or something a friend said they wanted for their deck building experience. I’m biased, but, as a player, there’s some cool stuff in here. I hope you find something you love and share it with your own pod. And, as a developer, honestly, I hope something breaks. Opening up an app for user testing is hands-down the best way to get good feedback. I’ve put The 99 through its paces a hundred times, but you’ll find something I didn’t which will make the app even better.",
    "In a couple of weeks, you’ll be asked for your feedback. Love it or hate it, I want to hear about it. Everything helps make The 99 better for the next group of players. And, if something ever breaks, you can let me know by going to your User Menu > About The 99, and selecting Report a problem at the bottom of the page.",
    "So, go crazy! Your account is pre-loaded with 15 welcome credits to test out some of the personalization tools and, if that runs out, you’ll get 1 free credit a day to keep going. And, as an added thank-you, you’ll get bonus credits when The 99 launches. The more days you use it before then, the more you’ll get.",
    "Now, let’s get you onboarded and back to the table!",
  ],
  questionsAt: 2,
  signOff: "Cheers,",
  signature: "Hugh",
  start: "Show me around",
  done: "Close",
  close: "Close",
  /** The drawn pack's label and numeral: illustration, not prose. */
  pack: { line1: "PLAYTEST", line2: "BOOSTER", numeral: "99" },
} as const;
