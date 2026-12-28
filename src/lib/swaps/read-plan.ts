/**
 * The stand-ins read's money rules (docs/agents/stand-ins-read.md): how many requests a budget allows, what earlier ones
 * cost, and which cards are still to ask. PURE: no database, no API, so each is tested.
 */
import { familySpend, type Rates, type SpendRow } from "../labels/plan";
import { READ_MAX_TOKENS, READ_PROMPT_VERSION } from "./read-prompt";

/** The first read of every expensive card, once (Hugh, 2026-12-27: "about $9"). */
export const FULL_RUN_ID = "standins-full";
export const FULL_CAP_USD = 10;
/** The weekly check for new cards and cards risen past the threshold. */
export const WEEKLY_CAP_USD = 1;
/** Below this many stored cards the full read has not happened, and the weekly check must not become it. */
export const FULL_READ_FLOOR = 400;
/** A card whose request failed is asked once more, then left to the rules. */
const MAX_ATTEMPTS = 2;

export const isWeeklyRun = (runId: string): boolean => /^standins-weekly-\d{4}-W\d{2}$/.test(runId);
/** The hard cap of a run, or null for an id that is not one of this job's. */
export const capOf = (runId: string): number | null => (runId === FULL_RUN_ID ? FULL_CAP_USD : isWeeklyRun(runId) ? WEEKLY_CAP_USD : null);

/**
 * One request's most: every two characters a token (card text runs about four), and a full reply. The measured cost is near
 * a third of it, so a run goes out in waves, each sized on what the ones before really cost.
 */
export const worstUsd = (promptChars: number, rates: Rates): number => ((promptChars / 2) * rates.in + READ_MAX_TOKENS * rates.out) / 1e6;

/** What one is likely to cost, as the 30-card test measured: about 3.4 characters a token, and a 600-token reply. */
export const likelyUsd = (promptChars: number, rates: Rates): number => ((promptChars / 3.4) * rates.in + 600 * rates.out) / 1e6;

/** What a run has spent under every prompt version, a request whose answer expired unread booked at the most one can cost. */
export const spentUsd = (rows: readonly SpendRow[], runId: string, rates: Rates, reserveUsd: number): number =>
  familySpend(rows.filter((r) => r.runId === runId), runId, READ_PROMPT_VERSION, rates, reserveUsd).totalUsd;

/** The longest run of requests, in order, whose worst cases fit in what is left of the cap. */
export function waveOf<T extends { worst: number }>(requests: readonly T[], leftUsd: number): T[] {
  const wave: T[] = [];
  let sum = 0;
  for (const r of requests) {
    sum += r.worst;
    if (sum > leftUsd) break;
    wave.push(r);
  }
  return wave;
}

export type Asked = { oracleId: string; open: boolean; failed: boolean };

/** The cards still to ask: no list for the text they have now, no request out, and not already failed twice. */
export function cardsToAsk<T extends { oracleId: string }>(
  cards: readonly T[], stored: ReadonlyMap<string, string>, hashOf: (card: T) => string, asked: readonly Asked[],
): T[] {
  const open = new Set(asked.filter((a) => a.open).map((a) => a.oracleId));
  const failures = new Map<string, number>();
  for (const a of asked) if (a.failed) failures.set(a.oracleId, (failures.get(a.oracleId) ?? 0) + 1);
  return cards.filter((c) => stored.get(c.oracleId) !== hashOf(c) && !open.has(c.oracleId) && (failures.get(c.oracleId) ?? 0) < MAX_ATTEMPTS);
}

export type SourceRow = { oracleId: string; picks: { id: string; fit: "close" | "fair" }[]; model: string; promptVersion: string; inputHash: string; readAt: Date };

/** What a copy installs: the rows that describe the target's own card text. The rest are counted, never read again there. */
export function planCopy(source: readonly SourceRow[], targetHashes: ReadonlyMap<string, string>): { install: SourceRow[]; mismatched: number } {
  const install = source.filter((r) => targetHashes.get(r.oracleId) === r.inputHash);
  return { install, mismatched: source.length - install.length };
}
