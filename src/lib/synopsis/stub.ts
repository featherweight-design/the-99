import type { ModelOutcome } from "../model/client";
import type { SynopsisFacts } from "./facts";
import { refOf } from "./claims";
import type { SynopsisReply, SynopsisResponse, SynopsisResponseV8 } from "./response-schema";
import { landKeepNumber, type StagesReply } from "./stages";
import { ASSESSMENT_TOPICS } from "./types";

/**
 * The model stand-in every non-production run uses unless `SYNOPSIS_LIVE=1` (plan, decision 10).
 *
 * A dev server, a probe and a unit test therefore cannot spend a real call by accident: the only
 * process that sets `SYNOPSIS_LIVE` is `probe:synopsis --live`, under its own cap. Deployed builds
 * are `production` and call the model with no flag.
 *
 * The reply is built from the deck it is asked about, so it passes the accept contract on any
 * whole deck, and `SYNOPSIS_STUB` switches it to each other outcome the UI has to draw:
 * `partial` (the Overview refused), `refused` (every section refused), `malformed`, `busy` and
 * `timeout`, plus `repairs` and `unrepaired` for the repair call (contract B), which the stub tells
 * apart from a first write by its user message. Stored runs record the model as `"stub"`, so a browser probe can tell from the row
 * that no real call was made.
 */

export const STUB_MODEL = "stub";

export type StubMode =
  | "survived" | "partial" | "refused" | "malformed" | "busy" | "rejected" | "timeout" | "repairs" | "unrepaired";

export function stubMode(env: Record<string, string | undefined> = process.env): StubMode {
  const mode = env.SYNOPSIS_STUB;
  return mode === "partial" || mode === "refused" || mode === "malformed" || mode === "busy" || mode === "rejected"
    || mode === "timeout"
    || mode === "repairs" || mode === "unrepaired"
    ? mode
    : "survived";
}

/**
 * How long the stub waits before it answers: `SYNOPSIS_STUB_DELAY_MS`, 0 when unset, capped at a
 * minute. A real write takes ~17-18s (measured 2026-09-26), and the first press's hold has to be
 * walked both under its limit and past it, which an instant stub cannot show.
 */
export function stubDelayMs(env: Record<string, string | undefined> = process.env): number {
  const ms = Number(env.SYNOPSIS_STUB_DELAY_MS);
  return Number.isFinite(ms) && ms > 0 ? Math.min(ms, 60_000) : 0;
}

export async function stubDelay(env: Record<string, string | undefined> = process.env): Promise<void> {
  const ms = stubDelayMs(env);
  if (ms > 0) await new Promise((resolve) => setTimeout(resolve, ms));
}

/** Whether this process calls the real model: production builds, or an explicit opt-in. */
export function synopsisLive(env: Record<string, string | undefined> = process.env): boolean {
  return env.NODE_ENV === "production" || env.SYNOPSIS_LIVE === "1";
}

const USAGE = { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 };

/**
 * The contract-8 form of a stub reply (`v2`): the same content with every line carrying the ref of
 * the cards it names, and the weakness moved into the checklist, where the first topic holds it
 * and the rest are `unknown` (humility is silence, so nothing else renders).
 */
function asV8(facts: SynopsisFacts, r: SynopsisResponse): SynopsisResponseV8 {
  const ref = (name: string) => refOf(Math.max(0, facts.cards.findIndex((c) => c.name === name)));
  const line = (text: string) => ({ text, evidence: [] as string[] });
  return {
    plans: { primary: "The commander's own plan.", backups: [] },
    overview: r.overview,
    primer: {
      strategy: r.primer.strategy.map(line),
      mulligan: { keep: r.primer.mulligan.keep.map(line), sendBack: r.primer.mulligan.sendBack.map(line) },
      tips: r.primer.tips.map((t) => ({ text: t.text, evidence: t.cards.map(ref) })),
    },
    keyCards: r.keyCards.map((k) => ({ ...k, evidence: [ref(k.card)] })),
    assessment: ASSESSMENT_TOPICS.map((topic, i) => (i === 2 && r.weaknesses[0]
      ? { topic, verdict: "weakness" as const, tier: "moderate" as const, line: r.weaknesses[0], evidence: [] }
      : { topic, verdict: "unknown" as const, evidence: [] })),
  };
}

/**
 * Contract 13's form of a stub reply (`stages`): the same content as `asV8`, rebuilt so it passes the
 * stages checks on any deck that has the cards for it. Each section names its own cards (a card is
 * explained once), the commander appears in the overview, Early and the first tip only, and the
 * land line states the deck's own number with a reason. A deck with too few distinct cards gets the
 * commander in their place and fails the checks, as for contract 8: `survived` means the stub tried.
 */
