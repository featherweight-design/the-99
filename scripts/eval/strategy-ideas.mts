/**
 * Throwaway test, never merged: does the model find less obvious ways to play a commander that are worth showing?
 * Two calls a commander: ideas, then a check of each idea against the real rules text of every card it names.
 * Staging read-only; nothing is written. Dry without --spend. Logs are public: they carry counts, the report leaves sealed.
 */
import "../lib/env.mjs";

import { createCipheriv, createDecipheriv, createPublicKey, publicEncrypt, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { gzipSync } from "node:zlib";
import { z } from "zod";

import { costMicroUsd, worstCaseMicroUsd } from "../../src/lib/model/prices";
import { acquireRunLock, readLedger, record, spent } from "./lib/ledger.mjs";
import { isDryRun, SPEND_OPTIONS } from "./lib/spend-flag.mjs";

const CAP_USD = 10; // Hugh added $5 on 2026-12-24
const COMMANDERS = ["Kratos, God of War", "Brago, King Eternal", "Krenko, Mob Boss", "Zhulodok, Void Gorger",
  "Yarok, the Desecrated", "The Ur-Dragon", "Zurgo Helmsmasher", "Muldrotha, the Gravetide", "Atla Palani, Nest Tender", "Yuriko, the Tiger's Shadow", "Baral, Chief of Compliance",
  // Picked at random, two from each popularity band
  "Arahbo, Roar of the World", "Tiamat", "Clement, the Worrywort", "Tetsuko Umezawa, Fugitive", "Hawkeye, Young Avenger", "Mathise, Surge Channeler", "Killmonger, Scourge of Wakanda", "Captain Michael Burnham"];
const IDEA_MODEL = "claude-sonnet-5-5"; // round 3: can the cheaper model write the ideas?
const CHECK_MODEL = "claude-opus-5-5";

const { values: args } = parseArgs({ options: { ...SPEND_OPTIONS, only: { type: "string", default: "" }, seal: { type: "string", default: "" }, ledger: { type: "string", default: "docs/superpowers/eval/ledger-strategy-ideas.jsonl" } } });
const wanted = args.only ? COMMANDERS.filter((n) => args.only.split("|").some((o) => n.startsWith(o.trim()))) : COMMANDERS;
if (isDryRun(args)) { console.log(`${wanted.length} commanders, cap $${CAP_USD}, spent $${spent(readLedger(args.ledger)).toFixed(2)}. Dry run.`); process.exit(0); }
const sealKey = createPublicKey(Buffer.from(args.seal, "base64").toString("utf8"));
acquireRunLock(args.ledger);
process.env.THE_99_NEON_STAGING_DIRECT = process.env.THE_99_NEON_STAGING_DIRECT?.replace("-pooler.", ".");
const { connectStaging } = await import("./lib/staging.mjs");
const db = await connectStaging();
const { sql } = await import("drizzle-orm");
const { callModel } = await import("../../src/lib/model/client");

const ideasSchema = z.object({ ideas: z.array(z.object({
  name: z.string(), pitch: z.string(), commanderText: z.string(), why: z.string(), turns: z.string(), cards: z.array(z.object({ name: z.string(), job: z.string() })), wins: z.string(), catch: z.string(), usualOverlap: z.string(),
})) });
const checkSchema = z.object({ ideas: z.array(z.object({
  n: z.number().int(), verdict: z.enum(["keep", "fix", "drop"]), mistakes: z.array(z.string()),
  pitch: z.string(), why: z.string(), turns: z.string(), wins: z.string(), catch: z.string(),
  cards: z.array(z.object({ name: z.string(), job: z.string() })),
})) });

const IDEAS_SYSTEM = `You are a veteran Magic: The Gathering Commander deckbuilder, known for decks that make a table say "wait, that works?". You are given a commander, how most players already build it, and the cards most of its decks play. Find ways to play this commander that most of its players have not considered.

Look for them in the commander's own words. Ask of each line of its text:
- Who does it count, and could that be someone other than you? "Each player", "that player", "a creature" may reach further than people use it.
- What does it check, and is there a cheap or strange way to meet that check?
- What if you did the opposite of what it seems to want, or leaned on its drawback?
- What does it do to cards nobody thinks to point it at: cards you give away, cards you borrowed, face-down cards, lands, tokens, your own spells, cards with a drawback?
- What does it make free, repeatable or safe that is normally none of those?
- What kind of deck would it lead if you ignored its most popular theme?

Rules:
- Give up to three ideas, best first. Give fewer, or an empty list, when the commander does not honestly offer more. Each is a whole plan a 100-card deck could be built around, not one combo or one card. They must differ from each other.
- An idea on the USUAL PLANS list, or a small twist on one, is not an idea. A plan is still welcome when its cards are popular but the plan is not.
- It must win games at a casual table, and it must need THIS commander: if another commander does the same job as well, drop it.
- Use only real, Commander-legal cards inside the commander's color identity. Never rely on a card you do not remember exactly.
- Think through the rules step by step before you commit: timing, whose turn, who controls and owns what, cast against put onto the battlefield, mana value against mana spent.

For each idea give: "name", three to eight plain words; "pitch", one sentence; "commanderText", the exact words of the commander it turns on; "why", two or three plain sentences on why it works, for a player who would not see it alone; "turns", how a game goes, in two sentences; "cards", five to seven cards with what each does in this plan; "wins", how it ends the game; "catch", the honest weakness; "usualOverlap", which usual plan it is nearest and how it differs. Write plainly, in American English.`;

const CHECK_SYSTEM = `You are a strict Magic: The Gathering rules judge and an experienced Commander player. You are given a commander and ideas for less obvious ways to play it, with the real rules text of every card each idea names. Players will read what you return, so every sentence must be true. For each idea n:
- Go through it claim by claim against the texts: what each card does, its cost, type, colors, power and toughness, who is affected (you or everyone), timing, control and ownership, targeting, cast against put onto the battlefield. First, for each ability of the commander the idea leans on, settle where the commander must be for it to work and what it costs to get there; an idea that leans on it without saying so has a mistake, and its text must say it. Check whether a card in the plan would hurt the plan itself.
- "mistakes": every claim that is false, or that leaves out something a player must know for the plan to work, one short sentence each; [] when there are none. Do not list matters of taste, power level or style.
- "verdict": "keep" when there are no mistakes; "fix" when the core of the plan works and the text can be made true; "drop" only when the main interaction does not work under the rules.
- "pitch", "why", "turns", "wins", "catch" and "cards": the idea as players should read it. Change only what a mistake touches, and leave the rest word for word. Leave out any card marked NOT PLAYABLE HERE and any that does not do its job. Add no new cards.
Write plainly, in American English.`;

// The stored ideas are encrypted in the repo; their key is a dispatch input read from the event file, so no log prints it.
type Idea = { name: string; cards: { name: string; job: string }[] };
const openKey = Buffer.from(JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH!, "utf8")).inputs.open, "base64");
const blob = Buffer.from(readFileSync("docs/superpowers/eval/ideas.enc", "utf8"), "base64");
const dec = createDecipheriv("aes-256-gcm", openKey, blob.subarray(0, 12)); dec.setAuthTag(blob.subarray(-16));
const stored = JSON.parse(Buffer.concat([dec.update(blob.subarray(12, -16)), dec.final()]).toString("utf8")) as Record<string, Idea[]>;

