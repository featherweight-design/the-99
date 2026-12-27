// The shared model credits — copy.
//
// ONE line, drawn beside every control that spends a credit: Suggested changes today, and the
// deck synopsis (sub-project 6), which imports this module rather than writing its own. Both
// features spend the same units (Hugh, 2026-09-23), so a reader told two different things about
// one counter would be told at least one untrue thing.
//
// The window is a rolling 24 hours (Hugh, 2026-09-23), so the line names WHEN the next credit
// comes back in the reader's own clock, never "today" or a reset time: a rolling allowance has
// no reset. Design drew `14:20`; the reader reads 12-hour times, so `clockTime` formats it
// (READINESS-r3-audit.md, engineering note 2).
//
// PLACEHOLDER wording, owed to /copy-review: Design's rolling strings (`firstNoteRolling`,
// `exhaustedRolling`, canvas v2 :740-741) are transcribed; `again` merges Design's again note
// with the rolling form and is undrawn; a reader with every credit in hand is undrawn too, and
// the line then gives the count alone, since no credit is out to come back.
//
// LINK, NEVER LIST (Hugh, 2026-10-12, Find a deck read R2 item 4, app-wide). `spent` and the old pause's
// reason used to name the features that share credits, and a table of switches decided which; every
// new spender widened the table and every caller passed its flags. They now end in `What uses
// credits?`, a link to the About `credits` entry, which says how credits work and lists what spends
// them (gated per line by switch; the list is owed Proposed cuts and Find a deck's read). A
// surface draws the line through `CreditsText`, which turns the phrase into that link.


/** A time in the reader's clock, 12-hour: `2:20 PM`. Client-side only, where the clock is theirs. */
export function clockTime(at: Date): string {
  return at.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
}

/** A month's name, `October`, read in UTC: the owner's share counts UTC calendar months, so the
 *  month is named the same in every reader's clock. */
export function monthName(at: Date): string {
  return at.toLocaleDateString("en-US", { month: "long", timeZone: "UTC" });
}

/** The phrase that ends a line about what shares the credits, drawn as a button that opens the credits sheet. */
const link = "What uses credits?";
/** L4's own line under the spent line, a link to `/credits`. */
const getMore = "Get more credits";

/** The count and, when one is out, when the next comes back. "reset at", not "next one at"
 *  (H35, engineering note 11). */
function standing(left: number, total: number, next: Date | null): string {
  return next ? `${left} of ${total} left · reset at ${clockTime(next)}` : `${left} of ${total} left`;
}

/** `Nov 16`, read in UTC like the other dates the payments copy names (a plan's expiry is an instant, not a clock time). */
function shortDay(at: Date): string {
  return at.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}

/** The paid count a line carries: one number, plan and packs together (`/credits` is where they split). */
// A no-break space: `114 paid.` ends every line it is on, and a narrow line (Help me choose's 380px) otherwise leaves
// `paid.` alone on the last line (design follow-ups 2026-10-18, item 9). It reads as a space, and a matcher that
// normalises whitespace sees one, but an exact string comparison must write `\u00a0`.
const paid = (n: number) => `${n}\u00a0paid`;

/**
 * `Nov 20` in the zone of whatever runtime calls it: the reader's own day on the client (welcome credits G4, ruled
 * "stored in UTC, shown as the player's own day"). So it is called only where the clock is the reader's, and a surface
 * draws its result after hydration (`CreditsText` holds the welcome tail back until then; the chip formats its line
 * itself). The plan's `shortDay` stays UTC as shipped.
 */
