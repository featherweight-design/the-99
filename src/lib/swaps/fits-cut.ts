import { deckCutsCopy } from "../copy/deck-cuts";
import { packNameResolver, readCutsPack } from "../decks/cuts-pack-read";
import { readProposedCuts, type ProposedCutsInputs } from "../decks/cuts-read";
import type { Billed } from "../model/allowance";
import { callModel, type ModelErrorClass } from "../model/client";
import type { CutsPack } from "../tuning/cuts-evidence";
import { buildCutsPrompt, type IncomingCard } from "../tuning/cuts-prompt";
import { rankCuts } from "../tuning/cuts-ranking";
import { cutsResponseSchema } from "../tuning/cuts-schema";
import { cutsToLookAt, cutsToShow, validateCuts, withSecondLook } from "../tuning/cuts-validate";
import { CUTS_MAX_TOKENS, CUTS_MODEL, TUNING_EFFORT, TUNING_RETRY_FLOOR_MS } from "../tuning/limits";
import { retryable } from "../tuning/retry";
import { LOOK_EFFORT, LOOK_MODEL, LOOK_REPLY_TOKENS, LOOK_TIMEOUT_MS, lookSchema, lookVerdictOf, lookVerdicts, prepareLook } from "../tuning/second-look";
import { readLookCards } from "../tuning/second-look-read";
import type { CutStep } from "./cut-steps";
import { FITS_CUT_DEADLINE_MS, FITS_CUT_IN_FULL, FITS_CUT_INPUT_CEILING } from "./fits-read-limits";

/**
 * THE CARD THE PICKED DECK GIVES UP (Hugh, 2026-12-28: Find a deck for it and Proposed cuts should choose alike). SERVER-ONLY.
 *
 * Proposed cuts' own evidence (`readCutsPack`), prompt (`buildCutsPrompt`), model, checks (`validateCuts`) and second look, for a deck
 * read as one card over because the card is coming in. What differs, to hold one cut near five cents:
 *   - it asks for one card and a spare for what the checks take off, where a press of Proposed cuts names several;
 *   - only the likeliest cuts by the counted facts are sent with their text (`FITS_CUT_IN_FULL`), the rest with their type and cost;
 *   - a basic land goes only where the deck can spare it (`fits-read-basics.ts`).
 */

export type FitsCutFound = { oracleId: string; reason: string };
/** `cut` null: none was found, and `error` says why. Everything asked is billed either way. */
export type FitsCut = { cut: FitsCutFound | null; error?: ModelErrorClass | "ungrounded" | "tooBig" | "noneMayGo"; billed: Billed[] };

/** Less of the deadline left than this and the second look is not made: it could not answer. */
const LOOK_FLOOR_MS = 5_000;

/** The cards the checks could keep as a cut: the rules of `validateCuts`, before the model is asked. Pure. */
export function cuttable(pack: CutsPack): CutsPack["cards"] {
  const kept = new Set([...pack.keyCardIds, ...pack.comboKept, ...(pack.wins?.kept ?? []), ...(pack.hitsKept ?? []), ...(pack.prizedKept ?? []), ...(pack.focus?.kept ?? [])]);
  return pack.cards.filter((c) => !kept.has(c.oracleId));
}

/** What the cut sends: null when the deck holds no card that may go, `tooBig` when its prompt is over the ceiling. Reads only; the eval shares it. */
export async function fitsCutPrompt(inputs: ProposedCutsInputs, card: IncomingCard, env: NodeJS.ProcessEnv): Promise<{ pack: CutsPack; system: string; user: string } | "tooBig" | null> {
  const { pack: whole } = await readCutsPack(inputs, env);
  const pack = { ...whole, named: 1, drafted: 2 };
  const may = new Set(cuttable(pack).map((c) => c.oracleId));
  if (may.size === 0) return null;
  const inFull = new Set(rankCuts(inputs.facts).candidates.filter((c) => may.has(c.oracleId)).slice(0, FITS_CUT_IN_FULL).map((c) => c.oracleId));
  // A deck whose facts rank nothing is read whole.
  const sent = inFull.size === 0 ? pack : { ...pack, cards: pack.cards.map((c) => (inFull.has(c.oracleId) ? c : { ...c, brief: true as const })) };
  const { system, user } = buildCutsPrompt(sent, card);
  if (Math.ceil((system.length + user.length) / 3) > FITS_CUT_INPUT_CEILING) return "tooBig";
  return { pack, system, user };
}

/** The card coming in, with the id the second look reads its text by. */
export type SwapCard = IncomingCard & { oracleId: string };

