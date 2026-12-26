/**
 * Throwaway, never merged: less obvious ways to play the 100 most built commanders. Two batches: ideas, then a check of each
 * against the real rules text of every card it names. Staging read-only; nothing is written. Dry without --spend.
 * Logs are public: they carry counts, the report leaves sealed. A batch id passed with --resume is collected, never sent again.
 */
import "../lib/env.mjs";

import Anthropic from "@anthropic-ai/sdk";
import { parseArgs } from "node:util";
import { sql } from "drizzle-orm";
import { z } from "zod";

import { batchCostMicroUsd } from "../../src/lib/model/prices";
import { API_BASE_URL } from "./lib/batch.mjs";
import { buildParams, type Params, parseReply } from "./lib/request.mjs";
import { sealed, sealKeyOf } from "./lib/seal.mjs";
import { isDryRun, SPEND_OPTIONS } from "./lib/spend-flag.mjs";

const SETS: Record<string, string[]> = {
  trial: ["Krenko, Mob Boss", "Zhulodok, Void Gorger", "Kaalia of the Vast"],
  first: ["Y'shtola, Night's Blessed", "Edgar Markov", "Atraxa, Praetors' Voice", "Nekusar, the Mindrazer", "Muldrotha, the Gravetide"],
};
// Commanders outside the most built 100. A pair is "first + second".
const EXTRA = ["Jace, Multiverse Architect", "Tovolar, Dire Overlord // Tovolar, the Midnight Scourge", "Brago, King Eternal", "Clavileño, First of the Blessed", "Kratos, God of War", "Myrel, Shield of Argive", "Dogmeat, Ever Loyal", "Marwyn, the Nurturer", "Rootha, Mastering the Moment", "Baral, Chief of Compliance", "Zul Ashur, Lich Lord", "Thorin Oakenshield", "Kratos, Stoic Father + Atreus, Impulsive Son"];
const MODEL = "claude-opus-5-5";
const { values: args } = parseArgs({ options: { ...SPEND_OPTIONS, set: { type: "string", default: "trial" }, resume: { type: "string", default: "" }, seal: { type: "string", default: "" }, cap: { type: "string", default: "1" } } });
const CAP_USD = Number(args.cap);
const [resumeIdeas = "", resumeCheck = ""] = args.resume.split(",").map((x) => x.trim());

const kind = z.enum(["build", "add"]);
const role = z.enum(["strategy", "win", "layer", "flex", "defense"]);
const card = z.object({ name: z.string(), job: z.string() });
const ideasSchema = z.object({ ideas: z.array(z.object({
  name: z.string(), pitch: z.string(), commanderText: z.string(), why: z.string(), turns: z.string(), kind, role, cards: z.array(card), early: z.string(),
  backups: z.array(z.object({ card: z.string(), instead: z.array(z.string()) })), opponents: z.string(), wins: z.string(), catch: z.string(), usualOverlap: z.string(),
})) });
const checkSchema = z.object({ ideas: z.array(z.object({
  n: z.number().int(), verdict: z.enum(["keep", "fix", "drop"]), mistakes: z.array(z.string()),
  opponents: z.string(), sound: z.boolean(), kind, role, kindReason: z.string(), hinge: z.string().nullable(), early: z.string(),
  name: z.string().nullable(), pitch: z.string().nullable(), why: z.string().nullable(), turns: z.string().nullable(), wins: z.string().nullable(), catch: z.string().nullable(), cards: z.array(card).nullable(),
})) });