type Card = { oracleId: string; name: string; mana_cost: string | null; type_line: string; oracle_text: string | null; color_identity: string[]; commander_legal: boolean };
const one = (t: string | null) => (t ?? "").replace(/\s+/g, " ").trim();
let seq = 0;
async function ask<T>(label: string, model: string, system: string, user: string, maxTokens: number, effort: "low" | "medium", schema: z.ZodType<T>) {
  const worst = worstCaseMicroUsd(model, Math.ceil((system.length + user.length) / 3) + 1500, maxTokens) / 2e6; // one attempt: retryFloorMs refuses a second
  const now = spent(readLedger(args.ledger));
  if (now + worst > CAP_USD) throw new Error(`cap: spent ${now.toFixed(2)}, worst ${worst.toFixed(2)}`);
  const id = `${label}-${Date.now()}-${seq++}`;
  record(args.ledger, { at: new Date().toISOString(), runId: id, source: "pending", usd: worst, requests: 1, pending: id });
  let stop = "";
  const out = await callModel({ model, system, user, maxTokens, schema, effort, deadlineMs: 420_000, retryFloorMs: 420_000, stream: true, onResponse: (m) => { stop = `${m.stopReason} ${m.outputTokens}`; } });
  console.log(`${label.split("-").pop()}: ${stop}`);
  const usd = out.usage ? costMicroUsd(model, out.usage) / 1e6 : worst;
  record(args.ledger, { at: new Date().toISOString(), runId: id, source: "realtime:1", usd, requests: 1, settles: id });
  if (!out.ok) throw new Error(`model ${out.errorClass}`);
  return { value: out.value, usd };
}

function seal(row: unknown) {
  const key = randomBytes(32), iv = randomBytes(12), c = createCipheriv("aes-256-gcm", key, iv);
  const body = Buffer.concat([c.update(gzipSync(JSON.stringify(row))), c.final()]);
  console.log(`sealed: ${[publicEncrypt({ key: sealKey, oaepHash: "sha256" }, key), iv, c.getAuthTag(), body].map((p) => p.toString("base64")).join(".")}`);
}

