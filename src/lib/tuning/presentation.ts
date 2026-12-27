import type { deckTuningCopy } from "../copy/deck-tuning";
import { mentionsDate } from "./note-date";
import { escapeRegExp, fold } from "./quote-match";

/**
 * The text checks among the nine `suggestionRules`: the ones a string alone can fail. Pure.
 *
 * Each returns the RULE KEY it breaks, so a drop is named by the same text the model was
 * instructed with. The structural rules — `citation`, `colourIdentity`, `cutInDeck`, `onePair`,
 * `ownershipNotRanking` — are enforced by the schema and `validate.ts`, not here.
 */
export type RuleKey = keyof typeof deckTuningCopy.suggestionRules;

/** Nouns whose count needs a denominator: games, and cards. `34 lands against a target of 37`
 *  is a type line the deck holds and is left alone; `add 2 cards` is a count that must say of
 *  what — `2 of 99 cards`. */
const COUNTED = "(?:games?|times|matches|cards?)";

/** A numerator spelled as a word. `none` is zero; the rest stop at ten, as prose does. */
export const NUMBER_WORDS = "none|one|two|three|four|five|six|seven|eight|nine|ten";
const COUNT_WORDS = "two|three|four|five|six|seven|eight|nine|ten";

/**
 * A rationale may not name a bracket (`suggestionRules.noBracketClaim`): the APP flags a swap
 * that moves the bracket, through `slotDeck`, and the model is never shown a bracket figure to be
 * right about. The word itself in any case, and the bracket names that cannot be ordinary prose,
 * capitalized as names are, the Dec 14, 2026 names and the retired ones a model may still use.
 * `Core` is left out: "the Core of the deck" is a sentence. `Clash` is a name only when "of" does
 * not follow it: "Clash of Titans" is a card.
 */
const BRACKET_WORD = /\bbrackets?\b/i;
const BRACKET_NAME = /\b(?:Exhibition|Battlecruiser|Clash(?! of\b)|High-Power|Unlimited|Upgraded|Optimized|cEDH)\b/;

/**
 * Nor promise a result (`suggestionRules.noResultClaim`). The list is written down rather than
 * inferred, and deliberately narrow: a PREDICTION about games — a swap that "will win" or "would
 * lose" — and the comparative claims "win more", "lose less" and "stronger". A record already
 * logged ("won 1 of 5") is evidence, not a promise, and passes; so does ordinary prose about how
 * the deck plays ("a second way to win", "hard to beat"), which predicts nothing.
 */
const GAME_CLAIM = String.raw`\b(?:will|would|should|could)\s+(?:win|lose|beat)\b|\b(?:win|wins|winning)\s+more\b|\blose\s+less\b`;
const RESULT_CLAIM = new RegExp(String.raw`${GAME_CLAIM}|\bstronger\b`, "i");
/**
 * Suggested changes v2's narrowing on CUTS (Hugh, spec 2026-10-27 §6.2, Q9): on a cut, "stronger" nearly always compares
 * cards ("frees the slot for a stronger draw spell"), so it passes, as does "more focused" (which RESULT_CLAIM never
 * named). Every game-result prediction still fails.
 */
const RESULT_CLAIM_GAMES_ONLY = new RegExp(GAME_CLAIM, "i");
/**
 * With `ofDeck` (Suggested changes v2 and Proposed cuts), a prediction must be about games: "would lose a land" loses none, and "a win more
 * card" is what players call one. "Stronger" fails when it is the DECK that gets stronger and passes when it compares cards ("a stronger
 * draw spell", "the deck has stronger ramp"); on a v2 cut it passes throughout.
 */
