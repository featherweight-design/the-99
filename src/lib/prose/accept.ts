// The contract a generated commander sentence has to satisfy before it is stored, from
// design/design_handoff_the99_commander_explained/PROSE-one-string-two-surfaces.md §3-§5.
//
// One string serves two columns: a 640px section that holds ~160 characters in two lines,
// and a ~183px home card that holds ~58. No single length reconciles them, so the second
// rule is a position rather than a length — the claim has to land inside the first 55
// characters, and the home card shows the first two lines of the same sentence rather than
// a shorter one.
//
// A string that fails any check is NOT STORED. Truncation was the alternative and it is
// worse in every direction: it produces a sentence nobody wrote, silently, and permanently,
// because the stored string is what review sees. A missing paragraph is visible to the
// review queue as a missing paragraph; a truncated one looks like a paragraph.

export const OK_MIN = 110;
export const OK_MAX = 160;
export const HARD_MAX = 190;
export const CLAIM_BY = 55;

/** The index is a distribution, so the hedge is the honest verb. A proxy for the
    confident-assertion failure mode, not a guarantee against one.
 *
 *  "tending" is here because the model reaches for it and the word is the same hedge:
 *  rejecting "decks focus on value, tending to flood the board" costs a whole generation
 *  to buy back a sentence that was never confident in the first place. */
const HEDGES = /\b(tend|tends|tending|usually|mostly|often|typically)\b/i;

/** Periods that belong to a name rather than to a sentence: an honorific, or a letter
    standing alone inside an initialism. `Cmdr`, and `No` only before a number (it is an ordinary word that can end a sentence), are the abbreviations the 50 catalog commanders whose names carry a
    period still needed (Scryfall `is:commander name:/\./`, 2026-11-09): "Black Waltz No. 3" was rejected as two sentences. */
const NAME_PERIOD = /\b(?:Mr|Mrs|Ms|Dr|St|Sgt|Capt|Lt|Cmdr)\.|\bNo\.(?=\s*\d)|\b[A-Z]\./g;

/** Which check a string failed. One per string: the first failure ends the run. */
export type ProseRejection = "length" | "sentences" | "front-loading" | "hedge" | "spelling" | "unsupported";

/** British spellings the model reaches for (36 of 3,735 stored sentences, 2026-12-22). The app writes American English. */
const BRITISH = /\b(?:colour|favour|honour|armour|flavour|behaviour|neighbour|vigour|rumour|defence|offence|artefact|centre|travell)\w*|\b(?:maxim|optim|util|organ|special|capital|stabil|priorit)is(?:e|ed|es|er|ers|ing|ation|ations)\b/i;

/** What a sentence is written from (`proseBasis`): the themes of the decks, or only the card's own text. */
export type SentenceBasis = "themes" | "card";

/**
 * The failing check, or null when the string satisfies the contract.
 *
 * The reason is carried out rather than collapsed to a boolean because a run that rejects
 * most of what it generates is a fixable run only if the log says which rule did the
 * rejecting, and most of them are fixed by different changes to the prompt.
 *
 * `basis` "card" asks for no hedge: a sentence about what the card itself does is not about a distribution. `subject` is
 * taken out before the spelling check, since a card's name is spelled as printed. "unsupported" is never answered here:
 * it is the second read's (`check.ts`).
 */
export function checkProse(s: string, basis: SentenceBasis = "themes", subject = ""): ProseRejection | null {
  const t = s.trim();
  if (t.length < OK_MIN || t.length > HARD_MAX) return "length";

  // Exactly one sentence: a second one in this slot would be half-clamped on the card.
  // A period inside a commander's name is not a sentence end, and the subject of every
  // one of these strings is a commander, so a title ("Mr. Orfeo, the Boulder") or an
  // initialism would otherwise reject every sentence written about that commander.
  const sentences = t
    .replace(NAME_PERIOD, (m) => m.slice(0, -1))
    .split(/[.!?](?:\s|$)/)
    .filter((p) => p.trim().length > 0);
  if (sentences.length !== 1) return "sentences";

  // Front-loading. A comma-free sentence passes only if it is short end to end, which
  // in practice means it fails the floor above — the branch exists so a 115-character
  // sentence whose only break is an em dash at 50 is not rejected.
  const firstBreak = t.search(/[,;—]/);
  const claimEnd = firstBreak === -1 ? t.length - 1 : firstBreak;
  if (claimEnd > CLAIM_BY) return "front-loading";

  if (BRITISH.test(subject ? t.replaceAll(subject, "") : t)) return "spelling";
  return basis === "card" || HEDGES.test(t) ? null : "hedge";
}

export function acceptProse(s: string): boolean {
  return checkProse(s) === null;
}
