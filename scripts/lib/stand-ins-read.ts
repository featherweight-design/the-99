// The stand-ins read (docs/agents/stand-ins-read.md): asks a model, once per expensive card, which cheaper cards really replace
// it, and stores the answer in `card_stand_ins`. Batch API only, through the card-label ledger (`card_label_batches`,
// prompt_version "s1", run ids `standins-*`), so the Costs page sees the spend with no second reader.
//
//   NOTHING SPENDS WITHOUT `spend`. A dry run reads, plans and prices, writes nothing and calls no model.
//   THE CAP binds on what the run has spent plus the worst case of what it is about to send, so it goes out in waves.
//   RESUME is against INTENTS: written before `create`, given the batch id after, and an open one's card is never asked again.
//   A crash between the two leaves an intent with no id, and the next run refuses until someone looks.
//
// THE REPOSITORY IS PUBLIC and so are its Actions logs: this logs counts and dollars only.
import type Anthropic from "@anthropic-ai/sdk";
import { count, eq, inArray, like } from "drizzle-orm";

import { db } from "../../src/db";
import { cardLabelBatches, cardStandIns } from "../../src/db/schema";
import { OPEN_STATUSES } from "../../src/lib/labels/reserve";
import { batchRates } from "../../src/lib/model/prices";
import { cardsToAsk, capOf, FULL_READ_FLOOR, isWeeklyRun, likelyUsd, spentUsd, waveOf, worstUsd } from "../../src/lib/swaps/read-plan";
import {
  picksOf, READ_MAX_TOKENS, READ_MODEL, READ_PROMPT_VERSION, READ_SCHEMA, READ_SYSTEM, readUser, type ReadCard,
} from "../../src/lib/swaps/read-prompt";
import { READ_FROM_CENTS, savedInputHash } from "../../src/lib/swaps/saved";
import { buildParams, parseReply } from "../eval/lib/request.mjs";
import { loadCatalog } from "./stand-ins-shortlist";

export const EXIT_DONE = 0;
export const EXIT_STOP = 1;
/** A batch is out, or more is left to send: call again. */
export const EXIT_MORE_WORK = 75;

type Client = Pick<Anthropic["messages"]["batches"], "create" | "retrieve" | "results">;
type Intent = typeof cardLabelBatches.$inferSelect;
export type ReadOptions = {
  client: Client;
  runId: string;
  spend: boolean;
  modelCalls: () => Promise<{ state: "on" } | { state: "off" | "unconfirmed"; line: string }>;
  log?: (line: string) => void;
};

/** The numbered list a request sent, kept on its intent: prices move while a batch is out, and the reply answers by number. */
const LIST = "list";
const hashOf = (c: ReadCard) =>
  savedInputHash({ oracleId: c.oracleId, name: c.name, mana_cost: c.manaCost, type_line: c.typeLine, oracle_text: c.oracleText });
const usd = (n: number) => `$${n.toFixed(2)}`;

/** Stores every ended batch's answers. An answer that cannot be read fails its request, which was billed all the same. */
async function collect(client: Client, open: readonly Intent[]): Promise<{ stored: number; failed: number; pending: number }> {
  const out = { stored: 0, failed: 0, pending: 0 };
  for (const batchId of new Set(open.map((i) => i.batchId!))) {
    const intents = new Map(open.filter((i) => i.batchId === batchId).map((i) => [i.customId, i]));
    if ((await client.retrieve(batchId)).processing_status !== "ended") { out.pending += intents.size; continue; }
    const got = new Map<string, Anthropic.Message>();
    try {
      for await (const entry of await client.results(batchId)) if (entry.result.type === "succeeded") got.set(entry.custom_id, entry.result.message);
    } catch (err) {
      // Gone after 29 days: billed, so booked at the worst case (`spentUsd`), and its cards may be asked again.
      if ((err as { status?: number }).status !== 404) throw err;
      await db.update(cardLabelBatches).set({ status: "expired" }).where(inArray(cardLabelBatches.intentKey, [...intents.values()].map((i) => i.intentKey)));
      continue;
    }
    await db.transaction(async (tx) => {
      for (const intent of intents.values()) {
        const at = eq(cardLabelBatches.intentKey, intent.intentKey);
        const message = got.get(intent.customId);
        if (!message) { out.failed++; await tx.update(cardLabelBatches).set({ status: "failed" }).where(at); continue; }
        const [oracleId] = intent.asked;
        const reply = parseReply(READ_SCHEMA, message);
        if (reply.ok) {
          const row = {
            picks: picksOf(reply.value.keep, (intent.askedHashes?.[LIST] ?? "").split(" ").filter(Boolean)),
            model: intent.model, promptVersion: intent.promptVersion ?? READ_PROMPT_VERSION, inputHash: intent.askedHashes?.[oracleId] ?? "", readAt: new Date(),
          };
          await tx.insert(cardStandIns).values({ oracleId, ...row }).onConflictDoUpdate({ target: cardStandIns.oracleId, set: row });
          out.stored++;
        } else out.failed++;
        // Usage is SET, never added, so collecting twice cannot count it twice.
        await tx.update(cardLabelBatches).set({
          status: reply.ok ? "collected" : "failed", collectedAt: new Date(),
          inTokens: message.usage.input_tokens, outTokens: message.usage.output_tokens, cacheWriteTokens: 0, cacheReadTokens: 0,
        }).where(at);
      }
    });
  }
  return out;
}

