import { deckCutsCopy } from "../copy/deck-cuts";
import { packNameResolver, readCutsPack } from "../decks/cuts-pack-read";
import { readProposedCuts, type ProposedCutsInputs } from "../decks/cuts-read";
import type { Billed } from "../model/allowance";
import { callModel, type ModelErrorClass } from "../model/client";
import type { CutsPack } from "../tuning/cuts-evidence";
import { buildCutsPrompt } from "../tuning/cuts-prompt";
import { cutsResponseSchema, type CutsResponse } from "../tuning/cuts-schema";
import { validateCuts } from "../tuning/cuts-validate";
import { CUTS_MAX_TOKENS } from "../tuning/limits";
import type { ReadTextCard } from "./fits-read";
import { FITS_CUT_DEADLINE_MS, FITS_CUT_FLOOR_MS, FITS_CUT_INPUT_CEILING, FITS_READ_EFFORT } from "./fits-read-limits";
import { STUB_MODEL } from "./fits-read-stub";

/**
 * THE CARD A LISTED DECK GIVES UP (Hugh, 2026-12-28: Find a deck for it and Proposed cuts should choose alike). SERVER-ONLY.
 *
 * Proposed cuts' own evidence (`readCutsPack`), prompt (`buildCutsPrompt`) and checks (`validateCuts`), for a deck read as one card
 * over because the card is coming in: how the deck wins, the player's words, the focus, assembled combos and the cards held to be
 * revealed are kept as they are there. What differs: the model is the read's own (`FITS_READ_MODEL`), a basic land goes only where the
 * deck can spare it (`fits-read-basics.ts`), and there is no second look, whose cost a one-credit read of five decks cannot carry.
 *
 * Like Proposed cuts it asks for several (`cutsDrafted(1)`), strongest first, and takes the first that passes: naming one card alone
 * would leave no stand-in when the checks take it off.
 */

export type FitsCutAsk = { deckId: string; card: Pick<ReadTextCard, "name" | "typeLine" | "oracleText" | "mv">; spareBasics: readonly string[] };
/** `error` when the step failed, a deck too big to send among them; without it, a null cut means the deck holds no card that may go. */
export type FitsCut = { cut: string | null; error?: ModelErrorClass | "ungrounded"; billed?: Billed };

/** The cards the checks could keep as a cut: the rules of `validateCuts`, before the model is asked. Pure. */
export function cuttable(pack: CutsPack): CutsPack["cards"] {
  const kept = new Set([...pack.keyCardIds, ...pack.comboKept, ...(pack.wins?.kept ?? []), ...(pack.hitsKept ?? []), ...(pack.focus?.kept ?? [])]);
  return pack.cards.filter((c) => !kept.has(c.oracleId));
}

/** The strongest cut that passes the checks, one whose reason holds before one whose reason was withheld. Pure. */
export function chosenCut(reply: Pick<CutsResponse, "cuts">, pack: CutsPack): string | null {
  const { kept } = validateCuts({ reply, pack, resolveName: packNameResolver(pack) });
  return (kept.find((c) => c.reason !== deckCutsCopy.unchecked) ?? kept[0])?.oracleId ?? null;
}

/** What one deck's step sends, null when it holds no card that may go, or `tooBig` when its prompt is over the ceiling. Reads only; the eval shares it. */
export async function fitsCutPrompt(inputs: ProposedCutsInputs, card: FitsCutAsk["card"], env: NodeJS.ProcessEnv): Promise<{ pack: CutsPack; system: string; user: string } | "tooBig" | null> {
  const { pack } = await readCutsPack(inputs, env);
  if (cuttable(pack).length === 0) return null;
  const { system, user } = buildCutsPrompt(pack, { name: card.name, typeLine: card.typeLine, mv: card.mv ?? 0, text: card.oracleText });
  if (Math.ceil((system.length + user.length) / 3) > FITS_CUT_INPUT_CEILING) return "tooBig";
  return { pack, system, user };
}

/** One deck's cut. `left` is what remains of the run's time, read after this step's own reads. */
export async function readFitsCut(ask: FitsCutAsk & { userId: string; env: NodeJS.ProcessEnv; model: string; left: () => number }): Promise<FitsCut> {
  const { userId, env, model, left } = ask;
  const inputs = await readProposedCuts(ask.deckId, userId, env, { spareBasics: ask.spareBasics });
  // A deck deleted since the read picked it has no cut to look for.
  const step = inputs ? await fitsCutPrompt(inputs, ask.card, env) : null;
  if (step === null) return { cut: null };
  if (step === "tooBig") return { cut: null, error: "ungrounded" };
  // The stand-in cuts the first card that may go, a nonbasic before a basic, as the read's own stand-in calls no model.
  if (model === STUB_MODEL) {
    const may = cuttable(step.pack);
    return { cut: (may.find((c) => !/\bBasic\b/.test(c.typeLine)) ?? may[0]).oracleId };
  }
  const deadlineMs = Math.min(FITS_CUT_DEADLINE_MS, left());
  if (deadlineMs < FITS_CUT_FLOOR_MS) return { cut: null, error: "timeout" };
  const outcome = await callModel({
    model, system: step.system, user: step.user, maxTokens: CUTS_MAX_TOKENS, schema: cutsResponseSchema(step.pack.drafted), deadlineMs,
    effort: FITS_READ_EFFORT, retryFloorMs: FITS_CUT_FLOOR_MS,
  });
  const billed: Pick<FitsCut, "billed"> = outcome.usage ? { billed: { model, usage: outcome.usage, step: "cut", effort: FITS_READ_EFFORT } } : {};
  if (!outcome.ok) return { cut: null, error: outcome.errorClass, ...billed };
  const cut = chosenCut(outcome.value, step.pack);
  return cut === null ? { cut, error: "ungrounded", ...billed } : { cut, ...billed };
}