const KIND_RULES = `There are two honest kinds of idea:
- "build": the main strategy of a deck. Most of its 60 or so nonland cards can serve it, there are enough good cards in these colors to fill those slots, it has its own way to win, and it still works in the games where any one card other than the commander never shows up, because other cards do the same job.
- "add": five to ten cards that slot into a deck this commander already leads and give it a second angle or another way to win, while the main strategy stays as it is. This is just as welcome, but it must not be sold as a whole strategy.
A plan that stops without one particular card other than the commander is "add" at most, unless cards that truly replace it are named. A clever way to end the game is not a strategy by itself: it is "add".
"role" says what the idea gives the player: "strategy" for every "build"; for "add", "win" (another way to win), "layer" (makes the main plan stronger or more interesting), "flex" (gives a deck options when its usual draws are slow or awkward) or "defense" (keeps you safe while the deck does its thing).`;
const TABLE_RULES = `Play it out against three opponents who want to win. What does each one do the turn after they see it? Consider what they do with anything you give them, borrow from them or leave with them, whom they attack, how much it costs you in mana and time while they develop, and what happens when your key piece or your commander is removed.
Then play the games where the key cards have not shown up by turn six. If the plan asks you to hold back until they do (a small board, creatures kept home, mana held up), you are exposed in those games; and if playing normally until then makes the key cards hurt you, that is a flaw in the plan.
Count the mana too: cards of five or more mana are few in a plan that works, and one built on them needs its ramp or a way around their cost. Notice when one common kind of answer (artifact removal, graveyard hate, a board wipe) takes the whole plan apart.`;

const IDEAS_SYSTEM = `You are a veteran Magic: The Gathering Commander deckbuilder, known for decks that make a table say "wait, that works?". You are given a commander, how most players already build it, and the cards most of its decks play. Find ways to play this commander that most of its players have not considered.

Look for them in the commander's own words. Ask of each line of its text:
- Who does it count, and could that be someone other than you? "Each player", "that player", "a creature" may reach further than people use it.
- What does it check, and is there a cheap or strange way to meet that check?
- What if you did the opposite of what it seems to want, or leaned on its drawback?
- What does it do to cards nobody thinks to point it at: cards you give away, cards you borrowed, face-down cards, lands, tokens, your own spells, cards with a drawback?
- What does it make free, repeatable or safe that is normally none of those?
- What kind of deck would it lead if you ignored its most popular theme?

Rules:
- Look for a "build" first: a whole deck few people would think to lead with this commander. When it honestly supports one, that is your first idea, and its cards show the deck's shape. Do not force one, and do not call an addition a "build".
- Give up to three ideas, best first. Give fewer, or an empty list, when the commander does not honestly offer more. They must differ from each other.

${KIND_RULES}

${TABLE_RULES} A plan with no answer to that is not finished: put the cards that answer it into the plan, or drop the idea.

- An idea on the USUAL PLANS list, or a small twist on one, is not an idea. A plan is still welcome when its cards are popular but the plan is not.
- It must win games at a casual table, and it must need THIS commander: if another commander does the same job as well, drop it.
- Use only real, Commander-legal cards inside the commander's color identity. Never rely on a card you do not remember exactly.
- Think through the rules step by step before you commit: timing, whose turn, who controls and owns what, cast against put onto the battlefield, mana value against mana spent.

For each idea give: "name", three to eight plain words; "pitch", one sentence; "commanderText", the exact words of the commander it turns on; "why", two or three plain sentences on why it works, for a player who would not see it alone; "turns", how a game goes, in two sentences; "kind", "build" or "add"; "role"; "cards", what each does in this plan, ten to fourteen for "build" and five to eight for "add", the ones that protect the plan or keep opponents off you included, and a cheaper card in place of one over about $20 where one does the job; "early", in one or two sentences what you do, and what keeps you safe, before the key cards arrive; "backups", for each card the plan would stop without, the cards that do its job instead ([] when there is none); "opponents", in one or two sentences what opponents will do about it and what in the plan answers that; "wins", how it ends the game; "catch", the honest weakness, naming the kind of answer that hurts it most and any heavy mana cost; "usualOverlap", which usual plan it is nearest and how it differs. Write plainly, in American English.`;

