import { z } from "zod";

import type { DraftPoolCard } from "./pool";
import type { DraftReply } from "./prompt";
import { isWinCon, type DraftChecked } from "./validate";

/**
 * Guided build v2's second look (plan phase 2b): a critic reads the checked draft with its counts and a short list of what the
 * pool still holds, and proposes a few swaps. PURE. Its swaps are applied to the draft's ranked list and the whole list is checked
 * again (`checkDraft`), so every countable rule still holds after it: a swap can never take out a Keep card or a named win
 * condition, add a card outside the pool, or break the bracket or the budget. The critic sees no player-typed text: the draft's
 * reasons are the model's own, and the words already shaped the draft.
 */

export const CRITIC_SWAPS_MAX = 12;
/** Pool cards the critic is shown that the draft left out: the best-ranked of them. */
export const CRITIC_POOL_MAX = 120;

export const criticReplySchema = z.object({
  swaps: z.array(z.object({ out: z.number().int(), in: z.number().int(), reason: z.string() })),
});
export type CriticReply = z.infer<typeof criticReplySchema>;

export const CRITIC_SYSTEM = `You review a Magic: The Gathering Commander deck another builder drafted, before it is handed to the player. You see the commander, the strategy, the drafted nonland cards with their roles, the deck's counts, and a numbered list of cards that could come in.

Find the few changes that matter most, at most ${CRITIC_SWAPS_MAX}. A SHORT OF line comes first: bring cards that meet it in until it is met or the list runs out, taking out the weakest cards of other kinds. Then:
- a role the deck is short of (ramp, card draw, targeted removal, sweepers, protection for its key pieces);
- a theme the commander's text rewards that the deck forgot;
- a card that does nothing for this commander's plan;
- a curve that is too high for how the deck wants to win.
Each swap takes one drafted card OUT and brings one listed card IN, by their numbers. Never take out a card marked PROTECTED. If the deck is already sound, reply with no swaps. Give each swap a reason: one complete sentence, at most 25 words, on what the card coming in does for THIS deck, never what it does in general. Never name the card it replaces or compare the two, and do not open with the card's own name: Ready shows the sentence beside the card.
Reply with one JSON object and nothing else, no code fence: {"swaps": [{"out": 3, "in": 141, "reason": "<one sentence>"}]}`;

const oracle = (t: string | null) => (t ?? "").replace(/\s+/g, " ").trim();

/** The critic's numbering: the drafted cards first (1..picks), then the pool cards left out, `prefer`'s first. */
export function criticNumbering(checked: DraftChecked, pool: readonly DraftPoolCard[], prefer?: (c: DraftPoolCard) => boolean): DraftPoolCard[] {
  const byId = new Map(pool.map((p) => [p.oracleId, p]));
  // Every pick is a pool card (`checkDraft` takes nothing else), so the drafted section lines up with the picks one for one.
  const picked = checked.picks.filter((p) => !p.land).map((p) => {
    const c = byId.get(p.oracleId);
    if (!c) throw new Error("criticNumbering: a pick outside the pool");
    return c;
  });
  const taken = new Set(checked.picks.map((p) => p.oracleId));
  // A card past Budget's per-card cap is code's bracket route alone: the critic is never offered it.
  const left = pool.filter((p) => !taken.has(p.oracleId) && !p.land && !p.overCap);
  // A theme the draft is short of lists its cards first, so they are shown even when they rank low in the pool.
  const ordered = prefer ? [...left.filter(prefer), ...left.filter((c) => !prefer(c))] : left;
  return [...picked, ...ordered.slice(0, CRITIC_POOL_MAX)];
}

export function buildCriticPrompt(args: {
  commanders: readonly { name: string; typeLine: string; oracleText: string | null }[];
  strategy: string;
  checked: DraftChecked;
  numbered: readonly DraftPoolCard[];
  /** What the commander read asks for that the draft falls short of (`readShortfalls`): type-line themes, and protection. */
  short?: readonly { label: string; what: string; have: number; target: number }[];
}): { system: string; user: string } {
  const { checked, numbered } = args;
  const short = (args.short ?? []).map((t) => `SHORT OF ${t.label}: ${t.have} of about ${t.target} cards ${t.what}.`).join("\n");
  const picks = checked.picks.filter((p) => !p.land);
  const roleOf = new Map(picks.map((p) => [p.oracleId, p] as const));
  const counts = new Map<string, number>();
  for (const c of numbered.slice(0, picks.length)) for (const r of c.roles) counts.set(r, (counts.get(r) ?? 0) + 1);
  const curve = new Map<number, number>();
  for (const c of numbered.slice(0, picks.length)) curve.set(Math.min(7, Math.floor(c.cmc)), (curve.get(Math.min(7, Math.floor(c.cmc))) ?? 0) + 1);
  const line = (c: DraftPoolCard, n: number) => {
    const p = roleOf.get(c.oracleId);
    const marks = [p?.protected ? "PROTECTED" : "", c.gameChanger ? "GC" : "", c.cents === 0 ? "OWN" : `$${(c.cents / 100).toFixed(2)}`].filter(Boolean).join(" ");
    return [`${n}. ${c.name}`, c.manaCost ?? "", c.typeLine, p ? `drafted as ${p.role}` : c.roles.join(","), marks, oracle(c.oracleText)].filter((s) => s !== "").join(" | ");
  };
  const user = `COMMANDER
${args.commanders.map((c) => `${c.name} | ${c.typeLine} | ${oracle(c.oracleText)}`).join("\n")}

STRATEGY: ${args.strategy}

COUNTS: ${checked.landsToAdd + checked.picks.filter((p) => p.land).length} lands. Roles by rules text: ${["ramp", "draw", "removal", "wipes"].map((r) => `${r} ${counts.get(r) ?? 0}`).join(", ")}. Curve (mana value: cards): ${[...curve].sort((a, b) => a[0] - b[0]).map(([k, v]) => `${k === 7 ? "7+" : k}: ${v}`).join(", ")}.${checked.plan ? `\nPLAN: ${checked.plan.join(" ")}` : ""}${short ? `\n${short}` : ""}

DRAFTED (number. name | cost | type | role | marks | rules text)
${numbered.slice(0, picks.length).map((c, i) => line(c, i + 1)).join("\n")}

COULD COME IN
${numbered.slice(picks.length).map((c, i) => line(c, picks.length + i + 1)).join("\n")}`;
  return { system: CRITIC_SYSTEM, user };
}

