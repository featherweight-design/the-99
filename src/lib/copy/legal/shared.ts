// The text of /privacy and /terms is data: sections of blocks, drawn by `LegalPage` (launch epic B1). Every number the text
// states is built from the constant the code uses (see `facts.test.ts`), so a changed limit changes the page.
// Voice: prose-pass D, no jokes. US English, no em dashes. Hugh's draft: boards/b1-privacy-terms-draft-2026-10-18.md.

/** One paragraph, or a bulleted list. A `lead` is the bold run-in label before the text. `{email}` draws the support address as a mailto link. */
export type LegalBlock =
  | { kind: "p"; text: string; lead?: string }
  | { kind: "list"; items: readonly { text: string; lead?: string }[] }
  /** A box that carries the section: its own line in the display face, then marked items (AI policy). */
  | { kind: "stand"; line: string; items: readonly { text: string; lead: string }[] };

export type LegalSection = { id: string; title: string; blocks: readonly LegalBlock[] };

export type LegalDoc = {
  title: string;
  /** The effective date, written out; a change to the terms moves it. */
  updated: string;
  intro: readonly LegalBlock[];
  sections: readonly LegalSection[];
};

export const EMAIL_TOKEN = "{email}";
/** Where the text draws the AI icon itself, on /ai. */
export const AI_TOKEN = "{ai}";

/** The Terms' day while The 99 is invite-only. A terms change moves it and owes a What's new note in About. */
export const LEGAL_UPDATED = "December 27, 2026";
/** The privacy page's own day: the unsaved cards kept on the device. */
export const PRIVACY_UPDATED = "December 31, 2026";

/** The Terms' day once anyone can make an account (`openTerms`): set it to the day the switch goes on. */
export const OPEN_TERMS_UPDATED = "January 28, 2027";

export const ENTITY = "Featherweight Design, LLC";

export const legalCopy = {
  privacyTitle: "Privacy",
  termsTitle: "Terms",
  lastUpdated: (date: string) => `Last updated ${date}`,
  onThisPage: "On this page",
  signIn: "Sign in",
  homeLabel: "The 99, home",
  links: "Legal",
  /** The AI icon drawn in a sentence, for a screen reader. */
  aiMark: "the AI icon",
} as const;
