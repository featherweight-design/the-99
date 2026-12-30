import { CURVE_MAX } from "../decks/stats";
import { deckCutsCopy } from "../copy/deck-cuts";
import { PLAYER_TEXT_SYSTEM_RULE } from "../model/player-text";
import { rulesText } from "./card-facts";
import { comboLine } from "./combo-line";
import { AMERICAN_LINE } from "./prompt";
import { ABILITY_LINE, AGAIN_LINE, keptPlanNames, PLAN_LINE, planBlock, GUARD_LINE, RIVAL_CARDS_LINE, RIVALS_LINE, SWEEP_LINE, UNCAST_LINE, WANTS_LINE, WINS_LINE } from "./plan-line";
import type { CutsPack, CutsPackCard } from "./cuts-evidence";

/**
 * Its own version, apart from Suggested changes' `PROMPT_VERSION`. 4 (2026-10-12, model tiering): no
 * wording change; the model moved to Sonnet 5.5, so a deck with a run stored at 3 reopens the gate.
 * 5 (2026-10-27, small items R1b): a run names three more cuts than the deck needs, and the player chooses.
 * 6 (2026-10-31): a card's combo state comes from every combo the deck holds, not only the capped
 * lists, and a capped list no longer forbids `none`: a card whose line names no combo is in none.
 * 7 (2026-12-24): a cut of a piece of an assembled combo is discarded, not only discouraged (`protectedCombo`, the rule
 * Suggested changes v2 shares), and a two-faced card's text lists both faces.
 * No bump for the focus (2026-12-25): a deck with none reads byte for byte as before, and one with a focus reopens the gate
 * through its fingerprint (`cutsFingerprint`).
 * 8 (2026-12-24): no wording change; the named cuts are read once more against their cards' real text (`second-look.ts`).
 * 9 (2026-12-25): the deck's plan is what the player says it is and how its Overview says it wins (`plan-line.ts`), and a cut of a card
 * that plan names is discarded.
 * 10 (2026-12-25): no wording change; the second look faults a cut whose reason missed what the card gives the commander or the plan.
 * 11 (2026-12-26): no wording change; the second look reads the plan's cards by their text.
 * 12 (2026-12-27): told to write American English, and the evidence spells it so: a reason read "Colourless 2-mana rock".
 * 13 (2026-12-27): "enters tapped" may be said of any card whose text says it, not only a land, and a card that hits every creature
 * is read against the deck's own payoffs before it is called a sweeper. The run writes what pays the deck off, and the cards that feed it,
 * before it names a cut. Two stand-ins are asked for beyond the cuts shown, and the second look writes the reason of a cut whose own did
 * not hold, so none is shown without one.
 * 14 (2026-12-27): the run names the weakest card of each crowded job before it cuts, counts what protects the commander as part of the
 * plan, judges a card that punishes opponents by what opponents run, and reads a card for what it does when it is revealed, not only cast.
 * 15 (2026-12-27): no wording change; the first step moved to Sonnet 5.6 (`CUTS_MODEL`), so a deck with a run stored at 14 reopens the gate.
 * 16 (2026-12-29): a card is judged by what it does with the deck's own cards in hand, in play and in the graveyard (`AGAIN_LINE`), and close abilities are kept apart (`ABILITY_LINE`), here and in the second look. Low-cost spells that do something significant are held (`prizedSpells`).
 * 17 (2026-12-30): no wording change; the second look sets each comparison a reason makes beside both cards' text. A sweeper was cut for killing the
 * deck's own creatures next to one that kills them too, and for a printed cost its own text brings down.
 */
export const CUTS_PROMPT_VERSION = 17;

/** The last curve bucket holds that mana value and above, so it reads `7+`; a cite still uses 7. */
const bucket = (cmc: number) => (cmc >= CURVE_MAX ? `${cmc}+` : `${cmc}`);
const flagLabel = (f: keyof typeof deckCutsCopy.flags) => deckCutsCopy.flags[f];

