import { z } from "zod";

import { hasCredit } from "../model/allowance-rule";
import { readAllowance, type Billed } from "../model/allowance";
import { callModel, type ModelOutcome } from "../model/client";
import { modelCallsEnabled } from "../model/calls-flag";
import { CREATURE_TYPES } from "../strategy/creature-types.generated";
import { NOTE_DEADLINE_MS, NOTE_MAX_TOKENS, NOTE_MODEL, NOTE_REPLY_TYPES_MAX, noteSystem, noteUser } from "./note-prompt";
import { creatureTypesNamed, NOTE_TYPES_MAX, typedNote } from "./note-themes";

/**
 * The creature types a guided build's note asks for, read by a small model (guided build PR 4, measured in PR 3). SERVER-ONLY.
 * The model is told the closed catalog list and its answer is filtered against it again here, so what comes out is only ever a
 * catalog name, never the model's or the player's text. The shipped lookup (`creatureTypesNamed`) is the fallback for every
 * way this can fail to answer: the call off or unaffordable, failing, timing out, or replying with nothing usable.
 *
 * The call is made once per run, BEFORE the credits are reserved (the pool is built from its answer, and the reservation is
 * priced from that pool), so it is gated first: `noteCallAllowed` refuses it for a player who could not start the run. Its usage is
 * billed under the run's own reservation (`guided_build`'s third step, no extra credit): the caller adds `billed` to the run's list.
 */

export type NoteThemes = { types: string[]; source: "model" | "lookup"; billed?: Billed };

export type NoteCall = (req: { system: string; user: string }) => Promise<ModelOutcome<{ types: string[] }>>;

const reply = z.object({ types: z.array(z.string()).max(NOTE_REPLY_TYPES_MAX) });
const known = new Set<string>(CREATURE_TYPES);

/** The live call: the measured settings (Haiku, low effort, room for reasoning), one short deadline. */
export const liveNoteCall: NoteCall = (req) =>
  callModel({ model: NOTE_MODEL, system: req.system, user: req.user, maxTokens: NOTE_MAX_TOKENS, effort: "low", schema: reply, deadlineMs: NOTE_DEADLINE_MS });

/**
 * Whether the note call may be made for this player now: the model-call switch is on (the variable's hard stop and the app-wide
 * override, as the reservation reads them) and the player has the room and the owner's share has the room a run needs. The run's
 * own reservation is still the gate that decides; this only keeps a player who would be refused from costing a call.
 */
export async function noteCallAllowed(userId: string, env: NodeJS.ProcessEnv, now: Date): Promise<boolean> {
  if (!modelCallsEnabled(env)) return false;
  const a = await readAllowance(userId, now, "guided_build");
  return !a.paused && !a.ownerShare && hasCredit(a);
}

/** The note's creature types, at most `NOTE_TYPES_MAX`. `allowed` false, or any failure, reads the lookup; a note with no typed words reads nothing. */
export async function noteThemes(note: string, opts: { allowed: boolean; call?: NoteCall }): Promise<NoteThemes> {
  const lookup: NoteThemes = { types: creatureTypesNamed(note), source: "lookup" };
  const typed = typedNote(note);
  if (typed === "") return { types: [], source: "lookup" };
  if (!opts.allowed) return lookup;
  let out: ModelOutcome<{ types: string[] }>;
  try {
    out = await (opts.call ?? liveNoteCall)({ system: noteSystem(), user: noteUser(typed) });
  } catch {
    return lookup;
  }
  const billed: Billed | undefined = out.usage ? { model: NOTE_MODEL, usage: out.usage, step: "note_themes", effort: "low" } : undefined;
  if (!out.ok) return { ...lookup, billed };
  const asked = [...new Set(out.value.types)];
  const valid = asked.filter((t) => known.has(t));
  // A reply of only unknown names is not an answer; a reply of none is ("the note names no creature theme").
  if (asked.length > 0 && valid.length === 0) return { ...lookup, billed };
  return { types: valid.slice(0, NOTE_TYPES_MAX), source: "model", billed };
}
