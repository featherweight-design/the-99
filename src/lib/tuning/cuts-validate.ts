import { deckCutsCopy } from "../copy/deck-cuts";
import type { ChipContext } from "./cuts-count";
import { playerTextBody } from "../model/player-text";
import type { CutsPack, CutsPackCard } from "./cuts-evidence";
import type { CutCite, CutProposal, CutsResponse } from "./cuts-schema";
import { frontText } from "../cards/facet";
import { escapeRegExp } from "./quote-match";
import { NUMBER_WORDS, presentationFailures, type RuleKey } from "./presentation";
import { fitReason, type LookVerdict } from "./second-look";
import { mendReason, reportable } from "./v2/mend-reason";
import { sentencesOf } from "./v2/short-reason";

/**
 * What the model is NOT trusted about in a Proposed cuts reply. Pure and client-safe; the catalog
 * lookup is injected as `resolveName`. A cut is dropped, with a named reason and never repaired, only
 * when the CARD is not a valid cut (not a card, not in the deck, a Key card, a piece of an assembled combo, a repeat). A cut is the
 * player's call even when no option is ideal, so a claim the facts do not support does not drop the
 * cut: the unverifiable claim goes, the cites that held stay, and a cut left with none of its own
 * words is handed to the second look for a true reason, and is not shown without one (`cutsToShow`; Hugh, 2026-12-27).
 * Survivors are kept in the model's order up to the cuts the run asked for (`pack.drafted`); beyond it is `tooMany`.
 */
export type CutDropRule =
  | "cardExists" | "notInDeck" | "keyCard" | "planCard" | "comboPiece" | "focusCard" | "duplicate" | "tooMany" | "citeMismatch" | "secondLook" | "noReason"
  | Extract<RuleKey, "noBracketClaim" | "noResultClaim" | "quotedNote">;

export type CutDrop = { position: number; rule: CutDropRule; name?: string; cite?: CutCite["kind"] };

/**
 * A cut kept without something the model said of it: `cite` names the kind of cite that failed and
 * `failed` the cite itself, as the model wrote it; `rule` the text rule that did. The reason stays, less what failed, when it can stand without it.
 */
export type CutSoftened = { position: number; name: string; rule: "citeMismatch" | "secondLook" | Extract<CutDropRule, "noBracketClaim" | "noResultClaim" | "quotedNote">; cite?: CutCite["kind"]; failed?: CutCite; /** A sentence a text rule took out (`reportable`). */ said?: string };

export type ValidatedCut = { oracleId: string; name: string; reason: string; cites: CutCite[]; position: number };

export type CutsReport = {
  askedCount: number; survivedCount: number; keptCount: number;
  /** The cuts the deck NEEDED from the run (up to MAX_CUTS_PER_RUN). Before prompt v5 a run named exactly this many. */
  over: number;
  /** The most cuts the run SHOWS (`cutsNamed`); the model is asked for two more (`cutsDrafted`). Absent on a run from before v5, which named `over`. */
  named?: number;
  drops: CutDrop[];
  /** Cuts kept with their reason or a cite removed. Absent on a run from before cuts were kept this way. */
  softened?: CutSoftened[];
  /** Cuts whose reason the second look corrected, or wrote where it was withheld, before they were saved. Absent when none were. */
  reworded?: number;
  /** The figures the chips quote, as they stood when the validator checked the cites. Stored with the
   *  run so a cut made from the result does not change the evidence of the lines still open. */
  chips?: ChipContext;
};

type TextRule = Extract<RuleKey, "noBracketClaim" | "noResultClaim" | "quotedNote">;
const TEXT_RULES: ReadonlySet<string> = new Set(["noBracketClaim", "noResultClaim", "quotedNote"]);

/** The pack marks tapped LANDS; a rock or a creature says it of itself in its own text (Fire Diamond's true reason was withheld, 2026-12-27), and
 *  a land that fetches brings in a tapped one (Evolving Wilds). */
function entersItselfTapped(card: CutsPackCard): boolean {
  if (/\bland\b/i.test(card.typeLine) && /\bonto the battlefield tapped\b/i.test(card.text ?? "")) return true;
  const names = [card.name.split(" // ")[0], card.name.split(", ")[0]].map(escapeRegExp);
  return new RegExp(String.raw`\b(?:this \w+|${names.join("|")}) enters(?: the battlefield)? tapped\b`, "i").test(frontText(card.text ?? ""));
}