const CHECK_SYSTEM = `You are a strict Magic: The Gathering rules judge and an experienced Commander player. You are given a commander and ideas for less obvious ways to play it, with the real rules text of every card each idea names. Players will read what you return, so every sentence must be true. For each idea n:
- Go through it claim by claim against the texts: what each card does, its cost, type, colors, power and toughness, who is affected (you or everyone), timing, control and ownership, targeting, cast against put onto the battlefield. First, for each ability of the commander the idea leans on, settle where the commander must be for it to work and what it costs to get there; an idea that leans on it without saying so has a mistake, and its text must say it. Check whether a card in the plan would hurt the plan itself.
- "mistakes": every claim that is false, or that leaves out something a player must know for the plan to work, one short sentence each; [] when there are none. Do not list matters of taste, power level or style.
- ${TABLE_RULES} "opponents": what they will do and what in the plan answers it, in one or two sentences. "sound": false when nothing in the plan answers it and it would cost you the game more often than not.
- Judge the kind yourself, whatever the idea calls itself. ${KIND_RULES} "kind", "role", "kindReason" (one sentence), and "hinge": the one card other than the commander the plan stops without, or null.
- "verdict": "keep" when there are no mistakes; "fix" when the core of the plan works and the text can be made true; "drop" only when the main interaction does not work under the rules.
- "early": what the player does, and what keeps them safe, before the key cards arrive, true to the texts, in one or two sentences.
- "name", "pitch", "why", "turns", "wins", "catch" and "cards": null for each one that is already true as written. Otherwise the whole field as players should read it: change only what a mistake touches, and leave the rest word for word. For "cards" give the whole list again. Leave out any card marked NOT PLAYABLE HERE and any that does not do its job. Add no new cards.
Write plainly, in American English.`;

type Idea = z.infer<typeof ideasSchema>["ideas"][number];
type Card = { oracleId: string; name: string; mana_cost: string | null; type_line: string; oracle_text: string | null; color_identity: string[]; commander_legal: boolean };
type Commander = Card & { partner?: Card; deck_count: number; tags: { label: string; count: number }[] };
const one = (t: string | null) => (t ?? "").replace(/\s+/g, " ").trim();

process.env.THE_99_NEON_STAGING_DIRECT = process.env.THE_99_NEON_STAGING_DIRECT?.replace("-pooler.", ".");
const { connectStaging } = await import("./lib/staging.mjs");
const db = await connectStaging();
const columns = sql`c.oracle_id as "oracleId", c.name, c.mana_cost, c.type_line, c.oracle_text, c.color_identity, c.commander_legal, s.deck_count, s.tags from cards c join commander_support s on s.commander_oracle_id = c.oracle_id`;
const top = (await db.execute(sql`select ${columns} where c.commander_legal and s.deck_count > 0 order by s.deck_count desc limit 100`)).rows as Commander[];
async function extra(): Promise<Commander[]> {
  const names = EXTRA.flatMap((n) => n.split(" + "));
  const found = (await db.execute(sql`select ${columns} where c.commander_legal and c.name in (${sql.join(names.map((n) => sql`${n}`), sql`, `)})`)).rows as Commander[];
  return EXTRA.map((n) => {
    const [first, second] = n.split(" + ").map((x) => found.find((c) => c.name === x));
    if (!first || (n.includes(" + ") && !second)) throw new Error(`no such commander (${EXTRA.indexOf(n) + 1})`);
    // A pair's own tags are not stored, and either half's alone would mislead.
    return second ? { ...first, partner: second, color_identity: [...new Set([...first.color_identity, ...second.color_identity])], tags: [] } : first;
  });
}
// 82 is what fits under $15 at the 16 cents measured.
const commanders = args.set === "extra" ? await extra() : top.filter((c) => (SETS[args.set] ? SETS[args.set].includes(c.name) : !Object.values(SETS).flat().includes(c.name))).slice(0, 82);
console.log(`${commanders.length} commanders, cap $${CAP_USD}`);

const card1 = (c: Card, pt: string) => `${c.name} | ${c.mana_cost ?? ""} | ${c.type_line}${pt} | ${one(c.oracle_text)}`;
const line = (c: Commander, pt = (_: string) => "") => `${c.partner ? "Two commanders lead this deck together.\n" : ""}Color identity ${c.color_identity.join("") || "colorless"}\n${[c, ...(c.partner ? [c.partner] : [])].map((x) => card1(x, pt(x.name))).join("\n")}`;
const usual = (c: Commander) => c.tags?.length ? `USUAL PLANS (of ${c.deck_count} decks, how many are tagged so)\n${c.tags.slice(0, 12).map((t) => `${t.label} ${t.count}`).join(", ")}` : "USUAL PLANS\nNot recorded; read them off the most played cards.";