/** The deck's cut. A throw is the caller's to settle, with what `billed` holds by then. */
export async function readFitsCut(ask: {
  deckId: string; userId: string; env: NodeJS.ProcessEnv; card: SwapCard; spareBasics: readonly string[];
  /** Filled as each call answers, so a throw between two calls still bills the first. */
  billed?: Billed[];
  /** Told as each step begins. Never waited on. */
  onStep?: (step: CutStep) => void;
}): Promise<FitsCut> {
  const { userId, env, billed = [], onStep } = ask;
  const startedAt = Date.now();
  const left = () => FITS_CUT_DEADLINE_MS - (Date.now() - startedAt);
  const inputs = await readProposedCuts(ask.deckId, userId, env, { spareBasics: ask.spareBasics });
  const step = inputs ? await fitsCutPrompt(inputs, ask.card, env) : null;
  if (!inputs || step === null) return { cut: null, error: "noneMayGo", billed };
  if (step === "tooBig") return { cut: null, error: "tooBig", billed };
  const { pack, system, user } = step;

  onStep?.("weighing");
  // As Proposed cuts asks (`runProposedCuts`): once more, when no card survived the checks and the time and the cost allow it.
  let checked: ReturnType<typeof validateCuts>;
  for (let attempt = 1; ; attempt++) {
    const outcome = await callModel({
      model: CUTS_MODEL, system, user, maxTokens: CUTS_MAX_TOKENS, schema: cutsResponseSchema(pack.drafted), deadlineMs: left(),
      effort: TUNING_EFFORT, retryFloorMs: attempt === 1 ? TUNING_RETRY_FLOOR_MS : FITS_CUT_DEADLINE_MS,
    });
    if (outcome.usage) billed.push({ model: CUTS_MODEL, usage: outcome.usage, step: attempt === 1 ? "cut" : "cut_retry", effort: TUNING_EFFORT });
    if (!outcome.ok) return { cut: null, error: outcome.errorClass, billed };
    checked = validateCuts({ reply: outcome.value, pack, resolveName: packNameResolver(pack) });
    if (checked.kept.length > 0 || attempt === 2) break;
    if (!retryable(billed, checked.dropped, Date.now() - startedAt, { feature: "proposed_cuts", lockedRule: "keyCard", deadlineMs: FITS_CUT_DEADLINE_MS })) break;
  }

  // The second look, before anything shows. When it fails, the checked cuts stand, less any whose reason was withheld.
  // It is shown the card coming in as one of the deck's, so a reason that measures the cut against it is checked too.
  const { head } = inputs;
  const look = await prepareLook({
    read: readLookCards, commanderIds: [head.commanderOracleId, head.partnerOracleId].filter((id): id is string => id !== null), deck: [...pack.cards, ask.card],
    request: null, intent: pack.intent?.raw ?? null, wins: pack.wins?.plan, adds: [], cuts: cutsToLookAt(checked.kept), reasonMax: deckCutsCopy.reasonMaxLength,
  });
  const lookMs = Math.min(LOOK_TIMEOUT_MS, left());
  if (look && lookMs >= LOOK_FLOOR_MS) {
    onStep?.("checking");
    const outcome = await callModel({
      model: LOOK_MODEL, system: look.system, user: look.user, maxTokens: LOOK_REPLY_TOKENS, schema: lookSchema, deadlineMs: lookMs,
      effort: LOOK_EFFORT, retryFloorMs: LOOK_TIMEOUT_MS,
    });
    if (outcome.usage) billed.push({ model: LOOK_MODEL, usage: outcome.usage, step: "look", effort: LOOK_EFFORT });
    if (outcome.ok) {
      const verdicts = lookVerdicts(outcome.value, "out");
      checked = withSecondLook(checked, (cut) => lookVerdictOf(verdicts, look.facts.get(cut.oracleId)?.name ?? cut.name), pack);
    }
  }
  const [cut] = cutsToShow(checked, pack).kept;
  return cut ? { cut: { oracleId: cut.oracleId, reason: cut.reason }, billed } : { cut: null, error: "ungrounded", billed };
}

/** The stand-in cut every non-production read uses (`fits-read-stub.ts`): the first card that may go, a nonbasic before a basic. Calls no model. */
export async function stubFitsCut(ask: { deckId: string; userId: string; env: NodeJS.ProcessEnv; card: IncomingCard; spareBasics: readonly string[] }): Promise<FitsCut> {
  const inputs = await readProposedCuts(ask.deckId, ask.userId, ask.env, { spareBasics: ask.spareBasics });
  const step = inputs ? await fitsCutPrompt(inputs, ask.card, ask.env) : null;
  if (step === null || step === "tooBig") return { cut: null, error: "noneMayGo", billed: [] };
  const may = cuttable(step.pack);
  const card = may.find((c) => !/\bBasic\b/.test(c.typeLine)) ?? may[0];
  return { cut: { oracleId: card.oracleId, reason: `The stand-in read: ${card.name} is the first card that may go.` }, billed: [] };
}