/** Whether a cite states a figure that is true for THIS card and this deck. */
export function citeHolds(cite: CutCite, card: CutsPackCard, pack: CutsPack): boolean {
  switch (cite.kind) {
    case "inclusion": return typeof card.inclusion === "object" && card.inclusion.pct === cite.pct;
    case "offList": return card.inclusion === "offList";
    case "role": {
      const fact = pack.roles.find((r) => r.role === cite.role);
      return !!fact && fact.have === cite.have && fact.target === cite.target && card.roles.includes(fact.role);
    }
    case "curve": return !!card.curve && card.curve.cmc === cite.cmc && card.curve.have === cite.have;
    case "flag": return (card.flags ?? []).includes(cite.flag);
    case "intent": return pack.intent !== null;
    // "none" is a claim about the deck's combos, so it needs the combo read to have succeeded. The
    // membership is read before the prompt's lists are capped, so it holds for a deck at the cap too.
    case "combo":
      return cite.state === "none"
        ? !!pack.plan?.comboPieces && card.comboState === undefined
        : card.comboState === cite.state;
    case "cost": return card.mv === cite.mv;
    case "tapped": return card.entersTapped !== undefined || entersItselfTapped(card);
    case "colour": return !!card.needs?.includes(cite.colour) && pack.plan?.colourNeeds.find((n) => n.colour === cite.colour)?.cards === cite.cards;
  }
}

/** The counts that are true of a card whatever the model said: its cost, its curve slot and its first role with a target. */
function ownCounts(card: CutsPackCard, pack: CutsPack): CutCite[] {
  const out: CutCite[] = [{ kind: "cost", mv: card.mv }];
  if (card.curve) out.push({ kind: "curve", cmc: card.curve.cmc, have: card.curve.have });
  const fact = pack.roles.find((r) => card.roles.includes(r.role));
  if (fact) out.push({ kind: "role", role: fact.role, have: fact.have, target: fact.target });
  return out;
}

/** The words that would restate a cite of each kind, so a reason without them can lose the cite and stand. */
const CITE_WORDS: Record<CutCite["kind"], RegExp> = {
  inclusion: /%|\b(?:percent|popular\w*|(?:un)?common\w*|inclusion|average|typical|lists?|decks|play(?:s|ed|ers?)|runs? it|staple|rare(?:ly)?|few|includ\w*|hardly|nobody|no one|anyone|most|many|skip\w*|fringe|niche|seldom)\b/i,
  offList: /\b(?:popular\w*|(?:un)?common\w*|inclusion|average|typical|lists?|decks|play(?:s|ed|ers?)|runs? it|staple|rare(?:ly)?|few|includ\w*|hardly|nobody|no one|anyone|most|many|skip\w*|fringe|niche|seldom)\b/i,
  role: /\b(?:target|too many|plenty|enough|over|surplus|extra|above|more than|crowded|already|redundant|full)\b/i,
  curve: /\b(?:curve|slots?|crowded|drops?|too many|plenty|over|above|average|more than|mana value)\b/i,
  flag: /\b(?:game changers?|land denial|extra turns?|combos?|two-card)\b/i,
  intent: /\b(?:you (?:said|want\w*|asked|wrote|describe\w*)|your (?:plan|goal|description|note|words|aim|strategy))\b/i,
  combo: /\b(?:combos?|pieces?|infinite|loops?|assembled|short)\b/i,
  cost: /\b(?:mana|costs?|cheap\w*|expensive|pric\w+|slow\w*|efficien\w+|inefficient)\b/i,
  tapped: /\b(?:tapped|slow\w*|tempo|turn)\b/i,
  colour: /\b(?:colou?r\w*|white|blue|black|red|green|pips?|fix\w*|cast)\b/i,
};
const NUMBERS = NUMBER_WORDS.split("|");

/** Whether the reason says what the cite does: its kind's own words, or a figure it carries. */
function restates(cite: CutCite, reason: string): boolean {
  if (CITE_WORDS[cite.kind].test(reason)) return true;
  if (cite.kind === "role" && new RegExp(String.raw`\b${escapeRegExp(cite.role)}s?\b`, "i").test(reason)) return true;
  const figures = Object.values(cite).filter((v): v is number => typeof v === "number");
  return figures.some((n) => new RegExp(String.raw`\b(?:${n}${NUMBERS[n] ? `|${NUMBERS[n]}` : ""})\b`, "i").test(reason));
}