export function localDay(at: Date): string {
  return at.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

/** The welcome lot's segment on a line (welcome credits R1, Open 3): its own word, in spend order after free. */
const welcome = (n: number) => `${n} welcome`;

/** The earned credits' segment (reward credits): free ones, so never counted as paid. */
const earned = (n: number) => `${n} earned`;

/** What a line counts after the free count: welcome, then earned and paid (plan, gift and packs as one number), the paid
 *  first with `paidFirst` (a plan is held, and is spent before earned credits). With neither welcome nor earned credits
 *  it is the shipped `N paid` alone, byte for byte. */
const lots = (paidTotal: number, welcomeLeft: number, earnedLeft = 0, paidFirst = false) => {
  const rest = [...(earnedLeft > 0 ? [earned(earnedLeft)] : []), ...(paidTotal > 0 ? [paid(paidTotal)] : [])];
  return [...(welcomeLeft > 0 ? [welcome(welcomeLeft)] : []), ...(paidFirst ? rest.reverse() : rest)].join(" · ") || paid(paidTotal);
};

/** `1 of 5 free · reset at 2:01 AM`, or `1 of 1 free` while nothing counts (no reset to name). */
const freeHead = (left: number, total: number, next: Date | null) =>
  next ? `${left} of ${total} free · reset at ${clockTime(next)}` : `${left} of ${total} free`;

/** L2's count: the free head, then the lots in spend order. */
const withPaid = (left: number, total: number, next: Date | null, paidTotal: number, welcomeLeft = 0, earnedLeft = 0, paidFirst = false) =>
  `${freeHead(left, total, next)} · ${lots(paidTotal, welcomeLeft, earnedLeft, paidFirst)}`;

export const creditsCopy = {
  /** What is free and what credits are for, one source for the credits page, the landing and the Credits tour stop. Edit it here; `creditsPageCopy.viewsFree` only points at it. FINAL (Hugh with the copywriter). */
  viewsFree: "Managing your collection and decks, engaging with friends, and high-level analytics are always free. Credits give you access to more personalized results and deeper insights.",
  /** A credit press's accessible name: its label, then what it costs. */
  pressAria: (label: string) => `${label}. Uses 1 credit.`,
  /** The same press with no credit left. */
  pressAriaSpent: (label: string) => `${label}. No credits left.`,
  /**
   * The count and, when one is out, when the next comes back: `4 of 5 left · reset at 2:01 AM`.
   * Exported so a surface composing its own lead around the shared line (the overview's press
   * notes) says it in exactly this format rather than a copy of it.
   */
  standing,
  /** Beside a press that would spend a credit for the first time on this surface. */
  first: (left: number, total: number, next: Date | null) => `Uses a credit. ${standing(left, total, next)}.`,
  /** Beside a press that would replace what is on screen. */
  again: (left: number, total: number, next: Date | null) =>
    `Replaces these suggestions and uses a credit. ${standing(left, total, next)}.`,
  /** Every credit is out: the press is disabled and this says when it comes back, then links to
   *  what uses them. */
  spent: (total: number, next: Date | null) => `${standing(0, total, next)} · ${link}`,
  /**
   * PLACEHOLDER wording, owed to /copy-review (buying credits R1, `buying-credits · copy strings.ts`).
   * L2: free credits remain and paid ones are held. `left` becomes `free` once paid credits are held.
   */
  withPaid,
  /** The free count in the `N of M free` form, with the lots' segment only while one is held (SC-Cost C's last line):
   *  `1 of 1 free`, `1 of 5 free · reset at 2:01 AM`, `1 of 1 free · 15 welcome`. "reset at" only when a credit counts. */
  freeStanding: (left: number, total: number, next: Date | null, paidTotal = 0, welcomeLeft = 0, earnedLeft = 0, paidFirst = false) =>
    paidTotal > 0 || welcomeLeft > 0 || earnedLeft > 0 ? withPaid(left, total, next, paidTotal, welcomeLeft, earnedLeft, paidFirst) : freeHead(left, total, next),
  /** L3: the free allowance is spent and the next run takes a lot's credit: the welcome lot's while it holds one (it is
   *  spent first, `SOURCE_RANK`), `this run uses 1 of 15 welcome`, with the paid total after it; a paid one otherwise. */
  paidNext: (total: number, next: Date | null, paidTotal: number, welcomeLeft = 0, earnedLeft = 0, paidFirst = false) =>
    `${next ? `0 of ${total} free · reset at ${clockTime(next)}` : `0 of ${total} free`} · this run uses 1 of ${lots(paidTotal, welcomeLeft, earnedLeft, paidFirst)}`,
  /** `first` / `again` beside a press that will spend a paid credit; `line` is `withPaid`'s form. */
  firstPaid: (line: string) => `Uses a paid credit. ${line}.`,
  againPaid: (line: string) => `Replaces these suggestions and uses a paid credit. ${line}.`,
  /** `first` / `again` beside a press whose run the welcome lot will fund (welcome credits, `firstWelcome`). */
  firstWelcome: (line: string) => `Uses a welcome credit. ${line}.`,
  /** `first` / `again` beside a press an earned credit will fund (reward credits). */
  firstEarned: (line: string) => `Uses an earned credit. ${line}.`,
  againEarned: (line: string) => `Replaces these suggestions and uses an earned credit. ${line}.`,
  againWelcome: (line: string) => `Replaces these suggestions and uses a welcome credit. ${line}.`,
  /** L5: today's paid limit is reached with the free allowance spent. `back` is the earlier of the next free credit and the limit's reset.
   *  Welcome runs count toward the limit like any lot's, so with a welcome credit banked the line says runs, not paid
   *  credits, and names welcome among what is banked, as it does earned ones; with neither it is the shipped form. */
  limit: (paidLimit: number, banked: number, back: Date | null, welcomeLeft = 0, earnedLeft = 0) =>
    earnedLeft > 0
      ? `Today’s ${paidLimit} credit runs are used. Banked: ${lots(banked, welcomeLeft, earnedLeft)}${back ? ` · back at ${clockTime(back)}` : ""}`
      : welcomeLeft > 0
      ? `Today’s ${paidLimit} credit runs are used. ${banked > 0 ? `${welcomeLeft} welcome and ${banked} paid are` : `${welcomeLeft} welcome ${welcomeLeft === 1 ? "credit is" : "credits are"}`} banked${back ? ` · back at ${clockTime(back)}` : ""}`
      : `Today’s ${paidLimit} paid credits are used. ${banked} more are banked${back ? ` · back at ${clockTime(back)}` : ""}`,
  /** L6: the paid limit is reached but a free credit is ready. */
  limitFree: (left: number, total: number, next: Date | null, paidBack: Date) =>
    `${freeHead(left, total, next)} · paid back at ${clockTime(paidBack)} (daily limit)`,
  /** L7 and the menu chip's expiring line: a cancelled plan's credits, within three days of lapsing. */
  expiring: (creditCount: number, on: Date) => `${creditCount} plan credit${creditCount === 1 ? "" : "s"} ${creditCount === 1 ? "expires" : "expire"} ${shortDay(on)}`,
  /** Finds `expiring`'s phrase at the end of a line, so `CreditsText` can draw it in `--warning`. */
  expiringPattern: /\d+ plan credits? expires? [A-Z][a-z]{2} \d{1,2}(?=\.?(?: · |\n|$))/,
  /** The welcome lot's L7-shaped tail and the chip's welcome line, within three days of expiry: `9 welcome credits expire
   *  Nov 20`, dated in the reader's own day (`localDay`), so it is drawn after hydration. */
  welcomeExpiring: (creditCount: number, on: Date) => `${creditCount} welcome credit${creditCount === 1 ? "" : "s"} ${creditCount === 1 ? "expires" : "expire"} ${localDay(on)}`,
  /** Finds `welcomeExpiring`'s tail WITH the ` · ` before it, so `CreditsText` holds the whole tail back until hydration
   *  (the date is the reader's day) and then draws the phrase in `--warning`, as it does the plan's. */
  welcomeExpiringPattern: / · (\d+ welcome credits? expires? [A-Z][a-z]{2} \d{1,2})(?=\.?(?: · |\n|$))/,
  /** L4: its own line under the spent line, a link to `/credits`. Only while payments are on for the reader. */
  getMore,
  /** L4's own line under a spent line, only while payments are on for the reader. */
  withMore: (line: string, payments: boolean) => (payments ? `${line}\n${getMore}` : line),
  /** `first` / `again` for the free-and-paid forms (L2, L6): the line is the form's own count. */
  usesCredit: (line: string) => `Uses a credit. ${line}.`,
  replacesUsesCredit: (line: string) => `Replaces these suggestions and uses a credit. ${line}.`,
  /** Appends `tail` to a credit line that may end in the `getMore` line, keeping `getMore` last so `CreditsText` still links it. */
  afterLine: (line: string, tail: string) => {
    const more = `\n${getMore}`;
    return line.endsWith(more) ? `${line.slice(0, -more.length)}${tail}${more}` : `${line}${tail}`;
  },

  /**
   * A run costing 2 credits (Suggested changes v2; Small items 7, SC-Cost B, D and E). Copy-reviewed
   * 2026-10-30. The line beside the press reads `lead`, then `why` (drawn in `--fg-body`), then the count: `Uses 2
   * welcome credits. A free credit covers only 1. 1 of 1 free · 15 welcome.`
   */
  two: {
    /** `Uses 2 welcome credits.`: the source that funds the whole run (`runFunding`). A gift is shown as paid. */
    lead: (source: "free" | "welcome" | "earned" | "paid") => `Uses 2 ${source} credits.`,
    /** `lead` beside a press that replaces what is on screen: the shipped `again` wording, at 2 credits. */
    leadAgain: (source: "free" | "welcome" | "earned" | "paid") => `Replaces these suggestions and uses 2 ${source} credits.`,
    /** B and D: a lot funds it, because the free credit can't. The sentence must hold whether the free allowance holds
     *  1 or none. Nothing is said when the free allowance funds the run (E). */
    whyLot: "A free credit covers only 1.",
    /** E's count: credits, never runs, and what this run leaves. It extends the shipped forms: `standing`'s `N of M left`
     *  with nothing bought, `withPaid`'s `N of M free` with lots held, whose segment then follows. */
    freeAfter: (left: number, total: number, after: number, next: Date | null, paidTotal = 0, welcomeLeft = 0, earnedLeft = 0, paidFirst = false) => {
      const held = paidTotal > 0 || welcomeLeft > 0 || earnedLeft > 0;
      return `${left} of ${total} ${held ? "free" : "left"}, ${after} after this run${next ? ` · reset at ${clockTime(next)}` : ""}${
        held ? ` · ${lots(paidTotal, welcomeLeft, earnedLeft, paidFirst)}` : ""}`;
    },
    /** B and D's count: the shipped count (`creditCount`) ending the line. */
    count: (line: string) => `${line}.`,
  },

  /** The account menu's chip (M1b), by state. The count and the date are the server's read. */
  chip: {
    credits: (creditCount: number) => `${creditCount} ${creditCount === 1 ? "credit" : "credits"}`,
    free: (creditCount: number) => `${creditCount} free ${creditCount === 1 ? "credit" : "credits"}`,
    out: "Get more credits",
  },

  /** Reward credits: the free credits are weekly, so a line names a day (`localDay`), never a time, and earned credits have their own word. */
  weekly: {
    /** One line's parts, in the order they are spent: `3 free this week · 2 earned`, `2 earned · next free credit Jan 12`. */
    free: (left: number) => `${left} free this week`,
    /** What a run of 2 or 3 leaves: `3 free this week, 1 after this run`. */
    freeAfter: (left: number, after: number) => `${left} free this week, ${after} after this run`,
    /** Why a run of 2 or 3 leaves a free credit unspent and takes them all from a lot. */
    noMix: "A run can’t mix free credits with others.",
    lots,
    nextFree: (next: Date) => `next free credit ${localDay(next)}`,
    /** Today's limit on runs paid from a lot is reached (L6). */
    paidBack: (at: Date) => `the rest are back at ${clockTime(at)} (daily limit)`,
    /** L3 standing alone: the next run's own source leads the count. */
    thisRun: (count: string) => `this run uses 1 of ${count}`,
    spent: (next: Date | null) => `No credits left.${next ? ` Your next free one is ${localDay(next)}` : ""} · ${link}`,
    /** The same with no link after it, for a line that goes on. */
    none: (next: Date | null) => (next ? `no credits left, next free one ${localDay(next)}` : "no credits left"),
    noneLeft: (next: Date) => `No credits left. Your next free one is ${localDay(next)}.`,
  },
  /** The link phrase, for `CreditsText` and for a test that finds it. */
  link,
  /** The owner alone: their month's testing share is used. `month` is any instant in that month. */
  ownerShare: (month: Date) => `You’ve used your testing share for ${monthName(month)}. Friends aren’t affected.`,
  /** Every reader: the app-wide model-call switch is off (`MODEL_CALLS_ENABLED`). Drawn where `ownerShare` is, and
   *  as the refusal of a press. Nothing is charged. Copy-reviewed 2026-11-01. */
  paused: "Anything that uses credits is paused right now. Try again later.",
  /** The `What uses credits` phrase pressed and its list did not load. */
  usesFailed: "Couldn’t load that. Press again.",
} as const;
