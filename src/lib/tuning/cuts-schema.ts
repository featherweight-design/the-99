import { z } from "zod";

import { deckCutsCopy } from "../copy/deck-cuts";
import { ROLE_ORDER } from "../decks/mix";
import { fitText } from "./v2/short-reason";

/**
 * The shape a Proposed cuts reply must have, handed to the client as the structured-output format.
 * SHAPE ONLY: whether the card is in the deck and the cited figure is true is `cuts-validate.ts`.
 * Built per call because the array bound is the cuts the run asks for (`CutsPack.drafted`), which differs per deck.
 */
export const citeSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("inclusion"), pct: z.number() }),
  z.object({ kind: z.literal("offList") }),
  z.object({ kind: z.literal("role"), role: z.enum(ROLE_ORDER as [string, ...string[]]), have: z.number(), target: z.number() }),
  z.object({ kind: z.literal("curve"), cmc: z.number(), have: z.number() }),
  z.object({ kind: z.literal("flag"), flag: z.enum(["gameChanger", "massLandDenial", "extraTurn", "combo"]) }),
  z.object({ kind: z.literal("intent") }),
  z.object({ kind: z.literal("combo"), state: z.enum(["assembled", "oneShort", "none"]) }),
  z.object({ kind: z.literal("cost"), mv: z.number() }),
  z.object({ kind: z.literal("tapped") }),
  z.object({ kind: z.literal("colour"), colour: z.enum(["W", "U", "B", "R", "G"]), cards: z.number() }),
]);

/** What parsed, or everything when nothing did, so a reply with no sound part still fails. */
const orAll = (all: unknown[], sound: unknown[]) => (sound.length > 0 ? sound : all);

/** The API never enforces a length or a count, and one reason a character over its cap failed the whole reply (a paid retry, then no list). */
const fitCut = (raw: unknown): unknown => {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return raw;
  const cut = raw as Record<string, unknown>;
  return {
    ...cut,
    ...(typeof cut.reason === "string" ? { reason: fitText(cut.reason, deckCutsCopy.reasonMaxLength) } : {}),
    ...(Array.isArray(cut.cites) ? { cites: orAll(cut.cites, cut.cites.filter((c) => citeSchema.safeParse(c).success)).slice(0, 4) } : {}),
  };
};

export const cutSchema = z.preprocess(fitCut, z.object({
  name: z.string().min(1).max(200),
  reason: z.string().min(1).max(deckCutsCopy.reasonMaxLength),
  cites: z.array(citeSchema).min(1).max(4),
}));

export function cutsResponseSchema(named: number) {
  const most = Math.max(1, named);
  return z.object({
    /** Written before any card is named (`WANTS_LINE`; required, since an optional field may come in any order): what pays the deck off, and the cards that feed it without looking like it. Not shown or stored. */
    wants: z.string(),
    feeds: z.array(z.string()),
    /** The weakest card of each job many cards share (`RIVAL_CARDS_LINE`), also written first and not stored. */
    crowded: z.array(z.object({ job: z.string(), cards: z.array(z.string()), weakest: z.string(), why: z.string() })),
    cuts: z.preprocess((raw) => (Array.isArray(raw) ? orAll(raw, raw.filter((c) => cutSchema.safeParse(c).success)).slice(0, most) : raw), z.array(cutSchema).min(1).max(most)),
  });
}

export type CutsResponse = z.infer<ReturnType<typeof cutsResponseSchema>>;
export type CutProposal = z.infer<typeof cutSchema>;
export type CutCite = z.infer<typeof citeSchema>;