/** The reason less any sentence that breaks a text rule, or null when it cannot stand without it. Counts and signs are not held to a rule here. */
function worded(reason: string, card: CutsPackCard, pack: CutsPack): { text: string; rule?: TextRule; removed: string[] } | { text: null; rule: TextRule; removed: string[] } {
  const quotable = pack.intent ? [{ text: playerTextBody(pack.intent.raw), date: null }] : [];
  const check = (t: string) => presentationFailures(t, quotable, { ofDeck: true, cardText: card.text, cardName: card.name });
  const ruleOf = (t: string) => check(t).broken.find((r): r is TextRule => TEXT_RULES.has(r));
  const rule = ruleOf(reason);
  if (rule === undefined) return { text: check(reason).text, removed: [] };
  const mended = mendReason(reason, (t) => ruleOf(t) !== undefined);
  return mended === null ? { text: null, rule, removed: sentencesOf(reason).filter((t) => ruleOf(t) !== undefined) } : { text: check(mended.reason).text, rule, removed: mended.removed };
}

type Soft = Omit<CutSoftened, "position" | "name">;
type Survivor = ValidatedCut & { at: number; soft?: Soft };

export function validateCuts(args: {
  reply: Pick<CutsResponse, "cuts">;
  pack: CutsPack;
  resolveName: (name: string) => { oracleId: string } | null;
}): { kept: ValidatedCut[]; dropped: CutDrop[]; report: CutsReport; replyAt: ReadonlyMap<string, number> } {
  const { reply, pack, resolveName } = args;
  const inDeck = new Map(pack.cards.map((c) => [c.oracleId, c]));
  const keyIds = new Set(pack.keyCardIds);
  const seen = new Set<string>();
  const survivors: Survivor[] = [];
  const dropped: CutDrop[] = [];

  reply.cuts.forEach((cut, position) => {
    const fail = check(cut);
    if ("rule" in fail) dropped.push({ position, name: cut.name, ...fail });
    else {
      seen.add(fail.oracleId);
      survivors.push({ ...fail, position: survivors.length, at: position });
    }
  });

  const kept: ValidatedCut[] = survivors.slice(0, pack.drafted).map(({ at: _at, soft: _soft, ...cut }) => cut);
  for (const extra of survivors.slice(pack.drafted)) dropped.push({ position: extra.at, rule: "tooMany", name: extra.name });
  const softened: CutSoftened[] = survivors.slice(0, pack.drafted).flatMap((s) => s.soft ? [{ position: s.at, name: s.name, ...s.soft }] : []);

  return {
    kept,
    dropped,
    // Where each kept cut stood in the reply, which is how the report numbers its lines.
    replyAt: new Map(survivors.map((s) => [s.oracleId, s.at])),
    report: { askedCount: reply.cuts.length, survivedCount: survivors.length, keptCount: kept.length, over: pack.ask, named: pack.named, drops: dropped, ...(softened.length > 0 ? { softened } : {}) },
  };

  function check(cut: CutProposal): Omit<Survivor, "position" | "at"> | { rule: CutDropRule } {
    const resolved = resolveName(cut.name);
    if (!resolved) return { rule: "cardExists" };
    const card = inDeck.get(resolved.oracleId);
    if (!card) return { rule: "notInDeck" };
    if (keyIds.has(card.oracleId)) return { rule: "keyCard" };
    if (pack.wins?.kept.includes(card.oracleId) || pack.hitsKept?.includes(card.oracleId) || pack.returnsKept?.includes(card.oracleId)) return { rule: "planCard" };
    if (pack.comboKept.includes(card.oracleId)) return { rule: "comboPiece" };
    if (pack.focus?.kept.includes(card.oracleId)) return { rule: "focusCard" };
    if (seen.has(card.oracleId)) return { rule: "duplicate" };
    // The card is a valid cut. What the model SAID about it is checked next, and a claim the facts do not
    // support is removed rather than costing the player the cut.
    const holding = cut.cites.filter((c) => citeHolds(c, card, pack));
    const failedCite = cut.cites.find((c) => !citeHolds(c, card, pack));
    const { text, rule: textFail, removed } = worded(cut.reason, card, pack);
    if (!failedCite && !textFail) return { oracleId: card.oracleId, name: card.name, reason: text ?? cut.reason, cites: cut.cites };
    const said = removed.map((t) => reportable(t, [pack.intent?.raw])).find((t) => t !== null);
    // The words go with a claim that failed only when they repeat it, or when nothing else holds them up (Hugh's Kratos run, 2026-12-27: one
    // wrong side fact hid a true reason).
    const stands = text !== null && (!failedCite || (holding.length > 0 && !cut.cites.some((c) => !holding.includes(c) && restates(c, text))));
    return {
      oracleId: card.oracleId, name: card.name, reason: stands ? text : deckCutsCopy.unchecked,
      cites: holding.length > 0 ? holding : ownCounts(card, pack),
      soft: failedCite ? { rule: "citeMismatch", cite: failedCite.kind, failed: failedCite } : { rule: textFail!, ...(said ? { said } : {}) },
    };
  }
}