const CARD_KIND = String.raw`(?!\s+(?:cards?|pieces?|effects?|spells?)\b)`;
const LOSES_GAMES = String.raw`lose\b(?!\s+(?:nothing|little|life|it|them|an?|the|its|your|their|that|this|some|any|\d+|one|two|three)\b(?![^.;,]*\b(?:games?|match(?:es)?)\b))`;
const OF_GAMES = String.raw`\b(?:will|would|should|could)\s+(?:win\b(?!\s+more\s+(?:cards?|pieces?|effects?|spells?)\b)|beat\b|${LOSES_GAMES})|\b(?:win|wins|winning)\s+more\b${CARD_KIND}|\blose\s+less\b`;
const OF_DECK = String.raw`\bstronger(?:(?:,|\s+and)\s+\w+)?\s+(?:deck|list)\b|\b(?:deck|list|you)\b(?!['’]s)[^.;,]*\bstronger\b(?=\s*(?:$|[.,;!?]|(?:with|without|and|overall|against|for|once|when|as|in|by|at|through|because|since|if|early|late|later|here|now|too|than (?:before|it was|now))\b))`;
const OF_GAMES_CLAIM = new RegExp(OF_GAMES, "i");
const OF_DECK_CLAIM = new RegExp(`${OF_GAMES}|${OF_DECK}`, "i");

/**
 * Something the player wrote that a suggestion may quote. A NOTE carries the date of its game,
 * and `suggestionRules.quotedNote` requires the date beside any quotation of it; the intent has
 * none.
 */
export type Quotable = { text: string; date: string | null };

type Range = { start: number; end: number };

/**
 * `quotable` is everything the player wrote: their game notes and their stated intent (and, for
 * a tuning run, this run's own notes). A quotation naming none of them, whole or in word-boundary
 * part, is a misquote, and a quoted note whose date is not in the same text breaks the rule too.
 *
 * Returns the REPAIRED text alongside the broken rules: a genuine part-quote wrapped in
 * quotation marks (the prompt allows citing "whole or a part" of the intent or this run's
 * notes — `tuning/prompt.ts`) is not a misquote, but Design's own format for a part is
 * UNQUOTED, never in quote marks (`suggestionRules.quotedNote`'s pinned tests). So a genuine
 * part found in quote marks is stripped to its bare form here rather than dropped; only a quote
 * that names no source at all — whole or part — is still flagged.
 *
 * A dated source (a game note) stays on the WHOLE path only — it is never partially matched,
 * because a game note's own quote must remain verbatim. EVERY check below — percentage, net,
 * denominator, bracket, result — runs on the REPAIRED text, since that is what the player
 * actually sees; a check against the original, still-quoted text could pass or fail on
 * characters a reader never sees at all.
 *
 * The repair is intentionally narrow: it only ever resolves ONE unambiguous partial quote per
 * gap between whole quotations, with no quote marks of its own inside it. Review found three
 * straight rounds of genuine bugs in a more general version that tried to disambiguate several
 * interacting or nested quotations at once (an undated partial also matching a dated note's
 * text, two adjacent partials merging into one unsupported span, an inner whole match splitting
 * a genuine outer partial into dangling halves) — correctly resolving every such interaction
 * needs something closer to a real parse than a regex can give. Rather than a fourth attempt at
 * that generality, anything more tangled than the single simple case fails CLOSED to the
 * original behavior (`quotedNote`, suggestion dropped): never corrupted, never silently
 * fabricated, just occasionally more conservative than it has to be.
 */
