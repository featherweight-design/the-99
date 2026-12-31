// Sealed precon prices and price alerts (`design_handoff_the99_precon_prices`). Money arrives formatted (`formatCents`).
export const preconPriceCopy = {
  sectionAria: "Price of this deck",
  at: (store: string) => `at ${store}`,
  forSale: (n: number) => `${n} for sale`,
  buy: (store: string) => `Buy at ${store}`,
  buyAria: (deck: string, store: string) => `Buy ${deck} at ${store}`,
  /** The box's cards at the reader's store, each in the box's own printing, or its cheapest where the store has none of that. */
  inside: (figure: string) => `Bought one by one, the cards inside cost ${figure}.`,
  none: (store: string) => `None for sale at ${store}`,
  last: (figure: string, day: string) => `The last one was ${figure} on ${day}.`,
  /** Card Kingdom keeps a price on a product it has none of. */
  listed: (figure: string) => `It costs ${figure} when they have it.`,
  checked: (age: string) => `Checked ${age}`,
  set: "Set a price alert",
  /** The button once set. */
  on: (figure: string) => `Alert at ${figure}`,
  changeAria: (figure: string) => `Price alert at ${figure}. Change it`,
  editions: { aria: "Edition", regular: "Regular", premium: "Premium Edition", collector: "Collector’s Edition" },
  sheet: {
    eyebrow: "Price alert",
    close: "Close",
    field: "Tell me when it costs",
    orLess: "or less",
    where: { home: "The news shows up on Home.", push: "The news shows up on Home and as a push." },
    turnOnPush: "Turn on push",
    save: "Save alert",
    remove: "Remove alert",
    already: (figure: string) => `It’s already ${figure}. Pick a lower price.`,
    invalid: "Enter a price above $0.",
    refused: "We couldn’t save that. Try again.",
  },
  /** `figure` is null while the store has none to sell. */
  tileAria: (deck: string, figure: string | null, store: string) => `${deck}, list to come, ${figure === null ? "none for sale" : figure} at ${store}. See the price`,
  /** Only another edition is for sale, so the tile shows no figure. */
  tileOtherAria: (deck: string) => `${deck}, list to come. See the price`,
  wishlist: { title: "Precon price alerts", now: (figure: string) => `${figure} now`, none: "none for sale now" },
} as const;
