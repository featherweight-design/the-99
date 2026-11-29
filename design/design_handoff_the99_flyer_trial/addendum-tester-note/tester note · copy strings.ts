// Tester note: STAND-IN copy only (2026-11-29). Hugh writes the real letter with engineering; design does not own these words.
// Shape for engineering: drop into src/lib/copy/ beside creatorNoteCopy. Rules that hold for the real words:
// say "free credit" (never "free run"), promise no launch-gift amount, name the two feedback doors that ship
// (Home's check-in, About › Report a problem), and keep "The 99" on one line (nbsp).
export const testerNoteCopy = {
  title: "Thanks for testing The 99",
  byline: "creator of The 99",
  paragraphs: [
    "You’re one of the first players outside my own pod to try The 99, from a flyer at your local game store or a friend who found one. Thank you.",
    "It isn’t finished, and that’s why you’re here. What you tell me shapes The 99 everyone gets in 2027.",
    "What confused you? What did you go looking for and not find?",
    "You start with 15 welcome credits and 1 free credit a day. When The 99 launches, I’ll send some extra credits your way as a thank-you.",
    "I’ll check in on Home once you’ve played a bit. If something breaks, About › Report a problem reaches me.",
  ],
  questionsAt: 2, // drawn italic, as in the creator note
  signOff: "See you at the table,",
  signature: "Hugh",
  start: "Show me around", // while the first-run tour is still owed
  done: "Close", // tour already spent
  close: "Close", // ✕ label
} as const;
