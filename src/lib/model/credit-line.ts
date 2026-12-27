import { creditsCopy } from "../copy/credits";
import { freeCount, freeRoom, hasCredit, heldCredits, paidAtLimit, type Allowance, type RunFunding } from "./allowance-rule";

/**
 * THE CREDIT LINE, as every spend surface draws it (buying credits U2b, frames L1 to L8). Pure.
 *
 * Which line a reader sees is decided here from the two rules `allowance-rule.ts` owns (`freeRoom`/`hasCredit`/
 * `paidAtLimit`); no surface compares a count itself. Nothing here says whether a press is open: that is
 * `hasCredit`, asked by the surface. These are the WORDS under it.
 *
 *   free        L1  nothing bought: the shipped line
 *   withPaid    L2  a free credit left, paid held
 *   paidNext    L3  free spent, the next run takes a paid credit
 *   spent       L4  nothing to spend (`Get more credits` under it only while payments are on, L8 otherwise)
 *   limit       L5  free spent and today's paid limit reached
 *   limitFree   L6  a free credit left but the paid limit reached
 *
 * L7 (a cancelled plan within three days of lapsing) is a suffix on L2/L3, drawn in `--warning` by `CreditsText`.
 *
 * WELCOME CREDITS (D2, Line-and-Chip W1 to W6) take their own segment, in spend order: `1 of 1 free · 15 welcome · 40
 * paid`. `paid` is what is held less the welcome lot (a gift stays in it, as shipped). While the welcome lot holds a
 * credit it funds the next lot-funded run (`SOURCE_RANK`), so L3 reads `this run uses 1 of 15 welcome` and `first` says
 * `Uses a welcome credit.`; L5 names welcome among what is banked. Within three days of the lot's expiry L2/L3 carry
 * a welcome tail shaped like L7's, dated in the reader's own day, which `CreditsText` draws only after hydration. A
 * reader with no welcome credit reads every shipped form byte for byte.
 *
 * REWARD CREDITS (`a.weekly`): the free credits are a week's, so every form is worded apart (`weeklyCount`): it names a
 * day, never a time, counts what is held in spend order from the source the next run takes, and gives earned credits
 * their own word. The forms and the rules behind them are the ones above.
 */
export type LineAllowance = Pick<Allowance, "used" | "limit" | "nextAt" | "reopensAt"> &
  Partial<Pick<Allowance, "welcome" | "plan" | "earned" | "gift" | "pack" | "paidUsedToday" | "paidLimit" | "paidBackAt" | "planExpiresAt" | "planExpiring" | "welcomeExpiresAt" | "payments" | "weekly">>;

export type CreditLineKind = "free" | "withPaid" | "paidNext" | "spent" | "limit" | "limitFree";

/** Three days, the lead time the warning is drawn at (handoff G9). */
export const EXPIRY_WARNING_MS = 3 * 24 * 60 * 60 * 1000;

const paidHeld = (a: LineAllowance) => heldCredits(a);
/** The welcome credits left, which a line counts in their own segment. */
const welcomeLeft = (a: LineAllowance) => Math.max(0, a.welcome ?? 0);
/** The `paid` figure a line shows: what is held less the welcome lot and the earned credits (plan, gift and packs as one number). */
const paidShown = (a: LineAllowance) => paidHeld(a) - welcomeLeft(a) - earnedLeft(a);
/** The earned credits left (reward credits): never bought, so a line never calls them paid. */
const earnedLeft = (a: LineAllowance) => Math.max(0, a.earned ?? 0);
/** What a line counts after the free count, as `creditsCopy`'s forms take it. */
const lotsOf = (a: LineAllowance) => [paidShown(a), welcomeLeft(a), earnedLeft(a), (a.plan ?? 0) > 0] as const;
/** Which lot the next run spends once the free allowance is gone, in `SOURCE_RANK`'s order: a surface that words its own
 *  paid form picks it by this. Plan, gift and pack credits all read as paid. */
export function nextLot(a: LineAllowance, units = 1): "welcome" | "earned" | "paid" {
  if (welcomeLeft(a) >= units) return "welcome";
  return (a.plan ?? 0) < units && (a.earned ?? 0) >= units ? "earned" : "paid";
}

/** Reward credits: what is free this week and what is held, led by the source the next run takes, then the day the free
 *  credit comes back. It names no free credit while that one still waits for the welcome credits. */
function weeklyCount(a: LineAllowance): string {
  const w = creditsCopy.weekly;
  const back = freeNext(a);
  return [
    ...(freeRoom(a) ? [w.free(freeCount(a))] : []),
    ...(paidHeld(a) > 0 ? [w.lots(...lotsOf(a))] : []),
    ...(!freeRoom(a) && back ? [w.nextFree(back)] : []),
  ].join(" · ");
}

