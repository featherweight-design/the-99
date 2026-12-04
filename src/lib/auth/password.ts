// The new-password rules Q1 (sign-up) and K5 (choose a new password) share, without the estimator (Small items 11, live
// password strength R1c). This module is cheap and imported statically; the estimator in `strength-estimator.ts` is the
// heavy one and is only ever reached through a dynamic `import()` (pinned by `strength-lazy.test.ts`).

/** Clerk's minimum length. The length guide's words and every length check read this one constant. */
export const MIN_PASSWORD = 8;
/** Clerk's maximum length (it counts bytes at 72, bcrypt's limit). The too-long line names this one constant. */
export const MAX_PASSWORD = 72;

/** The shortest local part of an email that counts as "in the password": a 3-letter name would match too many words. */
const EMAIL_NAME_MIN = 4;

/**
 * Whether the password holds the email: the whole address, or its name (the part before the `@`) of 4 or more characters,
 * any case. Our own check before Clerk is asked, since Clerk takes such a password.
 */
export function holdsEmail(pw: string, email: string): boolean {
  const mail = email.trim().toLowerCase();
  if (!mail) return false;
  const word = pw.toLowerCase();
  if (word.includes(mail)) return true;
  const name = mail.split("@")[0] ?? "";
  return name.length >= EMAIL_NAME_MIN && word.includes(name);
}

/** The meter's reading: `short` draws no word (under 8, or not scored yet); the rest draw Weak, Good or Strong. */
export type Strength = "short" | "weak" | "good" | "strong";

export type StrengthGuides = {
  /** 8 or more characters. */
  length: boolean;
  /** A number or symbol. A space is neither, so a passphrase of words leaves this open (drawn S frame). */
  numberOrSymbol: boolean;
  /** Not a common word, name or date. Only the estimator can tick it. */
  common: boolean;
};

export type StrengthReading = {
  strength: Strength;
  /** The estimator found no common word, name or date: the same as `guides.common`. */
  commonOk: boolean;
  guides: StrengthGuides;
};

const segmenter = typeof Intl !== "undefined" && "Segmenter" in Intl ? new Intl.Segmenter(undefined, { granularity: "grapheme" }) : null;

/**
 * The password's length as a player counts it: grapheme clusters (what reads as one character, so a ZWJ family emoji is 1),
 * or code points where `Intl.Segmenter` is missing. Both the length guide and the submit gate on Q1 and K5 read this, so
 * the guide never ticks for a password the gate would stop. Clerk counts on its server and does not document how; a
 * grapheme count is never more than the code-point, UTF-16 or byte count, so it is the strictest reading and errs short:
 * anything that clears 8 here clears 8 under any of Clerk's possible counts.
 */
export function passwordLength(pw: string): number {
  if (!segmenter) return [...pw].length;
  let n = 0;
  for (const _ of segmenter.segment(pw)) n++;
  return n;
}

export const hasNumberOrSymbol = (pw: string): boolean => /[^\p{L}\p{M}\s]/u.test(pw);

/**
 * The reading before the estimator has loaded, or when it failed (READINESS clarification 2): length and number-or-symbol
 * tick live, the meter shows no word, the third guide stays open. It errs weak; Clerk still judges on the press.
 */
export function unscored(pw: string): StrengthReading {
  return {
    strength: "short",
    commonOk: false,
    guides: { length: passwordLength(pw) >= MIN_PASSWORD, numberOrSymbol: hasNumberOrSymbol(pw), common: false },
  };
}
