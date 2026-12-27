// Welcome credits R2 (launch D2): the Home strip, the `Where credits work` sheet and the /credits Welcome cell's line.
// Handoff `design/design_handoff_the99_welcome_credits/` (`welcome-credits · copy strings.ts`), through /copy-review.
// Figures arrive as arguments and dates as already-formatted days (`stripDay`, `sheetDay`): this module formats no
// numbers and reads no clock. Reused shipped strings are not restated here: the L6 line is `creditsCopy.viewsFree` (the page's `creditsPageCopy.viewsFree` points at it),
// the lock line `refreshCopy.firstRun.step2Locked`, the reason line `showcaseCopy.needsADeck`, and the rows are
// `writtenForYouCopy.rows`.
import { weeklyWaits } from "../model/allowance-rule";

const credits = (creditCount: number) => `${creditCount} welcome credit${creditCount === 1 ? "" : "s"}`;
const inDays = (days: number) => `in ${days} day${days === 1 ? "" : "s"}`;
const expire = (creditCount: number) => (creditCount === 1 ? "expires" : "expire");
/** The reader's own daily allowance (`dailyLimitFor`): one for most, more for a group that sets it. The handoff's
 *  sentence is the one-credit form; a larger allowance is named, so the line is never false (copy-review 2026-10-21). */
const freeFirst = (free: number) => (free === 1 ? "Your free credit each day is spent first." : `Your ${free} free credits each day are spent first.`);

/** Reward credits: the free credits are weekly and wait for the welcome ones. */
const thenWeekly = "After that, you get 3 free credits every week.";
/** The same once they have started, with 1 or 2 welcome credits still left. */
const alsoWeekly = "You also get 3 free credits every week.";
const after = (free: number, weekly: boolean, left: number) => (weekly ? (weeklyWaits(left) ? thenWeekly : alsoWeekly) : freeFirst(free));

/**
 * `Nov 20`, in the zone of whatever runtime calls it: drawn after hydration, so it is the reader's own day (G4). Before
 * hydration a surface holds the text back (`useLocalDay`), formatting it in `timeZone` (UTC) only to keep its room.
 */
export function stripDay(at: Date, timeZone?: string): string {
  return at.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone });
}

/** `November 20`, the sheet's grant line, under the same rule as `stripDay`. */
export function sheetDay(at: Date, timeZone?: string): string {
  return at.toLocaleDateString("en-US", { month: "long", day: "numeric", timeZone });
}

/** A line with a bold lead: the lead is drawn in `--fg` (or `--warning` when expiring), between `before` and `rest`. */
export type LeadLine = { before?: string; lead: string; rest: string };

export const welcomeCreditsCopy = {
  /** The strip's landmark name. */
  region: "Welcome credits",
  strip: {
    held: (creditCount: number, day: string): LeadLine => ({ lead: credits(creditCount), rest: ` to try the tools, until ${day}.` }),
    partly: (left: number, creditTotal: number, day: string): LeadLine => ({
      lead: `${left} of your ${creditTotal} welcome credits`,
      rest: ` ${left === 1 ? "is" : "are"} left, until ${day}.`,
    }),
    expiring: (creditCount: number, days: number, day: string): LeadLine => ({ lead: credits(creditCount), rest: ` ${expire(creditCount)} ${inDays(days)}, on ${day}.` }),
    /** Reward credits: the same three, short enough for two lines on a phone with no ✕ beside them. */
    weekly: {
      held: (creditCount: number, day: string): LeadLine => ({ lead: credits(creditCount), rest: ` to use by ${day}.` }),
      partly: (left: number, creditTotal: number, day: string): LeadLine => ({
        lead: `${left} of ${creditTotal} welcome credits`,
        rest: ` left, until ${day}.`,
      }),
      expiring: (creditCount: number, days: number): LeadLine => ({ lead: credits(creditCount), rest: ` ${expire(creditCount)} ${inDays(days)}.` }),
    },
    usedUp: (creditTotal: number) => `You’ve used all ${creditTotal} welcome credits.`,
    /** Opens the sheet. */
    where: "Where they work",
    /** Guided v2 (addendum-guided-wait N2 R2): `Build a deck, Upgrade a precon, and more`. Each spend shows while the lot can pay for one. */
    tryGuided: "Build a deck",
    /** To the precons list, where Upgrade this precon starts. */
    tryUpgrade: "Upgrade a precon",
    /** Plain words before the link that opens Where they work. */
    andThen: "and ",
    /** Opens Where they work, after the spends. */
    more2: "more",
    /** Used up, while payments are on and nothing was bought: to /credits. */
    more: "See packs and the monthly plan",
    /** Used up otherwise. */
    freeBack: (free: number, weekly = false) => (weekly ? "You now get 3 free credits every week." : free === 1 ? "Your free credit comes back each day." : `Your ${free} free credits come back each day.`),
    /** The bare ✕'s name, as every strip's ✕ in the app is named (copy-review 2026-10-21: the handoff's `Close`). */
    dismiss: "Dismiss",
  },
  sheet: {
    title: "Where credits work",
    close: "Close",
    /** The grant line, the free credit named after it. `day` is `sheetDay`'s. */
    held: (creditCount: number, day: string, free: number, weekly = false): LeadLine => ({
      before: "You have ",
      lead: credits(creditCount),
      rest: ` until ${day}. ${after(free, weekly, creditCount)}`,
    }),
    partly: (left: number, creditTotal: number, day: string, free: number, weekly = false): LeadLine => ({
      lead: `${left} of your ${creditTotal} welcome credits`,
      rest: ` ${left === 1 ? "is" : "are"} left, until ${day}. ${after(free, weekly, left)}`,
    }),
    expiring: (creditCount: number, days: number, day: string, free: number, weekly = false): LeadLine => ({
      lead: credits(creditCount),
      rest: ` ${expire(creditCount)} ${inDays(days)}, on ${day}. ${after(free, weekly, creditCount)}`,
    }),
    /** A where line's link name (D9, C4): the tool, then where it lands. */
    tryLink: (tool: string, where: string) => `Try ${tool}, ${where}`,
  },
  cell: {
    /** Under the Welcome cell's count. `day` is `stripDay`'s. */
    expire: (creditCount: number, day: string) => `${expire(creditCount)} ${day}`,
    expiring: (creditCount: number, days: number, day: string) => `${expire(creditCount)} ${inDays(days)}, ${day}`,
    where: "Where they work",
  },
} as const;
