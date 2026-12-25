import { createHash } from "node:crypto";
import { eq } from "drizzle-orm";
import { db } from "../../db";
import { cards, commanderSupport } from "../../db/schema";
import { stampCatalogRefresh } from "../cache/stamp-catalog";
import type { EdhrecTag } from "../edhrec/parse";
import { checkProse, type ProseRejection } from "./accept";
import { shortName } from "../cards/short-name";
import { buildProseCheckPrompt, readProseVerdict } from "./check";
import {
  buildProsePrompt,
  buildProseRetryPrompt,
  PROSE_PROMPT_VERSION,
  legacyProseInputHash,
  proseBasis,
  proseInputHash,
} from "./prompt";
import { NoTextReplyError } from "./reply-shape";
import { isSuppressed } from "./suppressed";

export type ProseCandidate = {
  oracleId: string;
  name: string;
  tags: EdhrecTag[];
  typeLine: string;
  oracleText: string | null;
  prose: string | null;
  proseInputHash: string | null;
};

export type GenerateOptions = {
  /** Asks the model for one sentence. Returns null when the call itself failed. */
  complete: (prompt: string) => Promise<string | null>;
  /** The second read: sends the fact-check prompt and answers with the reply. Null when the call failed, which never passes. */
  check: (prompt: string) => Promise<string | null>;
  loadCandidates?: () => PromiseLike<ProseCandidate[]>;
  write?: (oracleId: string, prose: string, hash: string) => Promise<void>;
  /** Empties a row's sentence: a commander with nothing to write from keeps none. */
  clear?: (oracleId: string) => Promise<void>;
  /** Replaces a row's stored hash and nothing else: the re-stamp from the legacy hash. */
  restamp?: (oracleId: string, hash: string) => Promise<void>;
  /**
   * Retires every cached list built from the catalog, once the run has written anything.
   * `/commanders` caches its rankings, sentences included, keyed on the catalog generation,
   * and this job runs after `Commander index` has already stamped: without its own stamp, a
   * payload cached in between keeps its null sentences for up to the hour ceiling.
   */
  stamp?: () => Promise<void>;
  suppressed?: (oracleId: string) => boolean;
  /** Attempts per commander before it is left with its null. */
  attempts?: number;
  /**
   * At most this many commanders are asked for a sentence in one run; the rest are counted as
   * `deferred` and picked up by the next run, since a written row is skipped as fresh. A spend
   * ceiling, so a run the hash check did not expect to be large (a prompt version bump, a moved
   * tag set) cannot spend without bound.
   */
  maxCommanders?: number;
  /**
   * Ask only for commanders whose sentence is null. A row that has a sentence under an older hash is left as it is and
   * counted under `stale`, not regenerated: the fill of the rows that have never had one.
   */
  nullOnly?: boolean;
  /** Commanders worked on at once. Each is up to six calls in a row, so one at a time does not fit a job's four hours, and a batch is as large as this. */
  concurrency?: number;
  /** Count what would be generated, and call nothing. */
  dryRun?: boolean;
  /**
   * Asked before each commander; true stops the run cleanly, deferring the rest to the next run.
   * The spend stop: the caller measures what the calls so far cost and answers whether one more
   * commander could cross its cap. A promise holds the commander until the caller knows.
   */
  shouldStop?: () => boolean | Promise<boolean>;
  /** Told when a commander `shouldStop` let through is finished, written or not. */
  done?: () => void;
};

export type GenerateResult = {
  written: number;
  /** Current rows whose stored hash still matches their inputs. */
  fresh: number;
  /**
   * Current under the legacy hash (`legacyProseInputHash`) and re-stamped with the new one, with
   * no model call: a sentence the old hash called fresh describes the same inputs today.
   */
  restamped: number;
  suppressed: number;
  /**
   * At least one attempt produced a string and none of them were accepted. A commander whose
   * attempts mixed rejections with failed calls counts here rather than under `failed`: a
   * string came back and the contract turned it down, which is the fixable half.
   */
  rejected: number;
  /** No attempt produced a string at all — every call failed or returned nothing. */
  failed: number;
  /**
   * Rejected attempts by the rule that rejected them, counted per attempt rather than per
   * commander — a run that rejects most of what it generates is only fixable if the summary
   * says which rule did it, and each rule is fixed by a different change.
   */
  rejectedBy: Record<ProseRejection, number>;
  /** Nothing to write from (`proseBasis` "none"): no call, and any stored sentence is emptied. */
  noBasis: number;
  /** Commanders whose last rejection was a failed fact check, by name, for a person to look at. */
  unsupported: { name: string; text: string; problem: string }[];
  /** Needed a sentence and were not asked for one: a cap was reached, or the run was dry. */
  deferred: number;
  /** Has a sentence under an out-of-date hash and was left alone because the run was `nullOnly`. */
  stale: number;
};

const DEFAULT_ATTEMPTS = 3;