export function creditLineKind(a: LineAllowance): CreditLineKind {
  const held = paidHeld(a) > 0;
  if (freeRoom(a)) {
    if (!held) return "free";
    return paidAtLimit(a) && a.paidBackAt ? "limitFree" : "withPaid";
  }
  if (!held) return "spent";
  return hasCredit(a) ? "paidNext" : "limit";
}

/** When the free count next rises: the oldest unit leaving once none is left, the next one otherwise. */
function freeNext(a: LineAllowance): Date | null {
  return freeRoom(a) ? a.nextAt : a.reopensAt ?? a.nextAt;
}

/** L7's phrase, or null: plan credits that lapse (a cancel set `planExpiresAt`) within three days. */
export function expiringPhrase(a: LineAllowance, now: Date): string | null {
  const plan = a.planExpiring ?? 0;
  if (!a.planExpiresAt || plan <= 0) return null;
  const ahead = a.planExpiresAt.getTime() - now.getTime();
  return ahead >= 0 && ahead <= EXPIRY_WARNING_MS ? creditsCopy.expiring(plan, a.planExpiresAt) : null;
}

/**
 * The welcome lot's warning, or null: credits left and the lot within three days of its expiry (the plan's lead,
 * `EXPIRY_WARNING_MS`). The whole lot lapses at once, so the figure is every welcome credit left. Exported for the chip.
 */
export function welcomeExpiring(a: LineAllowance, now: Date): { n: number; at: Date } | null {
  const n = welcomeLeft(a);
  if (!a.welcomeExpiresAt || n <= 0) return null;
  const ahead = a.welcomeExpiresAt.getTime() - now.getTime();
  return ahead >= 0 && ahead <= EXPIRY_WARNING_MS ? { n, at: a.welcomeExpiresAt } : null;
}

/** Every expiry tail L2/L3 carry, in spend order: the welcome lot's, then the plan's (G5: the line names both). */
function expiringTail(a: LineAllowance, now: Date): string {
  const w = welcomeExpiring(a, now);
  const plan = expiringPhrase(a, now);
  return `${w ? ` · ${creditsCopy.welcomeExpiring(w.n, w.at)}` : ""}${plan ? ` · ${plan}` : ""}`;
}

/** The earlier of the next free credit and the paid limit's reset: when anything can run again. */
function backAt(a: LineAllowance): Date | null {
  const free = freeNext(a);
  const paid = a.paidBackAt ?? null;
  if (free && paid) return free.getTime() <= paid.getTime() ? free : paid;
  return free ?? paid;
}

/** The count a surface composes its own lead around (`read.again(count)`): never the spent or limit forms. */
export function creditCount(a: LineAllowance, now: Date = new Date()): string {
  const kind = creditLineKind(a);
  if (a.weekly) {
    if (kind === "spent") return creditsCopy.weekly.none(freeNext(a));
    if (kind === "limitFree") return `${creditsCopy.weekly.free(freeCount(a))} · ${creditsCopy.weekly.paidBack(a.paidBackAt!)}`;
    return `${weeklyCount(a)}${expiringTail(a, now)}`;
  }
  const tail = kind === "withPaid" || kind === "paidNext" ? expiringTail(a, now) : "";
  const left = freeCount(a);
  if (kind === "withPaid" || kind === "paidNext") return `${creditsCopy.withPaid(left, a.limit, freeNext(a), ...lotsOf(a))}${tail}`;
  if (kind === "limitFree") return creditsCopy.limitFree(left, a.limit, a.nextAt, a.paidBackAt!);
  return creditsCopy.standing(left, a.limit, freeNext(a));
}

/** The line when no press can start: L4 or L5. `Get more credits` is its own line, only on L4 and only while payments are on. */
export function creditSpent(a: LineAllowance): string {
  if (creditLineKind(a) === "limit") return creditsCopy.limit(a.paidLimit ?? 0, paidShown(a), backAt(a), welcomeLeft(a), earnedLeft(a));
  const line = a.weekly ? creditsCopy.weekly.spent(freeNext(a)) : creditsCopy.spent(a.limit, a.reopensAt ?? a.nextAt);
  return creditsCopy.withMore(line, a.payments === true);
}

const FIRST = { welcome: creditsCopy.firstWelcome, earned: creditsCopy.firstEarned, paid: creditsCopy.firstPaid };
const AGAIN = { welcome: creditsCopy.againWelcome, earned: creditsCopy.againEarned, paid: creditsCopy.againPaid };