const requests: { id: string; params: Params }[] = [];
for (const c of commanders) {
  const [a, b] = [c.oracleId, c.partner?.oracleId ?? ""].sort();
  const played = (await db.execute(c.partner ? sql`select c.name from commander_pair_support_cards s join cards c on c.oracle_id = s.oracle_id where s.commander_oracle_id = ${b} and s.partner_oracle_id = ${a} or s.commander_oracle_id = ${a} and s.partner_oracle_id = ${b} order by s.position limit 60` : sql`select c.name from commander_support_cards s join cards c on c.oracle_id = s.oracle_id where s.commander_oracle_id = ${c.oracleId} and c.type_line not like 'Basic%' order by s.inclusion desc nulls last limit 60`)).rows as { name: string }[];
  const user = `COMMANDER\n${line(c)}\n\n${usual(c)}\n\nMOST PLAYED CARDS\n${played.map((x) => x.name).join(", ")}`;
  requests.push({ id: c.oracleId, params: buildParams({ model: MODEL, system: IDEAS_SYSTEM, user, maxTokens: 28_000, schema: ideasSchema }, { effort: "medium" }) });
}
if (isDryRun(args)) { console.log(`dry run: ${requests.length} requests built, about ${Math.round(JSON.stringify(requests).length / 1000)}K characters`); process.exit(0); }

const sealKey = sealKeyOf(args.seal);
if (!sealKey) throw new Error("no key to seal the report to");
const api = new Anthropic({ maxRetries: 4, baseURL: API_BASE_URL }).messages.batches;

async function batch(label: string, resume: string, build: () => Promise<typeof requests> | typeof requests) {
  let id = resume;
  if (!id) {
    const reqs = await build();
    // Never retried: a connection lost after the server took the batch would bill a second one.
    id = (await api.create({ requests: reqs.map((r) => ({ custom_id: r.id, params: r.params })) }, { maxRetries: 0 })).id;
    console.log(`${label} batch ${id}: ${reqs.length} sent`);
  }
  for (let last = ""; ;) {
    const b = await api.retrieve(id).catch(() => null);
    const now = b ? `${label} ${b.processing_status} ${JSON.stringify(b.request_counts)}` : last;
    if (now !== last) console.log(now);
    last = now;
    if (b?.processing_status === "ended") break;
    await new Promise((r) => setTimeout(r, 30_000));
  }
  const got = new Map<string, Anthropic.Message>();
  const t = { inTokens: 0, outTokens: 0, cacheWriteTokens: 0, cacheReadTokens: 0 };
  let failed = 0;
  for await (const e of await api.results(id)) {
    if (e.result.type !== "succeeded") { failed++; continue; }
    got.set(e.custom_id, e.result.message);
    t.inTokens += e.result.message.usage.input_tokens;
    t.outTokens += e.result.message.usage.output_tokens;
  }
  const usd = batchCostMicroUsd(MODEL, t) / 1e6;
  console.log(`${label}: ${got.size} back, ${failed} failed, ${t.inTokens} in, ${t.outTokens} out, $${usd.toFixed(2)}`);
  return { got, usd };
}