export function presentationFailures(
  text: string,
  quotable: readonly Quotable[],
  /** `allowStronger`: the v2 cut narrowing above. Absent for every other caller, whose rule is unchanged. */
  /** `cardText`: the suggested card's own rules text, whose card counts a reason may repeat. */
  /** `cardName`: its name, which may hold a word a rule bans ("Mana Clash"). `ofDeck`: Suggested changes v2 and Proposed cuts, where a count of
   *  cards needs its denominator, and "stronger" fails, only when the deck is what is counted or gets stronger. */
  claims: { allowStronger?: boolean; ofDeck?: boolean; cardText?: string | null; cardName?: string } = {},
): { broken: RuleKey[]; text: string; /** The count that stood without its denominator. */ count?: string } {
  const broken: RuleKey[] = [];

  // Every literal occurrence of every quotable's own full text, wrapped in any of the FOUR
  // opener/closer combinations (straight/curly, mixed either way — a same-style-only check let
  // a mixed-style fabrication through completely undetected). A candidate FULLY CONTAINED
  // inside another candidate's range is never checked on its own: one quotable's text can
  // coincidentally sit inside another's (`"keep lands"` inside `"I said \"keep lands\""`), and
  // that inner occurrence is not a quotation in its own right — only the MAXIMAL (outermost)
  // candidates are real whole quotations, each of which must still be sourced (a dated note's
  // date must be in the same text). Occurrences IDENTICAL in range (two undated sources sharing
  // the same words) are deduplicated. Two maximal candidates that OVERLAP without either
  // containing the other (both sources' literal text happening to overlap character-for-character
  // — pathological, but possible if a source itself contains a quote character) are rejected
  // outright rather than merged or resolved: a merged span would claim support no single source
  // actually supplied, and rejecting is the only answer that never persists corrupted text.
  //
  // A candidate that fails its date check is NOT rejected here — it may still be a genuine PART
  // of some other, undated source (the same words can be both a dated note's full text and a
  // fragment of the intent), and is left for the generic gap check below to decide on its own
  // merits as plain leftover text, rather than being promoted to a trusted whole range or
  // rejected outright on the spot.
  type Candidate = Range & { sourced: boolean; qText: string };
  const candidates: Candidate[] = [];
  for (const q of quotable) {
    const forms = [`"${q.text}"`, `“${q.text}”`, `"${q.text}”`, `“${q.text}"`];
    for (const quoted of forms) {
      let from = 0;
      let idx: number;
      while ((idx = text.indexOf(quoted, from)) !== -1) {
        from = idx + quoted.length;
        const sourced = quotable.some((s) => s.text === q.text && (s.date === null || mentionsDate(text, s.date)));
        candidates.push({ start: idx, end: idx + quoted.length, sourced, qText: q.text });
      }
    }
  }
  const strictlyContains = (a: Range, b: Range) => a.start <= b.start && a.end >= b.end && (a.start < b.start || a.end > b.end);
  const maximal = candidates.filter((c) => !candidates.some((o) => strictlyContains(o, c)));
  const overlapsAmbiguously = (a: Range, b: Range) =>
    a !== b && a.start < b.end && b.start < a.end && !strictlyContains(a, b) && !strictlyContains(b, a)
    && !(a.start === b.start && a.end === b.end);
  const ambiguous = maximal.filter((c) => maximal.some((o) => overlapsAmbiguously(c, o)));
  // An ambiguous overlap is rejected outright, immediately — never silently dropped. Dropping it
  // without a verdict let the generic span scan rediscover fragments of the SAME ambiguous
  // sources on its own (each individually a coincidental word-boundary match), accept them as
  // genuine partials, and corrupt the text by unquoting all of it.
  if (ambiguous.length > 0) {
    broken.push("quotedNote");
    return { broken, text };
  }

  const wholeRanges: (Range & { qText: string })[] = [];
  const seenWhole = new Set<string>();
  for (const c of maximal) {
    if (!c.sourced) continue;
    const key = `${c.start}:${c.end}`;
    if (seenWhole.has(key)) continue;
    seenWhole.add(key);
    wholeRanges.push({ start: c.start, end: c.end, qText: c.qText });
  }
  wholeRanges.sort((a, b) => a.start - b.start);

  // Every quote CHARACTER left over, scanned only in the GAPS between trusted whole ranges —
  // never across or through one, so a gap can never see a delimiter that belongs to a whole
  // quotation. A gap with no leftover quote marks is left untouched. A gap with leftover quote
  // marks is accepted as ONE repairable partial only when it holds EXACTLY two of them — an
  // opener immediately followed, later in the SAME gap, by a closer — with nothing else in
  // between. Any other shape (a lone unpaired mark, more than one pair, an embedded quote
  // character inside what would be the span) is too tangled to disambiguate safely and fails
  // closed to `quotedNote`, by design — see the function doc.
  const gaps: Range[] = [];
  let cursor = 0;
  for (const r of wholeRanges) {
    gaps.push({ start: cursor, end: r.start });
    cursor = r.end;
  }
  gaps.push({ start: cursor, end: text.length });

  const isOpener = (ch: string) => ch === "\"" || ch === "“";
  const isCloser = (ch: string) => ch === "\"" || ch === "”";

  const partial: (Range & { span: string | null })[] = [];
  for (const gap of gaps) {
    const segment = text.slice(gap.start, gap.end);
    const marks: number[] = [];
    for (let i = 0; i < segment.length; i += 1) {
      const ch = segment[i];
      if (ch === "\"" || ch === "“" || ch === "”") marks.push(i);
    }
    if (marks.length === 0) continue;
    if (marks.length !== 2 || !isOpener(segment[marks[0]]) || !isCloser(segment[marks[1]]) || marks[0] >= marks[1]) {
      broken.push("quotedNote");
      return { broken, text };
    }
    const span = segment.slice(marks[0] + 1, marks[1]).trim();
    // The card's own words, quoted, are a true quotation and keep their marks, unless the reason says the player wrote them.
    const attributed = PLAYER_SAID.test(text.slice(0, gap.start + marks[0]));
    if (!attributed && isGenuinePart(span.replace(/[.,]$/, ""), (claims.cardText ?? "").replace(/\s+/g, " "))) {
      partial.push({ start: gap.start + marks[0], end: gap.start + marks[1] + 1, span: null });
      continue;
    }
    const isPart = span.length > 0 && quotable.some((q) => q.date === null && isGenuinePart(span, q.text));
    if (!isPart) {
      broken.push("quotedNote");
      return { broken, text };
    }
    partial.push({ start: gap.start + marks[0], end: gap.start + marks[1] + 1, span });
  }

  // Build the REPAIRED text and, alongside it, every masked range IN THE REPAIRED TEXT'S OWN
  // coordinates: a whole quotation is copied through unchanged (still quoted, embedded quote
  // marks and all); a verified partial quote is replaced by its own span text — its OUTER marks
  // only are gone. Both lists are built in one left-to-right pass so a partial repair earlier in
  // the line correctly shifts the positions of everything after it.
  const masks = [
    ...wholeRanges.map((r) => ({ ...r, replacement: null as string | null })),
    ...partial.map((r) => ({ ...r, replacement: r.span })),
  ].sort((a, b) => a.start - b.start);
  let repaired = "";
  const maskedNew: Range[] = [];
  let pos = 0;
  for (const m of masks) {
    repaired += text.slice(pos, m.start);
    const replacementText = m.replacement ?? text.slice(m.start, m.end);
    const newStart = repaired.length;
    repaired += replacementText;
    maskedNew.push({ start: newStart, end: repaired.length });
    pos = m.end;
  }
  repaired += text.slice(pos);

  // A whole quotation's own sourcing can be invalidated by a repair ELSEWHERE in the line: a
  // dated note is sourced by its date appearing somewhere in the surrounding text, and stripping
  // a nearby partial's quote marks can change what sits next to that date (e.g. a quoted date
  // immediately followed by a year, `"Sep 6" 2025`, reads differently once unquoted,
  // `Sep 6, 2025`). Every whole range is RECHECKED against the repaired text; one that no longer
  // sources is rejected rather than kept on the strength of a check the player's own text no
  // longer passes.
  for (const r of wholeRanges) {
    const stillSourced = quotable.some((s) => s.text === r.qText && (s.date === null || mentionsDate(repaired, s.date)));
    if (!stillSourced) {
      broken.push("quotedNote");
      return { broken, text };
    }
  }

  // Everything below runs on the REPAIRED text — what the player actually sees — never the
  // original, still-quoted one.

  // A percentage in any spelling, and the proportion a "win rate" is.
  if (/%|\bper ?cent\b|\bwin[ -]?rate\b/i.test(repaired)) broken.push("noPercentage");

  // The word, or a SIGNED integer: `+2`, `-3`, `−1`. A hyphen between words is not a sign, and
  // Magic's own counter notation (`+1/+1`, `-1/-1`, `+2/+0`) is a card's words, not a figure.
  // A sign counts after anything but a word character or another sign — so `=-2`, `(+3` and a
  // line-leading `-1` are caught, while `two-mana` and a range like `1-2` are not.
  // So are "+2 power", a loyalty ability the card prints ("her +1"), and "net life".
  const loyalty = new Set([...(claims.cardText ?? "").matchAll(/(?:^|[\n/[]\s*)([+\-−]\d+)\]?:/g)].map((m) => m[1].replace("−", "-")));
  const signed = [...repaired.matchAll(/(?<![\w+\-−/])([+\-−]\d+)(?![\d/])(?!\s+(?:power|toughness)\b)/gi)];
  if (/\bnet\b(?!\s+life\b)/i.test(repaired) || signed.some((m) => !loyalty.has(m[1].replace("−", "-")))) broken.push("noNet");

  // A bracket/result claim is exempted only when the ENTIRE matched span is the player's own
  // words — fully inside a masked range — never when a claim merely OVERLAPS one: masking just
  // the single verified word "win" let the surrounding model words "will ... more" still form
  // the banned comparative claim undetected, because the word that made the regex match was
  // gone from the text being tested. Scanned at EVERY starting position, not only the
  // non-overlapping matches a single `matchAll` pass would find — two of this rule's own
  // alternatives can match overlapping spans ("will win" and "win more" over the same "win"),
  // and a plain global scan only ever sees whichever one starts first, silently hiding the
  // other.
  const fullyMasked = (start: number, end: number) => maskedNew.some((r) => r.start <= start && r.end >= end);
  const nameAt = claims.cardName ? [...repaired.matchAll(new RegExp(escapeRegExp(claims.cardName), "g"))].map((m) => ({ start: m.index, end: m.index + m[0].length })) : [];
  const named = (start: number, end: number) => fullyMasked(start, end) || nameAt.some((r) => r.start <= start && r.end >= end);
  if (hasUnmaskedMatch(repaired, BRACKET_WORD, named) || hasUnmaskedMatch(repaired, BRACKET_NAME, named)) {
    broken.push("noBracketClaim");
  }
  // A card that says "you win the game" may be said to do it.
  const ends = { win: /\byou win the game\b/i.test(claims.cardText ?? ""), lose: /\b(?:player|opponent|they|you) loses? the game\b/i.test(claims.cardText ?? "") };
  const printedResult = (start: number, end: number) => named(start, end)
    || (/^\s+the\s+game\b(?!\s+(?:with (?:it|this)\s+)?(?:in|for)\s+(?:most|many|every|all)\b)/i.test(repaired.slice(end)) && (/win$/i.test(repaired.slice(start, end)) ? ends.win : ends.lose));
  const resultClaim = claims.ofDeck ? (claims.allowStronger ? OF_GAMES_CLAIM : OF_DECK_CLAIM) : claims.allowStronger ? RESULT_CLAIM_GAMES_ONLY : RESULT_CLAIM;
  if (hasUnmaskedMatch(repaired, resultClaim, printedResult)) broken.push("noResultClaim");

  // A counted noun must be preceded by `N of M`. `3 of 5 games` passes; `3 games` does not.
  // The numerator may be a word (`none of the 9 games`, `one of 11 cards`) and the denominator
  // may be possessed (`4 of your 99 cards`): each still states what it is a share of.
  // A count spelled as a word needs its denominator too: `three games` is `3 games`. `one` and
  // `none` are left out of the counted side only, where they read as "a" and "no" far more often
  // than as counts ("the one card that", "none of it").
  // A month-first date puts its day or year straight in front of the next word (`Sep 6 game`,
  // `Dec 31, 2025 game`), which this scan would read as a count, so dates are blanked first.
  const scanned = repaired.replace(DATE_FORM, "DATE");
  const counted = new RegExp(`\\b(\\d+|${COUNT_WORDS})\\s+${COUNTED}\\b`, "gi");
  let count: string | undefined;
  const printed = printedCounts(claims.cardText);
  for (const m of scanned.matchAll(counted)) {
    // "Exiles the top two cards" states the card, not a share of the deck: Kratos, 2026-12-27, lost all four of its first cuts to this.
    const before = scanned.slice(0, m.index);
    const ofDeck = DECK_COUNT.test(before) || (IN_DECK.test(scanned.slice(m.index + m[0].length)) && !CARD_DOES.test(before));
    if (/cards?$/i.test(m[0]) && (claims.ofDeck || printed.has(countOf(m[1]))) && !ofDeck) continue;
    // "Attacks two times" counts no games; "lost three times" does.
    if (claims.ofDeck && /times$/i.test(m[0]) && !LOGGED.test(before)) continue;
    if (!new RegExp(`(?:\\d+|${NUMBER_WORDS})\\s+of\\s+(?:your\\s+|the\\s+)?$`, "i").test(before)) {
      broken.push("denominator");
      count = m[0];
      break;
    }
  }

  return { broken, text: repaired, ...(count === undefined ? {} : { count }) };
}

