// Guided build addendum: Ready trust + commander read themes (R1b, 2026-12-21). DRAFT until /copy-review.
// The strings the proposal adds to src/lib/copy/guided-build.ts, as drawn. US English, no em dashes.
// sheet.read (Strategy step) and run.result.themesFact / weighed / roles (Ready).
    /** Guided v2 (Hugh 2026-12-20): the commander read first, as up to three themes the player keeps or removes, plus its mechanics. */
    read: {
      sub: (commanderName: string) => `We read ${commanderName}’s text and your cards. Keep up to three themes.`,
      head: (commanderName: string) => `We read ${commanderName} as`,
      themes: "Themes",
      mechanics: "Built around",
      line: "The first theme leads. Remove any we got wrong.",
      lead: "leads",
      add: "Add a theme",
      addPress: "Add",
      full: "Three themes at most. Remove one to add another.",
      none: "Keep at least one theme to build toward.",
      reading: (commanderName: string) => `Reading ${commanderName}’s text…`,
      removed: (labels: readonly string[]) => `Removed: ${labels.join(", ")}`,
      putBack: "Put back",
      removeAria: (label: string) => `Remove ${label}`,
      tracker: (lead: string, more: number) => (more > 0 ? `${lead} +${more}` : lead),
    },
      /** Guided v2: the themes fact, the lead's icon then every theme. */
      themesFact: "Themes",
      /** Guided v2: what the build held itself to, each a check code ran, said in a head and one line. */
      weighed: {
        label: "What we weighed",
        read: (commanderName: string) => `Built around ${commanderName}’s text`,
        readLine: (mechanics: readonly string[]) => mechanics.join(" · "),
        lands: (n: number) => `${n} lands for this curve`,
        landsLine: (avg: string, reveals: number) => `Average mana value ${avg}.${reveals > 0 ? ` ${reveals} cards are reveals you rarely pay for, so they don’t add lands.` : ""}`,
        bracket: (b: number, name: string) => `Bracket ${b} · ${name}, as a ceiling`,
        bracketLine: (gc: readonly string[], max: number, combos: boolean) => `${gc.length === 0 ? "No Game Changers" : `${gc.length} of ${max} Game Changers: ${gc.join(", ")}`}.${combos ? " Two-card combos allowed." : " No two-card combos."}`,
        money: (spent: string) => `${spent} to buy, no card over $12`,
        moneyBudget: (spent: string, budget: string) => `${spent} of your ${budget} budget`,
        moneyOwned: "Only cards you own",
        moneyLine: (spares: number) => `${spares} cards come from your spare copies first, at no cost.`,
        winCons: "Its win conditions stay in",
        winConsLine: (names: readonly string[]) => names.join(" · "),
        words: "Your words held",
        wordsLine: (labels: readonly string[]) => labels.join(" · "),
        critic: (n: number) => `A second look swapped ${n} ${n === 1 ? "card" : "cards"}`,
        criticLine: "For the curve and protection, after the first draft.",
      },
      /** Guided v2: the 99 by the role the build gave each card; a row opens its cards and their reasons. */
      roles: {
        label: (n: number) => `What’s in the ${n}`,
        hint: "Open a role for each card and why it’s in.",
        names: { lands: "Lands", ramp: "Ramp", draw: "Card draw", removal: "Removal", wipe: "Board wipes", protection: "Protection", engine: "Engines", payoff: "Payoffs", wincon: "Win conditions", theme: "Theme", utility: "Utility" } as Record<string, string>,
        kept: "stays in",
        buy: "buy",
        lands: (basics: number, others: number) => `${basics} basics and ${others} other lands, set from the curve.`,
      },