const first = await batch("ideas", resumeIdeas, () => requests);
type Row = { c: Commander; ideas: Idea[]; facts: { name: string; found: boolean; legal: boolean; inColors: boolean; inclusion: number | null }[]; user: string };
const rows: Row[] = [];
for (const c of commanders) {
  const m = first.got.get(c.oracleId);
  const p = m ? parseReply(ideasSchema, m) : null;
  if (!p?.ok) { console.log(`#${commanders.indexOf(c) + 1}: no usable ideas reply`); continue; }
  const ideas = p.value.ideas;
  if (!ideas.length) { rows.push({ c, ideas, facts: [], user: "" }); continue; }
  const names = [...new Set(ideas.flatMap((i) => [...i.cards.map((x) => x.name), ...i.backups.flatMap((b) => b.instead)]))];
  const list = sql.join(names.map((n) => sql`${n}`), sql`, `);
  const found = (await db.execute(sql`select c.oracle_id as "oracleId", c.name, c.mana_cost, c.type_line, c.oracle_text, c.color_identity, c.commander_legal, (select max(inclusion) from commander_support_cards s where s.oracle_id = c.oracle_id and s.commander_oracle_id = ${c.oracleId}) as inclusion from cards c where c.name in (${list}) or split_part(c.name, ' // ', 1) in (${list}) order by c.commander_legal desc`)).rows as (Card & { inclusion: number | null })[];
  const cardOf = (n: string) => found.find((r) => r.name === n) ?? found.find((r) => r.name.split(" // ")[0] === n);
  const facts = names.map((n) => { const x = cardOf(n); return { name: n, found: !!x, legal: x?.commander_legal === true, inColors: !!x && x.color_identity.every((k) => c.color_identity.includes(k)), inclusion: x?.inclusion ?? null }; });
  const stats: { name: string; power?: string; toughness?: string; card_faces?: { power?: string; toughness?: string }[] }[] = [];
  const asked = [c.name, ...(c.partner ? [c.partner.name] : []), ...names];
  for (let k = 0; k < asked.length; k += 75) {
    const res = await fetch("https://api.scryfall.com/cards/collection", { method: "POST", headers: { "Content-Type": "application/json", "User-Agent": "strategy-check/1.0", Accept: "application/json" }, body: JSON.stringify({ identifiers: asked.slice(k, k + 75).map((n) => ({ name: n.split(" // ")[0] })) }) });
    if (!res.ok) throw new Error(`scryfall ${res.status}`);
    stats.push(...((await res.json()) as { data: typeof stats }).data);
    await new Promise((r) => setTimeout(r, 120));
  }
  const pt = (n: string) => {
    const x = stats.find((s) => s.name === n || s.name.startsWith(`${n} //`));
    const faces = x?.power ? [x] : (x?.card_faces ?? []).filter((f) => f.power);
    return faces.length ? ` | ${faces.map((f) => `${f.power}/${f.toughness}`).join(" // ")}` : "";
  };
  const texts = names.map((n, k) => { const x = cardOf(n); return x ? `${n} | ${x.mana_cost ?? ""} | ${x.type_line}${pt(n)} | ${one(x.oracle_text)}${facts[k].legal && facts[k].inColors ? "" : " | NOT PLAYABLE HERE"}` : `${n} | NO SUCH CARD | NOT PLAYABLE HERE`; });
  rows.push({ c, ideas, facts, user: `COMMANDER\n${line(c, pt)}\n\n${usual(c)}\n\nIDEAS\n${ideas.map((x, k) => `${k + 1}. ${JSON.stringify(x)}`).join("\n\n")}\n\nCARD TEXTS\n${texts.join("\n")}` });
}

// The ideas' real cost is known now. A check came to 4.2 cents over the first five.
const planned = () => 0.045;
let left = CAP_USD - first.usd;
const toCheck = rows.filter((r) => { if (!r.ideas.length) return false; left -= planned(); return left >= 0; });
console.log(`${toCheck.length} of ${rows.filter((r) => r.ideas.length).length} fit under the cap for checking`);
const second = await batch("check", resumeCheck, () => toCheck.map((r) => ({ id: r.c.oracleId, params: buildParams({ model: MODEL, system: CHECK_SYSTEM, user: r.user, maxTokens: 14_000, schema: checkSchema }, { effort: "low" }) })));

let bad = 0;
for (const r of rows) {
  const m = second.got.get(r.c.oracleId);
  const p = m ? parseReply(checkSchema, m) : null;
  const check = p?.ok ? p.value.ideas : [];
  if (r.ideas.length && !check.length) bad++;
  console.log(sealed({ rank: top.findIndex((c) => c.oracleId === r.c.oracleId) + 1, name: r.c.partner ? `${r.c.name} + ${r.c.partner.name}` : r.c.name, ideas: r.ideas, check, facts: r.facts }, sealKey));
}
console.log(`done: ${rows.length} commanders, ${bad} unchecked, total $${(first.usd + second.usd).toFixed(2)} of $${CAP_USD}`);
process.exit(0);