/** The clause counts the deck, not what the card does: "the deck holds two cards like it". */
const DECK_COUNT = /\b(?:(?:deck|list)\s+(?:\w+\s+)?(?:has|have|holds?|runs?|plays?|needs?|wants?|contains?)|you\s+(?:\w+\s+)?(?:run|hold|own))\b(?:(?!\b(?:and|so|but|it|this|that)\b)[^.;,])*$/i;
/** The same, with the deck named after the count: "two cards like it in the deck". */
const IN_DECK = /^(?:(?!\b(?:and|so|but)\b)[^.;,])*\bin\s+(?:the|your|this)\s+(?:deck|list|99)\b/i;
/** The count is what the card does: "exiles the top two cards in your deck". */
const CARD_DOES = /\b(?:draws?|exiles?|discards?|looks? at|mills?|reveals?|costs?|finds?|puts?)\s+(?:the\s+)?(?:top\s+|up to\s+)?$/i;
/** A verb a logged game is told with. */
const LOGGED = /\b(?:lost|lose|won|win|hurt|helped|worked|marked|paid off)\b[^.;,]*$/i;
/** Words that say the player wrote what is quoted next. */
const PLAYER_SAID = /\b(?:you\s+(?:\w+\s+)?(?:said|say|wrote|write|asked?|want(?:ed)?|noted?|describe[sd]?)|your\s+(?:\w+\s+)?(?:notes?|request|description|plan|words|intent|goal))\b[^.;]*$/i;