/** A fixed shuffle, so a run stopped by a cap has written a random sample of commanders and the next run carries on from it. */
const shuffleKey = (oracleId: string) => createHash("sha256").update(oracleId).digest("hex");

const loadFromDb = async (): Promise<ProseCandidate[]> => {
  const rows = await db.select({
    oracleId: commanderSupport.commanderOracleId,
    name: cards.name,
    tags: commanderSupport.tags,
    typeLine: cards.typeLine,
    oracleText: cards.oracleText,
    prose: commanderSupport.prose,
    proseInputHash: commanderSupport.proseInputHash,
  })
    .from(commanderSupport)
    .innerJoin(cards, eq(cards.oracleId, commanderSupport.commanderOracleId));
  const keyed = rows.map((row) => ({ row, key: shuffleKey(row.oracleId) }));
  return keyed.sort((a, b) => (a.key < b.key ? -1 : 1)).map((k) => k.row);
};

const restampInDb = async (oracleId: string, hash: string) => {
  await db.update(commanderSupport)
    .set({ proseInputHash: hash })
    .where(eq(commanderSupport.commanderOracleId, oracleId));
};

const clearInDb = async (oracleId: string) => {
  await db.update(commanderSupport)
    .set({ prose: null, proseInputHash: null, prosePromptVersion: null })
    .where(eq(commanderSupport.commanderOracleId, oracleId));
};

const writeToDb = async (oracleId: string, prose: string, hash: string) => {
  await db.update(commanderSupport)
    .set({ prose, proseInputHash: hash, prosePromptVersion: PROSE_PROMPT_VERSION })
    .where(eq(commanderSupport.commanderOracleId, oracleId));
};

export type RestampResult = { restamped: number; fresh: number; stale: number };

/**
 * The one-time move to the set-and-lead hash, with no model call (`db:restamp:prose`): a row
 * current under `legacyProseInputHash` takes the new stamp, and every other row is left exactly
 * as it is. `generateCommanderProse` makes the same move row by row; `copyCommanderProse` only
 * accepts a legacy-stamped source row and never re-stamps the target's own. This lets a database
 * take the move before its inputs change, which neither of those can do for it.
 */
export async function restampCommanderProse(
  opts: Pick<GenerateOptions, "loadCandidates" | "restamp" | "suppressed"> & { dryRun?: boolean } = {},
): Promise<RestampResult> {
  const load = opts.loadCandidates ?? loadFromDb;
  const restamp = opts.restamp ?? restampInDb;
  const suppressed = opts.suppressed ?? isSuppressed;
  const r: RestampResult = { restamped: 0, fresh: 0, stale: 0 };
  for (const c of await load()) {
    if (c.prose === null || suppressed(c.oracleId)) continue;
    const hash = proseInputHash(c.oracleId, c.name, c.tags, c.oracleText);
    if (c.proseInputHash === hash) { r.fresh++; continue; }
    if (c.proseInputHash === legacyProseInputHash(c.oracleId, c.name, c.tags)) {
      if (!opts.dryRun) await restamp(c.oracleId, hash);
      r.restamped++;
      continue;
    }
    r.stale++;
  }
  return r;
}

/**
 * Generate, validate and store one sentence per commander.
 *
 * Only accepted strings are written. A commander whose every attempt fails the contract
 * keeps its null prose column, which is the prose-absent state the design draws — the
 * alternative, truncating to fit, produces a sentence nobody wrote and hides that it did.
 */