/**
 * The critic's swaps as a new ranked reply for `checkDraft`: each valid swap puts its card in at the place of the card it takes
 * out. A swap naming a protected card, a number outside its side of the list, or a card already used is skipped.
 */
export function applyCritic(reply: CriticReply, checked: DraftChecked, numbered: readonly DraftPoolCard[], pool: readonly DraftPoolCard[], winCons: readonly string[]): { reply: DraftReply; applied: { out: string; in: string; reason: string }[] } {
  const picks = checked.picks.filter((p) => !p.land);
  const order = picks.map((p) => p.oracleId);
  const reasons = new Map(checked.picks.map((p) => [p.oracleId, { role: p.role, reason: p.reason }] as const));
  const used = new Set(checked.picks.map((p) => p.oracleId));
  const applied: { out: string; in: string; reason: string }[] = [];
  for (const s of reply.swaps.slice(0, CRITIC_SWAPS_MAX)) {
    const out = s.out >= 1 && s.out <= picks.length ? picks[s.out - 1] : null;
    const inCard = s.in > picks.length && s.in <= numbered.length ? numbered[s.in - 1] : null;
    if (!out || out.protected || !inCard || used.has(inCard.oracleId)) continue;
    const at = order.indexOf(out.oracleId);
    if (at < 0) continue;
    order[at] = inCard.oracleId;
    used.add(inCard.oracleId);
    reasons.set(inCard.oracleId, { role: inCard.roles[0] ?? "utility", reason: s.reason });
    applied.push({ out: out.name, in: inCard.name, reason: s.reason });
  }
  const indexOf = new Map(pool.map((p, i) => [p.oracleId, i + 1]));
  const lands = checked.picks.filter((p) => p.land).map((p) => p.oracleId);
  const ids = [...order, ...lands];
  return {
    reply: {
      cards: ids.map((id) => ({ n: indexOf.get(id)!, role: reasons.get(id)!.role, reason: reasons.get(id)!.reason })),
      winCons: winCons.map((id) => indexOf.get(id)).filter((n): n is number => n !== undefined),
      plan: checked.plan,
    },
    applied,
  };
}

/**
 * The critic's swaps taken ONE AT A TIME, each checked again (`recheck`, the run's `checkDraft`) and kept only when the deck loses
 * nothing but the card it took out: an incoming Game Changer or buy that would push out another card (a named win condition
 * ranked lower, say) under the bracket or the budget is refused, and the next swap is tried on the deck as it stands.
 */
export function takeCritic(
  reply: CriticReply, checked: DraftChecked, numbered: readonly DraftPoolCard[], pool: readonly DraftPoolCard[],
  recheck: (reply: DraftReply) => DraftChecked,
): { checked: DraftChecked; applied: { out: string; in: string; reason: string }[] } {
  const picksCount = checked.picks.filter((p) => !p.land).length;
  // Numbers resolved against the list the critic was shown, before any swap moves a card.
  const swaps = reply.swaps.slice(0, CRITIC_SWAPS_MAX).flatMap((s) => {
    const out = s.out >= 1 && s.out <= picksCount ? numbered[s.out - 1] : null;
    const inCard = s.in > picksCount && s.in <= numbered.length ? numbered[s.in - 1] : null;
    return out && inCard ? [{ outId: out.oracleId, inId: inCard.oracleId, reason: s.reason }] : [];
  });
  let current = checked;
  const applied: { out: string; in: string; reason: string }[] = [];
  for (const s of swaps) {
    const nonland = current.picks.filter((p) => !p.land);
    const outAt = nonland.findIndex((p) => p.oracleId === s.outId);
    const inAt = numbered.findIndex((c) => c.oracleId === s.inId);
    if (outAt < 0 || inAt < 0) continue;
    const view = [...nonland.map((p) => pool.find((c) => c.oracleId === p.oracleId)!), ...numbered.filter((c) => !current.picks.some((p) => p.oracleId === c.oracleId))];
    const one = applyCritic({ swaps: [{ out: outAt + 1, in: view.findIndex((c) => c.oracleId === s.inId) + 1, reason: s.reason }] }, current, view, pool, current.picks.filter((p) => isWinCon(p, pool.find((c) => c.oracleId === p.oracleId))).map((p) => p.oracleId));
    if (one.applied.length === 0) continue;
    const next = recheck(one.reply);
    const kept = new Set(next.picks.map((p) => p.oracleId));
    const lost = current.picks.filter((p) => p.oracleId !== s.outId && !kept.has(p.oracleId));
    if (lost.length > 0 || !kept.has(s.inId)) continue;
    current = next;
    applied.push(...one.applied);
  }
  return { checked: current, applied };
}
