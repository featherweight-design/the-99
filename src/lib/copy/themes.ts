// The themes' names. `name` is the theme's own, `plane` what a screen reader says after it, `short` what a narrow chip
// can show of the plane.
export const themeNames = {
  amonkhet: { name: "Low Sun", plane: "Amonkhet", short: "Amonkhet" },
  kamigawa: { name: "Neon Rain", plane: "Kamigawa: Neon Dynasty", short: "Kamigawa" },
  ixalan: { name: "Canopy", plane: "Ixalan", short: "Ixalan" },
  phyrexia: { name: "Oil Haze", plane: "New Phyrexia", short: "New Phyrexia" },
  eldraine: { name: "Witching Hour", plane: "Wilds of Eldraine", short: "Eldraine" },
  kaldheim: { name: "First Frost", plane: "Kaldheim", short: "Kaldheim" },
  edge: { name: "Long Night", plane: "The Edge", short: "The Edge" },
  theros: { name: "Starfall", plane: "Theros", short: "Theros" },
  avishkar: { name: "Updraft", plane: "Avishkar", short: "Avishkar" },
  bloomburrow: { name: "Blossom Fall", plane: "Bloomburrow", short: "Bloomburrow" },
  nauctis: { name: "Undertow", plane: "Nauctis", short: "Nauctis" },
} as const;

/** Retired themes, named in the notice their last users see. */
export const retiredThemeNames = {
  innistrad: "Moonlit",
  duskmourn: "Screen Glow",
} as const;