export async function generateCommanderProse(opts: GenerateOptions): Promise<GenerateResult> {
  const load = opts.loadCandidates ?? loadFromDb;
  const write = opts.write ?? writeToDb;
  const restamp = opts.restamp ?? restampInDb;
  const clear = opts.clear ?? clearInDb;
  const suppressed = opts.suppressed ?? isSuppressed;
  const attempts = opts.attempts ?? DEFAULT_ATTEMPTS;
  const stamp = opts.stamp ?? stampCatalogRefresh;

  const candidates = await load();
  const r: GenerateResult = {
    written: 0,
    fresh: 0,
    restamped: 0,
    suppressed: 0,
    rejected: 0,
    failed: 0,
    rejectedBy: { length: 0, sentences: 0, "front-loading": 0, hedge: 0, spelling: 0, unsupported: 0 },
    noBasis: 0,
    unsupported: [],
    deferred: 0,
    stale: 0,
  };
  let asked = 0;
  let cleared = 0;
  let died = false;

  const one = async (c: ProseCandidate): Promise<void> => {
    // Consulted before generation, not after: a suppressed commander is never asked for.
    if (suppressed(c.oracleId)) { r.suppressed++; return; }

    const basis = proseBasis(c.tags, c.oracleText);
    if (basis === "none") {
      if (opts.nullOnly && c.prose !== null) { r.stale++; return; }
      r.noBasis++;
      if (c.prose !== null && !opts.dryRun) { await clear(c.oracleId); cleared++; }
      return;
    }
    const hash = proseInputHash(c.oracleId, c.name, c.tags, c.oracleText);
    if (c.prose !== null && c.proseInputHash === hash) { r.fresh++; return; }
    if (opts.nullOnly && c.prose !== null) { r.stale++; return; }
    // Before the dry run and the cap: a re-stamp calls no model, so it is never a commander asked.
    if (c.prose !== null && c.proseInputHash === legacyProseInputHash(c.oracleId, c.name, c.tags)) {
      if (!opts.dryRun) await restamp(c.oracleId, hash);
      r.restamped++;
      return;
    }
    if (opts.dryRun || (opts.maxCommanders !== undefined && asked >= opts.maxCommanders)) {
      r.deferred++;
      return;
    }
    // Counted before the wait, so commanders held together never pass the ceiling together.
    asked++;
    const stop = await opts.shouldStop?.();
    // The run may have died while this one was held.
    if (stop || died) {
      if (!stop) opts.done?.();
      asked--;
      r.deferred++;
      return;
    }
    // `died` is set before `done`, which is what lets a held commander go.
    try { await askFor(c, basis, hash); } catch (err) { died = true; throw err; } finally { opts.done?.(); }
  };

  /** Asks for one commander's sentence, up to `attempts` times, and stores the one that passes. */
  const askFor = async (c: ProseCandidate, basis: Exclude<ReturnType<typeof proseBasis>, "none">, hash: string): Promise<void> => {
    let accepted: string | null = null;
    let called = false;
    // Carried between attempts so a retry can be told which rule it broke. Null until the
    // first rejection, and the last real rejection then stands until a newer one replaces
    // it — a call that returned nothing produces no sentence to feed back, and the rule the
    // attempt before it broke is still the most useful thing to say.
    let last: { text: string; reason: ProseRejection; detail: string } | null = null;
    for (let i = 0; i < attempts && accepted === null; i++) {
      const prompt: string =
        last === null
          ? buildProsePrompt(c.name, c.tags, c)
          : buildProseRetryPrompt(c.name, c.tags, c, last.text, last.reason, last.detail);
      const reply = await ask(opts.complete, prompt, c.name);
      if (reply === null) continue;
      called = true;
      const trimmed = reply.trim();
      let reason = checkProse(trimmed, basis, shortName(c.name));
      let detail = "";
      if (reason === null) {
        // Only a sentence that passed the form is worth the second call.
        const checked = await ask(opts.check, buildProseCheckPrompt(c.name, c.tags, c, trimmed), c.name);
        const verdict = checked === null ? null : readProseVerdict(checked);
        if (verdict?.ok) { accepted = trimmed; break; }
        // No verdict is no pass, and nothing to tell the writer: the next attempt starts from the last real rejection.
        if (verdict === null) { console.warn(`prose: no verdict for ${c.name}: ${trimmed}`); continue; }
        reason = "unsupported";
        detail = verdict.problem;
      }
      r.rejectedBy[reason]++;
      last = { text: trimmed, reason, detail };
      console.warn(
        `prose: rejected for ${c.name} (${reason}, ${trimmed.length} chars): ${trimmed}${detail ? ` [${detail}]` : ""}`,
      );
    }

    if (accepted === null) {
      if (called) r.rejected++; else r.failed++;
      if (last?.reason === "unsupported") r.unsupported.push({ name: c.name, text: last.text, problem: last.detail });
      return;
    }
    await write(c.oracleId, accepted, hash);
    r.written++;
  };

  // In a `finally`, so a run that dies part-way still retires the payloads its writes changed. Every worker is waited for
  // before the stamp, and the first error stops the others from taking another commander.
  const queue = candidates[Symbol.iterator]();
  const worker = async () => {
    for (const c of queue) {
      if (died) return;
      try { await one(c); } catch (err) { died = true; throw err; }
    }
  };
  try {
    const ended = await Promise.allSettled(Array.from({ length: Math.max(1, opts.concurrency ?? 1) }, worker));
    const bad = ended.find((e) => e.status === "rejected");
    if (bad) throw bad.reason;
  } finally {
    if (r.written + cleared > 0) await stamp();
  }

  return r;
}

/**
 * One call. A model client that throws is failing the same way the documented `null` names, and one commander's timeout is
 * not a reason to abandon the rest of the batch. Narrow on purpose: only the call is guarded, so a bug in the contract still
 * surfaces as a crash. A reply with no text is not a failed attempt: that request shape fails every call the same way, and
 * each is billed.
 */
async function ask(send: (prompt: string) => Promise<string | null>, prompt: string, name: string): Promise<string | null> {
  try {
    return await send(prompt);
  } catch (err) {
    if (err instanceof NoTextReplyError) throw err;
    console.warn(`prose: request failed for ${name}: ${String(err)}`);
    return null;
  }
}