function cardLine(c: CutsPackCard): string {
  const parts = [c.quantity > 1 ? `${c.name} x${c.quantity}` : c.name, `${c.typeLine}, mv ${c.mv}`];
  if (c.brief) {
    if (c.comboState) parts.push(c.comboState === "assembled" ? "piece of an assembled combo" : "piece of a combo one card short");
    return `- ${parts.join(" | ")}`;
  }
  const text = rulesText(c.text);
  if (text) parts.push(`text: ${text}`);
  parts.push(`roles: ${c.roles.length > 0 ? c.roles.join(", ") : "none"}`);
  if (c.inclusion === "offList") parts.push("not on the commander's EDHREC list");
  else if (c.inclusion) parts.push(`inclusion ${c.inclusion.pct}`);
  if (c.curve) parts.push(`curve: cmc ${bucket(c.curve.cmc)} have ${c.curve.have}, average ${c.curve.average}`);
  if (c.comboState) parts.push(c.comboState === "assembled" ? "piece of an assembled combo" : "piece of a combo one card short");
  if (c.entersTapped) parts.push(c.entersTapped === "always" ? "enters tapped" : "enters tapped unless a condition is met");
  if (c.needs) parts.push(`needs ${c.needs.join("")}`);
  if (c.focus) parts.push(`carries the focus: ${c.focus.join(", ")}`);
  if (c.flags) parts.push(`flags: ${c.flags.map(flagLabel).join(", ")}`);
  return `- ${parts.join(" | ")}`;
}

export const BRIEF_LINE =
  "Some cards below are given with their type and cost only, to keep the list short. Read them as part of the deck. Cut one only when you are certain what it does and it is clearly weaker than every card given with its text; its only cites are cost and intent.";

/** The card a deck is making room for (Find a deck for it). Catalog data: no player can type it. */
export type IncomingCard = { name: string; typeLine: string; mv: number; text: string };

export const INCOMING_LINE =
  "The deck is one over because a card is coming into it, named under \"Coming in\", and the cut makes room for that card. Judge the deck as it plays with that card in it, and never name that card as a cut. A card here that does the same job as the one coming in, and does it worse, is a strong cut. A card that the one coming in feeds, or that feeds it, is on plan.";

/**
 * The pack as the two messages a cuts run sends. No ownership, no price, no ranking, no score. `incoming` is the card a swap makes
 * room for; without one the messages are Proposed cuts' own, byte for byte.
 */
