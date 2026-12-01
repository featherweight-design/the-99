// Life tracker entry · new strings (first drafts; copy pass owed before the build).
export const homeTrackerCopy = {
  kicker: "Life tracker",
  title: "Play a game",
  start: "Start a game", // xl and up
  startShort: "Start", // below xl
  liveKicker: "Game in progress",
  liveTitle: (round: number, length: string) => `Round ${round} · ${length}`,
  resume: "Resume",
};

export const quickSetupCopy = {
  whoSub: "Pick your friends at the table, and add anyone else by name. The tracker seats 2 to 6.",
  next: "Next: decks",
  guestPrompt: "Playing with someone not on The 99?",
  guestPromptSub: "Seat them by name. They play without a deck.",
  guestField: "Their name",
  guestSeat: "Seat them",
  guestTag: "guest",
  guestTileSub: "added by name",
  decksTitle: "Decks",
  decksSub: "Your seat starts on your last game's deck. Pick a friend's, or play without one.",
  friendRowSub: "or play without one",
  guestDeck: "No deck",
  guestDeckSub: "guests play without one",
  set: "Next: the table",
  playersRow: "Players",
  playersChange: "Change",
  seatedYouNoPod: (host: string) => `${host} seated you at a game`, // host is a ThirdPartyName, drawn via PersonText
};

export const quickResultCopy = {
  logSub: "Opens your deck’s Games tab with this game filled in.", // guests only
  back: "Back to Home",
  meta: (players: number, rounds: number, length: string) => `${players} players · ${rounds} rounds · ${length}`,
};

export const gamesTabCopy = {
  track: "Track a game",
};