/** Beside a press that spends for the first time on a surface. */
export function creditFirst(a: LineAllowance, now: Date = new Date()): string {
  const kind = creditLineKind(a);
  if (kind === "spent" || kind === "limit") return creditSpent(a);
  if (kind === "free" && !a.weekly) return creditsCopy.first(freeCount(a), a.limit, a.nextAt);
  if (kind !== "paidNext") return creditsCopy.usesCredit(creditCount(a, now));
  return FIRST[nextLot(a)](creditCount(a, now));
}

/** Beside a press that replaces what is on screen. */
export function creditAgain(a: LineAllowance, now: Date = new Date()): string {
  const kind = creditLineKind(a);
  if (kind === "spent" || kind === "limit") return creditSpent(a);
  if (kind === "free" && !a.weekly) return creditsCopy.again(freeCount(a), a.limit, a.nextAt);
  if (kind !== "paidNext") return creditsCopy.replacesUsesCredit(creditCount(a, now));
  return AGAIN[nextLot(a)](creditCount(a, now));
}

/** The line standing alone (no lead): the count, or the spent/limit form. L3 reads "this run uses 1 of N paid". */
export function creditStanding(a: LineAllowance, now: Date = new Date()): string {
  const kind = creditLineKind(a);
  if (kind === "spent" || kind === "limit") return creditSpent(a);
  if (kind === "paidNext" && a.weekly) return creditsCopy.weekly.thisRun(creditCount(a, now));
  if (kind === "paidNext") return `${creditsCopy.paidNext(a.limit, freeNext(a), ...lotsOf(a))}${expiringTail(a, now)}`;
  return creditCount(a, now);
}

/**
 * The line beside a press whose run costs 2 credits and can start (Small items 7, SC-Cost B, D and E): the source and the
 * count in `lead`, why the free credit isn't what pays in `why`, null when it is (drawn in `--fg-body`), then the count that source is spent from. Null for a
 * 1-credit run, which keeps the shipped line, and for a run that cannot start (`short`/`spent`: the surface draws those).
 */
export function creditTwo(a: LineAllowance, f: RunFunding, now: Date = new Date(), again = false): { lead: string; why: string | null; count: string } | null {
  if (f.units < 2) return null;
  const lead = again ? creditsCopy.two.leadAgain : creditsCopy.two.lead;
  if (f.source === "free") {
    // Today's paid limit is shut with lots held (L6): the shipped `limitFree` count, never the lots as spendable.
    if (creditLineKind(a) === "limitFree") return { lead: lead("free"), why: null, count: creditsCopy.two.count(creditCount(a, now)) };
    if (a.weekly) {
      const lots = paidHeld(a) > 0 ? ` · ${creditsCopy.weekly.lots(...lotsOf(a))}${expiringTail(a, now)}` : "";
      return { lead: lead("free"), why: null, count: creditsCopy.two.count(`${creditsCopy.weekly.freeAfter(f.freeLeft, f.freeAfter)}${lots}`) };
    }
    return {
      lead: lead("free"),
      why: null,
      // The lots' expiry tails ride here as they do on the shipped `withPaid` line.
      count: creditsCopy.two.count(
        `${creditsCopy.two.freeAfter(f.freeLeft, a.limit, f.freeAfter, a.nextAt, ...lotsOf(a))}${paidHeld(a) > 0 ? expiringTail(a, now) : ""}`,
      ),
    };
  }
  if (f.source === "welcome" || f.source === "paid") {
    // A week's free credits can cover 2, so the line says why only while one is left unspent.
    const why = !a.weekly ? creditsCopy.two.whyLot : freeRoom(a) ? creditsCopy.weekly.noMix : null;
    return { lead: lead(f.source === "paid" ? nextLot(a, f.units) : f.source), why, count: creditsCopy.two.count(creditCount(a, now)) };
  }
  return null;
}

/** SC-Cost C's last line, under a run that costs 2 and cannot start: the free count in its `N of M free` form, the real
 *  "reset at" only while a credit counts, the lots after it while one is held, and their expiry tails. */
export function creditShortStanding(a: LineAllowance, now: Date = new Date()): string {
  // Today's paid limit is shut with lots held (L6): say the limit, as the shipped line does.
  if (creditLineKind(a) === "limitFree") return creditCount(a, now);
  // With some of the week's credits left the count names no day, and here the day is what the reader waits for.
  if (a.weekly) return `${creditCount(a, now)}${freeRoom(a) && a.nextAt ? ` · ${creditsCopy.weekly.nextFree(a.nextAt)}` : ""}`;
  return `${creditsCopy.freeStanding(freeCount(a), a.limit, freeNext(a), ...lotsOf(a))}${expiringTail(a, now)}`;
}