export function buildCutsPrompt(pack: CutsPack, incoming?: IncomingCard): { system: string; user: string } {
  const { prompt, rules } = deckCutsCopy;
  const system = [
    prompt.task(pack.over),
    prompt.count(pack.drafted, pack.ask, pack.over),
    ...(incoming ? [INCOMING_LINE] : []),
    ...(pack.cards.some((c) => c.brief) ? [BRIEF_LINE] : []),
    prompt.order(pack.plan !== null, pack.comboKept.length > 0, { written: !!pack.wins, said: !!pack.intent }),
    WANTS_LINE,
    RIVAL_CARDS_LINE,
    GUARD_LINE,
    RIVALS_LINE,
    UNCAST_LINE,
    AGAIN_LINE,
    ABILITY_LINE,
    ...(pack.prizedKept ? [prompt.keepPrized(pack.cards.filter((c) => pack.prizedKept!.includes(c.oracleId)).map((c) => c.name))] : []),
    ...(pack.hitsKept ? [prompt.keepHits(pack.cards.filter((c) => pack.hitsKept!.includes(c.oracleId)).map((c) => c.name))] : []),
    SWEEP_LINE,
    ...(pack.wins ? [WINS_LINE, ...(pack.wins.kept.length > 0 ? [prompt.keepPlan(keptPlanNames(pack.wins.plan, pack.wins.kept))] : [])] : []),
    ...(pack.intent ? [PLAN_LINE] : []),
    ...(pack.focus ? [prompt.focus(pack.focus.kept.length > 0)] : []),
    pack.plan !== null ? prompt.cites : prompt.citesNoPlan,
    prompt.reasonLength,
    AMERICAN_LINE,
    ...Object.values(rules).map((r) => `- ${r}`),
    PLAYER_TEXT_SYSTEM_RULE,
  ].join("\n");

  const lines = [`Commander: ${pack.commander}`, `Cards over 100: ${pack.over}`];
  if (incoming) lines.push(`Coming in: ${[incoming.name, `${incoming.typeLine}, mv ${incoming.mv}`, ...(rulesText(incoming.text) ? [`text: ${rulesText(incoming.text)}`] : [])].join(" | ")}`);
  if (pack.support) {
    lines.push(`EDHREC list: ${pack.support.listed} cards${pack.support.deckCount === null ? "" : `, from ${pack.support.deckCount} decks`}. Inclusion is the percent of those decks running the card.`);
  }
  for (const m of pack.missing) lines.push(deckCutsCopy.missing[m]);
  const plan = pack.plan;
  if (plan) {
    lines.push("", "The deck's plan.");
    if (plan.commanderText.length > 0) lines.push("Commander text:", ...plan.commanderText.map((t) => `- ${t}`));
    if (plan.combos === null || plan.comboPieces === null) lines.push("The combo read failed, so no combos are listed and no combo cite can be checked: never cite combo.");
    else {
      lines.push(plan.combos.length > 0 ? "Combos the deck assembles:" : "The deck assembles no infinite or game-ending combo that the read found. It checks only indexed Spellbook combos of 2 to 6 cards without template-gated steps, so it does not show the deck has none (combos one card short are listed separately), and it says nothing about the deck's other synergies.");
      lines.push(...plan.combos.map(comboLine));
    }
    if (plan.combos !== null && plan.comboPieces !== null && (plan.combos.length > 0 || (plan.nearCombos?.length ?? 0) > 0)) lines.push("These combo lists may name only the leading combos. Each card's own line says whether it is a piece of a combo, listed here or not.");
    if (plan.nearCombos !== null && plan.nearCombos.length > 0) {
      lines.push("Combos one card short:", ...plan.nearCombos.map((n) => `- has ${n.have}, lacks ${n.missing} -> ${n.produces.join(", ")}`));
    }
    if (plan.colourNeeds.length > 0) {
      lines.push(`Nonland cards by the color their cost needs: ${plan.colourNeeds.map((n) => `${n.colour} ${n.cards}`).join(", ")}.`);
    }
    if (plan.basics.length > 0) lines.push(`Basic lands: ${plan.basics.map((b) => `${b.type} ${b.count}`).join(", ")}.`);
  }
  lines.push("", "Context only, never a reason alone. Roles, have of target:", ...pack.roles.map((r) => `- ${r.role}: ${r.have} of ${r.target}`));
  if (pack.curve) lines.push("", "Curve by mana value, this deck against the commander's average:", ...pack.curve.map((b) => `- cmc ${bucket(b.cmc)}: have ${b.have}, average ${b.average}`));
  if (pack.brackets.length > 0) {
    lines.push("", "Bracket flags in the deck:", ...pack.brackets.map((b) => `- ${flagLabel(b.flag)}: ${b.cards.join(", ")}`));
  }
  lines.push("", pack.keyCards.length > 0 ? `Key cards, never to be cut: ${pack.keyCards.join(", ")}.` : "No Key cards.");
  if (pack.wins) lines.push("", ...planBlock(pack.wins.plan));
  if (pack.focus) lines.push("", `The player's focus: ${pack.focus.names.join(" and ")}.`);
  lines.push("", pack.intent ? pack.intent.block : "What the deck is for: no stated intent.");
  lines.push("", "Cards you may cut, in alphabetical order:", ...pack.cards.map(cardLine));
  return { system, user: lines.join("\n") };
}