export async function runStandInsRead(opts: ReadOptions): Promise<number> {
  const log = opts.log ?? console.log;
  const cap = capOf(opts.runId);
  if (cap === null) { log(`run id "${opts.runId}" is not one of this job's`); return EXIT_STOP; }
  const rates = batchRates(READ_MODEL);
  // Every prompt version's rows: a new prompt is not a new budget, and an attempt's number is never used twice.
  const ours = () => db.select().from(cardLabelBatches).where(like(cardLabelBatches.runId, "standins-%"));
  const isOpen = (i: Intent) => OPEN_STATUSES.includes(i.status);
  if (isWeeklyRun(opts.runId) && await storedCount() < FULL_READ_FLOOR) {
    log("The first full read has not run, so there is nothing to top up");
    return EXIT_DONE;
  }

  if (opts.spend) {
    const open = (await ours()).filter(isOpen);
    const lost = open.filter((i) => i.batchId === null).length;
    if (lost > 0) {
      log(`${lost} request(s) have no batch id: a run died while sending them. Find the batch by custom_id at the provider, or set their status to abandoned, then run again.`);
      return EXIT_STOP;
    }
    const c = await collect(opts.client, open);
    log(`collected: ${c.stored} stored, ${c.failed} failed, ${c.pending} still processing`);
    if (c.pending > 0) return EXIT_MORE_WORK;
  }

  const stored = new Map((await db.select({ id: cardStandIns.oracleId, hash: cardStandIns.inputHash }).from(cardStandIns)).map((r) => [r.id, r.hash]));
  const ledger = await ours();
  const asked = ledger.map((i) => ({ oracleId: i.asked[0], open: isOpen(i), failed: i.status === "failed" || i.status === "expired" }));
  const catalog = await loadCatalog();
  const dear = catalog.from(READ_FROM_CENTS);
  const requests = cardsToAsk(dear, stored, hashOf, asked).flatMap((card) => {
    const list = catalog.shortlist(card.oracleId) ?? [];
    const user = readUser(card, list);
    const chars = READ_SYSTEM.length + user.length;
    return [{ card, list, user, worst: worstUsd(chars, rates), likely: likelyUsd(chars, rates) }];
  });
  const spent = spentUsd(ledger.map((i) => ({ ...i, askedCards: 1 })), opts.runId, rates, worstUsd(120_000, rates));
  const wave = waveOf(requests, cap - spent);
  log(`${opts.spend ? "SPEND" : "DRY RUN"} ${opts.runId}, ${READ_MODEL}: ${dear.length} cards at $${READ_FROM_CENTS / 100} or more, ${requests.length} to read, about ${usd(requests.reduce((n, r) => n + r.likely, 0))} in all`);
  log(`  spent ${usd(spent)} of the ${usd(cap)} cap; this wave ${wave.length}, at most ${usd(wave.reduce((n, r) => n + r.worst, 0))}`);
  if (requests.length === 0) return EXIT_DONE;
  if (!opts.spend) return EXIT_DONE;
  if (wave.length === 0) { log(`STOPPED at the cap: ${requests.length} cards are left to the rules`); return isWeeklyRun(opts.runId) ? EXIT_DONE : EXIT_STOP; }

  const calls = await opts.modelCalls();
  if (calls.state !== "on") { log(calls.line); return calls.state === "off" ? EXIT_DONE : EXIT_STOP; }

  const intents = wave.map(({ card, list }) => {
    const customId = `si${asked.filter((a) => a.oracleId === card.oracleId).length + 1}-${card.oracleId}`;
    return {
      intentKey: customId, customId, runId: opts.runId, model: READ_MODEL, asked: [card.oracleId], status: "intended", promptVersion: READ_PROMPT_VERSION,
      askedHashes: { [card.oracleId]: hashOf(card), [LIST]: list.map((c) => c.oracleId).join(" ") },
    };
  });
  const mine = inArray(cardLabelBatches.intentKey, intents.map((i) => i.intentKey));
  await db.insert(cardLabelBatches).values(intents);
  let batch: Anthropic.Messages.MessageBatch;
  try {
    batch = await opts.client.create({
      requests: wave.map(({ user }, i) => ({
        custom_id: intents[i].customId,
        params: buildParams({ model: READ_MODEL, system: READ_SYSTEM, user, maxTokens: READ_MAX_TOKENS, schema: READ_SCHEMA }, { effort: "medium" }),
      })),
    }, { maxRetries: 0 });
  } catch (err) {
    // A 4xx refused the whole batch and billed nothing. Anything else may have been accepted, so its intents wait for a look.
    const status = (err as { status?: number }).status ?? 0;
    if (status >= 400 && status < 500) await db.update(cardLabelBatches).set({ status: "abandoned" }).where(mine);
    throw err;
  }
  await db.update(cardLabelBatches).set({ batchId: batch.id, status: "submitted", submittedAt: new Date() }).where(mine);
  log(`sent ${wave.length} request(s). Run again to collect.`);
  return EXIT_MORE_WORK;
}

/** How many cards have a stored list, for the run's last line. */
export const storedCount = async (): Promise<number> => (await db.select({ n: count() }).from(cardStandIns))[0].n;