const countOf = (count: string): string => {
  const at = NUMBER_WORDS.split("|").indexOf(count.toLowerCase());
  return at < 0 ? count : String(at);
};

/** Each number of cards a rules text names ("draw two cards"), as digits. */
const printedCounts = (cardText: string | null | undefined): ReadonlySet<string> =>
  new Set([...(cardText ?? "").matchAll(new RegExp(`\\b(\\d+|${COUNT_WORDS})\\s+cards?\\b`, "gi"))].map((m) => countOf(m[1])));

/** A month-first date as a note is quoted: `Sep 6`, `September 6`, `Dec 31, 2025`. */
const DATE_FORM = /\b(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.? \d{1,2}(?:,? \d{4})?\b/g;

/** Whether `span` is found, as whole words, inside `source` — the direction a genuine
 *  part-quote must satisfy; the reverse (a span that merely contains the source, plus
 *  anything else) is not the same claim and must never pass here. */
function isGenuinePart(span: string, source: string): boolean {
  if (!/[A-Za-z]{2,}/.test(span)) return false;
  return new RegExp(`(?<![\\w'])${escapeRegExp(fold(span))}(?![\\w'])`).test(fold(source));
}

/** Whether `pattern` matches anywhere in `text` whose match span is NOT fully covered by
 *  `fullyMasked` — a claim entirely inside the player's own (quoted or repaired-partial) words
 *  is exempt; one that only partly overlaps is not. Checked at EVERY starting position (a
 *  sticky, position-by-position scan) rather than a single non-overlapping `matchAll` pass,
 *  since two of this rule's own alternatives can match overlapping spans of the same text and
 *  a plain scan only ever reports whichever one starts first. */
function hasUnmaskedMatch(text: string, pattern: RegExp, fullyMasked: (start: number, end: number) => boolean): boolean {
  const flags = pattern.flags.replace(/[gy]/g, "");
  const sticky = new RegExp(pattern.source, `${flags}y`);
  for (let i = 0; i < text.length; i += 1) {
    sticky.lastIndex = i;
    const m = sticky.exec(text);
    if (m && m[0].length > 0 && !fullyMasked(i, i + m[0].length)) return true;
  }
  return false;
}