function asStages(facts: SynopsisFacts, v8: SynopsisResponseV8, alternates: readonly string[] = [], wins = false): StagesReply {
  const commander = facts.commanders[0] ?? facts.cards[0].name;
  const others = [...new Set([
    ...facts.cards.filter((c) => !c.categories.includes("land")),
    ...facts.cards.filter((c) => c.categories.includes("land")),
  ].filter((c) => !c.universalStaple).map((c) => c.name).filter((n) => n !== commander))];
  const pick = (i: number) => others[i] ?? commander;
  const ref = (name: string) => refOf(Math.max(0, facts.cards.findIndex((c) => c.name === name)));
  const line = (text: string, ...names: string[]) => ({ text, evidence: names.map(ref) });
  // The partial and refused modes keep the contract-8 stub's broken sections.
  const refused = v8.keyCards.length === 0;
  return {
    ...v8,
    overview: v8.overview.includes("Not A Card") ? v8.overview : `[[${commander}]] leads this deck.`,
    primer: {
      strategy: refused ? [] : [
        line(`Build your mana with [[${commander}]] in the first turns.`, commander),
        line(`Put [[${pick(0)}]] on the table.`, pick(0)),
        line("Close the game once the table is open.", pick(0)),
      ],
      mulligan: v8.primer.mulligan,
      tips: [
        line(`Cast [[${pick(1)}]] after [[${commander}]] is out.`, pick(1), commander),
        line(`Hold [[${pick(2)}]] until [[${pick(3)}]] is ready.`, pick(2), pick(3)),
      ],
    },
    keyCards: refused ? [] : [4, 5, 6, 7, 8].map((i) => ({ card: pick(i), claims: [], job: "Plays its part in this deck.", evidence: [ref(pick(i))] })),
    tipKinds: ["plan", "trick"],
    landKeep: line(`Keep ${landKeepNumber(facts).lands} lands: the curve is middling.`),
    // A precon's box alternates: the schema requires the line exactly when the box has some.
    ...(alternates.length > 0 ? { alternate: line(`Lead with [[${alternates[0]}]] instead and the plan shifts.`, alternates[0]) } : {}),
    ...(wins ? { wins: { text: "Build a board early, then turn it on the table before anyone can recover.", parts: [{ label: "Build a board", cards: [pick(0), pick(1)] }, { label: "Finish the game", cards: [pick(2)] }] } } : {}),
  };
}

export function stubReply(facts: SynopsisFacts, mode: StubMode, repair?: boolean, v2?: false): ModelOutcome<SynopsisResponse>;
export function stubReply(facts: SynopsisFacts, mode: StubMode, repair: boolean | undefined, v2: boolean, stages?: boolean, alternates?: readonly string[], wins?: boolean): ModelOutcome<SynopsisReply>;
export function stubReply(facts: SynopsisFacts, mode: StubMode, repair = false, v2 = false, stages = false, alternates: readonly string[] = [], wins = false): ModelOutcome<SynopsisReply> {
  const out = stubReplyV7(facts, mode, repair);
  if (!v2 || !out.ok) return out;
  const v8 = asV8(facts, out.value);
  return { ...out, value: stages ? asStages(facts, v8, alternates, wins) : v8 };
}

function stubReplyV7(facts: SynopsisFacts, mode: StubMode, repair = false): ModelOutcome<SynopsisResponse> {
  // Contract B's two outcomes: the first answer refuses its Overview, and the repair either
  // mends it (`repairs`) or fails the same way (`unrepaired`).
  if (mode === "repairs") return stubReplyV7(facts, repair ? "survived" : "partial");
  if (mode === "unrepaired") return stubReplyV7(facts, "partial");
  if (mode === "malformed") return { ok: false, errorClass: "malformed" };
  if (mode === "busy") return { ok: false, errorClass: "upstream_busy", status: 529 };
  // A request the upstream refused (H33): a retired model id reads as a 404.
  if (mode === "rejected") return { ok: false, errorClass: "upstream_rejected", status: 404 };
  if (mode === "timeout") return { ok: false, errorClass: "timeout" };

  const commander = facts.commanders[0] ?? facts.cards[0].name;
  // Four DISTINCT other cards: tips and key cards must name different cards. Spells first, then
  // lands, so a land-heavy deck still passes. A deck with fewer than four distinct cards besides
  // its commander (99 copies of one basic) gets a refused key-cards section, as the real contract
  // would give it; `survived` means the stub TRIED to pass, not that it always can.
  // Never a universal staple: the contract refuses one as a Key card.
  const others = [...new Set([
    ...facts.cards.filter((c) => !c.categories.includes("land")),
    ...facts.cards.filter((c) => c.categories.includes("land")),
  ].filter((c) => !c.universalStaple).map((c) => c.name).filter((n) => n !== commander))];
  const pick = (i: number) => others[i] ?? commander;

  const reply: SynopsisResponse = {
    overview: `[[${commander}]] leads this deck, and [[${pick(0)}]] and [[${pick(1)}]] carry its plan.`,
    primer: {
      strategy: [
        "Build your mana in the first turns.",
        `Put [[${pick(0)}]] on the table.`,
        `Close the game with [[${commander}]].`,
      ],
      mulligan: {
        keep: [`A hand with [[${pick(2)}]] in it gets the plan going.`],
        sendBack: ["A hand with nothing to cast early falls behind."],
      },
      tips: [
        { cards: [commander, pick(0)], text: `Cast [[${pick(0)}]] after [[${commander}]] is out.` },
        { cards: [pick(1), pick(2)], text: `Hold [[${pick(1)}]] until [[${pick(2)}]] is ready.` },
      ],
    },
    keyCards: [commander, pick(0), pick(1), pick(2), pick(3)].map((name) => ({
      card: name,
      claims: [],
      job: "Plays its part in this deck.",
    })),
    weaknesses: ["A slow start leaves the deck behind the table."],
  };

  if (mode === "partial") reply.overview = "[[Not A Card In This Deck]] leads the deck.";
  if (mode === "refused") {
    reply.overview = "[[Not A Card In This Deck]] leads the deck.";
    reply.primer.strategy = [];
    reply.keyCards = [];
    reply.weaknesses = [];
  }
  return { ok: true, value: reply, usage: USAGE };
}