async function run(name: string) {
  const [cmd] = (await db.execute(sql`select c.oracle_id as "oracleId", c.name, c.mana_cost, c.type_line, c.oracle_text, c.color_identity, c.commander_legal, s.deck_count, s.tags from cards c join commander_support s on s.commander_oracle_id = c.oracle_id where c.name = ${name}`)).rows as (Card & { deck_count: number; tags: { label: string; count: number }[] })[];
  if (!cmd) throw new Error("no such commander");
  let ideas = stored[name], ideasUsd = 0;
  if (!ideas) {
    const top = (await db.execute(sql`select c.name from commander_support_cards s join cards c on c.oracle_id = s.oracle_id where s.commander_oracle_id = ${cmd.oracleId} and c.type_line not like 'Basic%' order by s.inclusion desc nulls last limit 60`)).rows as { name: string }[];
    const a = await ask(`${name}-ideas`, IDEA_MODEL, IDEAS_SYSTEM, `COMMANDER\n${cmd.name} | ${cmd.mana_cost ?? ""} | ${cmd.type_line} | color identity ${cmd.color_identity.join("") || "colorless"} | ${one(cmd.oracle_text)}\n\nUSUAL PLANS (of ${cmd.deck_count} decks, how many are tagged so)\n${(cmd.tags ?? []).slice(0, 12).map((t) => `${t.label} ${t.count}`).join(", ")}\n\nMOST PLAYED CARDS\n${top.map((c) => c.name).join(", ")}`, 28_000, "medium", ideasSchema);
    ideas = a.value.ideas; ideasUsd = a.usd;
    if (!ideas.length) { seal({ name, ideas, check: [], facts: [], texts: [], usd: a.usd }); console.log(`${wanted.indexOf(name) + 1}: no ideas, $${a.usd.toFixed(3)}`); return; }
  }
  const names = [...new Set(ideas.flatMap((i) => i.cards.map((c) => c.name)))];
  const rows = (await db.execute(sql`select c.oracle_id as "oracleId", c.name, c.mana_cost, c.type_line, c.oracle_text, c.color_identity, c.commander_legal, (select max(inclusion) from commander_support_cards s where s.oracle_id = c.oracle_id and s.commander_oracle_id = ${cmd.oracleId}) as inclusion from cards c where c.name in (${sql.join(names.map((n) => sql`${n}`), sql`, `)}) or split_part(c.name, ' // ', 1) in (${sql.join(names.map((n) => sql`${n}`), sql`, `)}) order by c.commander_legal desc`)).rows as (Card & { inclusion: number | null })[];
  const cardOf = (n: string) => rows.find((r) => r.name === n) ?? rows.find((r) => r.name.split(" // ")[0] === n);
  const facts = names.map((n) => { const c = cardOf(n); return { name: n, found: !!c, legal: c?.commander_legal === true, inColors: !!c && c.color_identity.every((x) => cmd.color_identity.includes(x)), inclusion: c?.inclusion ?? null }; });
  const found = (await (await fetch("https://api.scryfall.com/cards/collection", { method: "POST", headers: { "Content-Type": "application/json", "User-Agent": "strategy-check/1.0", Accept: "application/json" }, body: JSON.stringify({ identifiers: [cmd.name, ...names].slice(0, 75).map((n) => ({ name: n })) }) })).json()) as { data: { name: string; power?: string; toughness?: string }[] };
  const pt = (n: string) => { const c = found.data.find((x) => x.name === n || x.name.startsWith(`${n} //`)); return c?.power ? ` | ${c.power}/${c.toughness}` : ""; };
  const texts = names.map((n) => { const c = cardOf(n); const f = facts.find((x) => x.name === n)!; return c ? `${n} | ${c.mana_cost ?? ""} | ${c.type_line}${pt(n)} | ${one(c.oracle_text)}${f.legal && f.inColors ? "" : " | NOT PLAYABLE HERE"}` : `${n} | NO SUCH CARD`; });
  const b = await ask(`${name}-check`, CHECK_MODEL, CHECK_SYSTEM, `COMMANDER\n${cmd.name} | ${cmd.mana_cost ?? ""} | ${cmd.type_line}${pt(cmd.name)} | ${one(cmd.oracle_text)}\n\nIDEAS\n${ideas.map((x, k) => `${k + 1}. ${JSON.stringify(x)}`).join("\n\n")}\n\nCARD TEXTS\n${texts.join("\n")}`, 12_000, "low", checkSchema);
  seal({ name, ideas, check: b.value.ideas, facts, texts, ideasUsd, usd: b.usd });
  console.log(`${wanted.indexOf(name) + 1}: ${b.value.ideas.map((x) => `${x.verdict}/${x.mistakes.length}`).join(" ")}, ideas $${ideasUsd.toFixed(3)}, check $${b.usd.toFixed(3)}`);
}

const queue = [...wanted];
let failures = 0;
await Promise.all(Array.from({ length: 4 }, async () => {
  for (let n = queue.shift(); n; n = queue.shift()) {
    try { await run(n); } catch (err) { failures++; const m = err instanceof Error ? err.message : ""; console.log(`${wanted.indexOf(n) + 1} FAILED: ${/^(cap|model|no such)/.test(m) ? m : err instanceof Error ? err.name : "unknown"}`); }
  }
}));
console.log(`ledger $${spent(readLedger(args.ledger)).toFixed(2)} of $${CAP_USD}`);
process.exit(failures ? 1 : 0);
