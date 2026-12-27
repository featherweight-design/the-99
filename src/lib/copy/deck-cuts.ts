// Proposed cuts, the model tier's copy. ONE exported object so it can go to /copy-review as a block.
// Everything here is a PLACEHOLDER owed to /copy-review. US English, no em dashes.
// The `panel` block is the Tuning hub R2 canvas's `cuts` block (design/design_handoff_the99_tuning_hub),
// carried as drawn with the engineering additions marked below.

import { numberWord } from "./deck-analysis";
import { bodyWords } from "./number-words";
import type { PickState } from "../tuning/pick-n";

/** "sixth": the shortfall slot's ordinal, spelled up to twelfth and a numeral past it. */
const ORDINAL_WORDS = [
  "zeroth", "first", "second", "third", "fourth", "fifth", "sixth",
  "seventh", "eighth", "ninth", "tenth", "eleventh", "twelfth",
] as const;
export function ordinalWord(n: number): string {
  if (Number.isInteger(n) && n >= 1 && n < ORDINAL_WORDS.length) return ORDINAL_WORDS[n];
  const rem100 = n % 100;
  const suffix = rem100 >= 11 && rem100 <= 13 ? "th" : ({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[n % 10] ?? "th";
  return `${n}${suffix}`;
}
const cap = (w: string) => w.charAt(0).toUpperCase() + w.slice(1);

export const deckCutsCopy = {
  /** The rules the model is told and the validator holds it to: one text, so the two cannot drift. */
  rules: {
    onlyListed: "Cut only cards in the list below, spelled as the list spells them.",
    noKeyCards: "Never cut a Key card.",
    citeFigures: "Every reason must cite a fact you were given. Add one cites entry for each fact the reason uses.",
    citeExact: "A cited figure must equal the figure given for that card or that deck. A figure that differs is discarded.",
    noBracketClaim: "No reason may name a bracket.",
    noResultClaim: "No reason may promise a result: not that a cut will win, lose, or make the deck stronger.",
    quotedNote: "A quoted part of the player's intent must be byte-identical to the intent as shown, in quotation marks.",
    noInvention: "Describe a card only as its type line and text say. Do not invent an ability, a combo or a figure you were not given.",
    noOwnershipRanking: "Ownership and price may not affect which cards you cut or their order.",
  },
  prompt: {
    task: (over: number) =>
      `You propose cuts for a Magic: The Gathering Commander deck that is ${over} ${over === 1 ? "card" : "cards"} over 100.`,
    /** `named` the cuts to propose, `needed` the cuts the deck needs from this run (prompt v5: more are named than needed, and the player chooses; v13 adds stand-ins for what the checks take off). */
    count: (named: number, needed: number, over: number) =>
      `Propose exactly ${named} ${named === 1 ? "cut" : "cuts"}. Propose fewer only if the deck genuinely has fewer defensible cuts.${named > needed ? ` The deck needs ${needed} ${needed === 1 ? "cut" : "cuts"}; name ${named - needed} more than that, so the player chooses which ${needed} to cut. List them strongest case first.` : ""}${over > needed ? ` The deck is ${over} over, more than one answer holds: name the ${needed} that should come out first, and the player will run this again for the rest.` : ""}`,
    cites: "Cite with one of ten kinds: combo (state: assembled or oneShort as the card's own line says, or none for a card whose line names no combo; the read covers only the indexed bounded combos, so none is a statement about those and not about the deck's synergy), cost (the card's mana value), tapped (a card of any type whose own text says it enters tapped), colour (the color, and how many cards need it), inclusion (the card's percent), offList, role (role, have, target), curve (cmc, have), flag, intent.",
    /** The same line when the plan could not be read: combo and colour figures are not in the call, so they cannot be cited. */
    citesNoPlan: "Cite with one of eight kinds: cost (the card's mana value), tapped (a card of any type whose own text says it enters tapped), inclusion (the card's percent), offList, role (role, have, target), curve (cmc, have), flag, intent.",
    /** How a cut is chosen, in order. Hugh's ruling of 2026-10-10: the deck's plan first, then the card's quality against its alternatives; role counts are context. */
    order: (hasPlan: boolean, combosKept: boolean, wins: { written: boolean; said: boolean } = { written: false, said: false }) => [
      "Choose cuts in this order.",
      `1. Find the deck's plan: ${wins.said ? "what the player's description says about how the deck plays, when it says anything, then " : ""}${wins.written ? "every part of \"How this deck wins\", then " : ""}${hasPlan ? "the combos it assembles or is one card short of, and the engine the commander's text asks for" : "the engine the cards' own text builds toward"}. Cut first the cards that serve no part of that plan or work against it: a card that gives up permanents the plan needs, a card whose payoff the deck cannot trigger, a theme card with no enabler, a color the deck barely uses.`,
      "2. Then, among cards that do the same job, cut the least efficient: more mana for the same effect, sorcery speed where an instant would do, a land or mana source that enters tapped when others do not, ramp that is slow.",
      "3. Role counts, curve and EDHREC inclusion are context, not reasons. Lead every reason with the plan or the efficiency fact. Never give \"not on the commander's EDHREC list\", a role surplus or a crowded curve slot as the main reason, and never cut a card for a count alone; such a figure may stand only as a second cite. Do not protect a card because it is new to the deck.",
      ...(!hasPlan ? [] : combosKept
        ? ["A piece of an assembled combo is the plan: never cut it. A cut of one is discarded."]
        : ["A piece of an assembled combo is the plan: cut one only when the player's words ask for fewer combos, or when nothing else can go."]),
    ].join("\n"),
    /** On a deck whose Overview says how it wins. */
    keepPlan: (names: readonly string[]) => `Never cut these cards, which carry how the deck wins: ${names.join("; ")}. A cut of one is discarded.`,
    /** On a deck whose commander hits for a revealed card's mana value. */
    keepHits: (names: readonly string[]) => `Never cut these cards, which the deck holds to be revealed for their mana value: ${names.join("; ")}. A cut of one is discarded.`,
    /** The strategies the player picked for the deck, on a deck with a focus. `kept` when a cut of a card that carries one is discarded. */
    focus: (kept: boolean) => `The player picked the strategies named under "The player's focus", and the cards that carry them are marked on their own lines. ${kept
      ? "Never cut a marked card. A cut of one is discarded."
      : "Prefer to cut a card that is not marked: cut a marked one only when it does its job worse than the other marked cards, and say how."}`,
    reasonLength: "Write each reason in one plain line, 200 characters at most.",
  },
  /** Marks a cut with no reason that holds: the chips under it are the figures that did. Never saved since prompt v13 (`cutsToShow`); a run from before may still hold it. */
  unchecked: "We couldn\u2019t check the reasoning for this one, only the figures below.",
  /** Refusals from the run action. The in-flight, allowance and locked refusals reuse the Suggested
   *  changes copy, which says the same thing in the same words. */
  run: {
    refused: "We couldn\u2019t read that deck.",
    notOver: "This deck isn\u2019t over 100 cards, so there is nothing to cut. No credit is used.",
    tooBig: "This deck is too large for Proposed cuts to read. No credit is used.",
  },
  /** Plain words for what the facts had to go without. */
  missing: {
    inclusion: "No EDHREC list was available, so cards carry no inclusion figure.",
    roleTargets: "Role targets are the defaults, not measured for this commander.",
    curve: "No average curve was available.",
  },
  flags: {
    gameChanger: "Game Changer",
    massLandDenial: "mass land denial",
    extraTurn: "extra turn",
    combo: "combo piece",
  },
  reasonMaxLength: 200,
  panel: {
    heading: "Proposed cuts",
    /** 8.6: the chip on the count box; the credit price sits on the offer. */
    chip: "free count",
    counting: "Counting your cards.",
    /** Over-99 lead's bold half comes from `overCopy`; these are the sentences after it. */
    lead: "Below is what we counted. Name the cuts to see which cards.",
    /** The over lead, against the deck's own body: 99, or 98 with a partner. */
    overLead: (overCountWord: string, bodySize: number) => `${overCountWord} over the ${bodyWords(bodySize)}.`,
    leadBare: "Below is what we counted.",
    leadNamed: (cutCount: number) => `${cap(numberWord(cutCount))} ${cutCount === 1 ? "card" : "cards"} named. Cut writes to the list straight away.`,
    /** The lead's clause for the cards that went to the Maybeboard, counted apart from the cuts; empty when none did. */
    leadSent: (sent: number) => (sent > 0 ? `, ${numberWord(sent)} sent` : ""),
    leadPart: (cut: number, kept: number, named: number, open: number, sentClause = "") =>
      `${cap(numberWord(cut))} cut, ${numberWord(kept)} kept${sentClause}. ${cap(numberWord(named))} ${named === 1 ? "was" : "were"} named, so ${numberWord(open)} ${open === 1 ? "is" : "are"} left open.`,
    facts: {
      head: "What we counted",
      read: (cardCount: number, commander: string, decks: number | null, bracket: number | null) =>
        `from ${cardCount} cards${decks === null ? "" : ` · EDHREC for ${commander}, ${decks.toLocaleString("en-US")} decks`}${bracket === null ? "" : ` · bracket ${bracket}, as declared`} · free`,
      dividerResult: "The count",
      dividerPart: "The count, as the list is now",
      none: "Nothing runs long: no role, slot or flag is over.",
    },
    sources: { role: "role", curve: "curve", bracket: "bracket", edhrec: "edhrec" },
    // A role-overage row opens the cards it counts (small items 11, item 1). Copy-reviewed.
    seeCardsChevron: "›",
    seeCardsAria: (label: string, cardCount: number) => `${label}, ${cardCount}. See the cards we counted.`,
    cut: "Cut",
    keep: "Keep",
    cutDone: "cut",
    kept: "kept",
    undo: "Undo",
    showAgain: "Show it again",
    suggestion: "Suggestion",
    neverCut: (commander: string, lockedCount: number, keyCardCount: number) =>
      `Never named: ${commander}${lockedCount > 0 ? `, the ${lockedCount} ${lockedCount === 1 ? "card" : "cards"} you locked` : ""}${keyCardCount > 0 ? `${lockedCount > 0 ? " and" : ", and"} the ${keyCardCount} Key ${keyCardCount === 1 ? "card" : "cards"}` : ""}.`,
    done: {
      // The count only when cuts were made from a result: a deck that reached the line some other way
      // (trimmed elsewhere while the tool was open) did not cut anything here (Hugh, 2026-10-15).
      head: (body: number, cut: number) => (cut > 0 ? `Back to ${body} / ${body}. You cut ${cut}.` : `Back to ${body} / ${body}.`),
      body: "The deck isn\u2019t over any more, so Proposed cuts closes here.",
    },
    deeper: {
      offerTitle: (cutCount: number) => `Name the ${numberWord(cutCount)} ${cutCount === 1 ? "cut" : "cuts"}`,
      offerLead: (cutCount: number) =>
        `Naming the cuts picks ${numberWord(cutCount)} ${cutCount === 1 ? "card" : "cards"} to cut, each with a reason. It reads the deck\u2019s combos, your commander\u2019s text, each card\u2019s cost and colors, the count below and your description.`,
      offerLeadThin: "EDHREC has no list for this commander to count against, so naming the cuts uses the deck\u2019s combos, your commander\u2019s text, each card\u2019s cost and colors, roles, curve, bracket and your description.",
      action: "Name the cuts",
      credit: "1 credit",
      actionAria: "Name the cuts. Uses 1 credit.",
      actionAriaSpent: "Name the cuts. No credits left.",
      pending: "Naming the cuts\u2026",
      pendingLead: (cutCount: number) => `Naming ${numberWord(cutCount)} ${cutCount === 1 ? "cut" : "cuts"} from the count below. You can keep editing the deck while it reads.`,
      pendingRead: "reading the count and your description",
      resultHead: (cutCount: number) => `${cap(numberWord(cutCount))} to cut`,
      resultRead: "named by Proposed cuts \u00b7 read the count below and your description",
      /** After a capped run: how many are still over once these are dealt with. Placeholder owed to /copy-review. */
      resultMore: (cutCount: number) => `${cap(numberWord(cutCount))} more ${cutCount === 1 ? "is" : "are"} still over. Cut these, then name the cuts again for the rest.`,
      resultFoot: (named: number, asked: number) => `${named} of ${asked} named \u00b7 each figure checked against the count`,
      /** A run that named more than the deck needs (small items R1b, the `Cuts-Alternatives` board): the
       *  player chooses which to cut. Placeholders owed to /copy-review. */
      pick: {
        head: (named: number) => `${cap(numberWord(named))} to choose from`,
        lead: (named: number, needed: number) => `${cap(numberWord(named))} named; cut any ${numberWord(needed)}. Cut writes to the list straight away.`,
        foot: (named: number, needed: number) => `${named} named for ${needed} ${needed === 1 ? "cut" : "cuts"} \u00b7 each figure checked against the count`,
        /** Enough cut, or more: the bold half of the lead. */
        cutHead: (cut: number) => `${cap(numberWord(cut))} cut.`,
        enoughLead: (bodySize: number, others: number) =>
          `Back at ${bodySize}. The other ${numberWord(others)} ${others === 1 ? "stays" : "stay"} here, so you can Undo one and cut another instead.`,
        /** More cut than the deck needed: the deck is under its body, said as the count says over. Not on the board (kept at /copy-review). */
        pastLead: (under: number, bodySize: number) => `${cap(numberWord(under))} under the ${bodyWords(bodySize)}.`,
        doneFoot: (cut: number, needed: number, others: number) => `${cut > needed ? `${cut} cut` : `${cut} of ${needed} cut`}${others > 0 ? ` \u00b7 ${others} more named` : ""}`,
      },
      shortRow: (cutNumber: number) => `A ${ordinalWord(cutNumber)} wasn\u2019t named`,
      shortWhy: "it cited a figure the count doesn\u2019t have \u00b7 left out, not replaced",
      refused: "The run didn\u2019t name a cut it could back with a count, so nothing is shown. Your credit is back.",
      refusedFoot: "your list is untouched \u00b7 the count below stands",
      failedTag: "Didn\u2019t finish",
      failedHeading: "The run didn\u2019t finish",
      failedBody: "No answer came back in time, so no card was named. Your credit is back.",
      retry: "Try again",
      untouched: "your list is untouched",
    },
    allLocked: (commander: string) =>
      `Every card but ${commander} is locked or key to how the deck wins, so naming the cuts has nothing it may name.`,
    failed: { tag: "Couldn\u2019t count", heading: "We couldn\u2019t count this deck\u2019s cards", body: "The card catalog didn\u2019t answer. It is usually back within a minute." },
    refusals: {
      cutGone: "That card is no longer in the deck, so nothing was cut.",
      cutLocked: "That card is locked, so it wasn’t cut.",
      moved: "The deck has changed since that cut, so it couldn’t be put back.",
      stale: "The deck has changed since these cuts were named, so nothing was cut. Name the cuts again for the list as it is now.",
      generic: "We couldn\u2019t do that. Nothing changed.",
    },
    announce: {
      started: "Naming the cuts.",
      ready: (cutCount: number) => `${numberWord(cutCount)} ${cutCount === 1 ? "cut" : "cuts"} named.`,
      refused: "The run named nothing. Your credit is back.",
      failed: "The run didn\u2019t finish. Your credit is back.",
      cut: (name: string) => `Cut ${name}.`,
      sent: (name: string) => `Sent ${name} to the Maybeboard.`,
      undone: (name: string) => `Put ${name} back.`,
      kept: "Kept.",
      restored: "Shown again.",
    },
  },
} as const;

export type CutsRuleKey = keyof typeof deckCutsCopy.rules;

/**
 * What a Look deeper result says, over its pick state (`pickState`): the result block's head, the
 * lead's bold half (null keeps the count's own over line) and the sentences after it, and the foot
 * before its credits tail. `asked` is the shipped foot's denominator. A run that named no more than
 * the deck needed (`exact`) reads as it shipped.
 */
export function cutsPickWords(s: PickState, ctx: { bodySize: number; asked: number; sent?: number }): { head: string; headline: string | null; lead: string; foot: string } {
  const p = deckCutsCopy.panel;
  const d = p.deeper;
  const sent = ctx.sent ?? 0;
  const part = () => p.leadPart(s.chosen - sent, s.answered - s.chosen, s.named, s.open, p.leadSent(sent));
  switch (s.phase) {
    case "exact":
      return { head: d.resultHead(s.named), headline: null, lead: s.answered > 0 ? part() : p.leadNamed(s.named), foot: d.resultFoot(s.named, ctx.asked) };
    case "open":
      return { head: d.pick.head(s.named), headline: null, lead: d.pick.lead(s.named, s.needed), foot: d.pick.foot(s.named, s.needed) };
    case "choosing":
      return { head: d.pick.head(s.named), headline: null, lead: part(), foot: d.pick.foot(s.named, s.needed) };
    case "enough":
    case "past":
      return {
        head: d.pick.head(s.named),
        headline: d.pick.cutHead(s.chosen),
        lead: s.phase === "enough" ? d.pick.enoughLead(ctx.bodySize, s.others) : d.pick.pastLead(s.past, ctx.bodySize),
        foot: d.pick.doneFoot(s.chosen, s.needed, s.others),
      };
  }
}