/** The kept cuts as the second look reads them: one whose own reason was withheld is judged on the card alone, and given a true one. */
export const cutsToLookAt = (kept: readonly ValidatedCut[]): { oracleId: string; reason: string | null }[] =>
  kept.map((c) => ({ oracleId: c.oracleId, reason: c.reason === deckCutsCopy.unchecked ? null : c.reason }));

/**
 * The checked cuts after the second look (`second-look.ts`). Pure.
 *
 * A flagged cut goes, however few are left: a shorter list is better than a cut that works against the deck (Hugh, 2026-12-27).
 * A wrong reason, or a withheld one, is replaced by the look's own, and withheld when that breaks a rule.
 */
export function withSecondLook(
  checked: ReturnType<typeof validateCuts>, verdictOf: (cut: ValidatedCut) => LookVerdict | undefined, pack: CutsPack,
): ReturnType<typeof validateCuts> {
  const dropped = [...checked.dropped];
  const softened = [...(checked.report.softened ?? [])];
  let reworded = 0;
  const kept = checked.kept.flatMap((cut) => {
    const verdict = verdictOf(cut);
    const at = checked.replyAt.get(cut.oracleId) ?? cut.position;
    const withheld = cut.reason === deckCutsCopy.unchecked;
    if (!verdict) return [cut];
    if (verdict.fix === "drop") {
      dropped.push({ position: at, rule: "secondLook", name: cut.name });
      return [];
    }
    const reason = fitReason(verdict.reason, deckCutsCopy.reasonMaxLength);
    if (reason !== null) {
      const card = pack.cards.find((c) => c.oracleId === cut.oracleId);
      const text = card ? worded(reason, card, pack).text : null;
      if (text !== null) {
        reworded += 1;
        return [{ ...cut, reason: text }];
      }
    }
    if (!withheld) softened.push({ position: at, name: cut.name, rule: "secondLook" });
    return [{ ...cut, reason: deckCutsCopy.unchecked }];
  }).map((cut, position) => ({ ...cut, position }));
  return {
    kept, dropped, replyAt: checked.replyAt,
    report: {
      ...checked.report, keptCount: kept.length, drops: dropped,
      ...(softened.length > 0 ? { softened } : {}), ...(reworded > 0 ? { reworded } : {}),
    },
  };
}

/** The cuts a player is shown, last of the checks: only those with a reason that holds, and no more than the run names. Pure. */
export function cutsToShow(checked: ReturnType<typeof validateCuts>, pack: CutsPack): ReturnType<typeof validateCuts> {
  const dropped = [...checked.dropped];
  const drop = (cut: ValidatedCut, rule: CutDropRule) => dropped.push({ position: checked.replyAt.get(cut.oracleId) ?? cut.position, rule, name: cut.name });
  const reasoned = checked.kept.filter((cut) => cut.reason !== deckCutsCopy.unchecked || !drop(cut, "noReason"));
  for (const extra of reasoned.slice(pack.named)) drop(extra, "tooMany");
  const kept = reasoned.slice(0, pack.named).map((cut, position) => ({ ...cut, position }));
  return { kept, dropped, replyAt: checked.replyAt, report: { ...checked.report, keptCount: kept.length, drops: dropped } };
}
