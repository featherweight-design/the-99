/**
 * Note to themes, measured (guided build PR 3, MEASURE ONLY): would a small model turning a long player note into creature
 * types beat the shipped lookup (`creatureTypesNamed`, PR 2) on fuzzy notes ("sea creatures", "things from the deep")?
 *
 * Nothing here ships. The script reads no database and writes nothing: its notes are the fixture below (SYNTHETIC unless
 * `--notes-file` supplies real ones), so no production or staging row is touched. The cap is enforced in code: before every
 * call, spend so far plus that call's worst case must stay under `--max-usd` (default 3), else the script stops.
 *
 * DRY RUN BY DEFAULT: builds every prompt, prints token estimates and the projected cost, calls nothing.
 * `--live` calls the model (needs ANTHROPIC_API_KEY via scripts/lib/env.mjs).
 *
 *   pnpm measure:note-themes                         # dry run
 *   pnpm measure:note-themes --live --max-usd 3      # the measurement
 *   --notes-file path.json   [{ "id": "...", "note": "...", "expected": ["Shark", ...] }, ...]
 */
import "./lib/env.mjs";
import { readFileSync } from "node:fs";
import { z } from "zod";
import { callModel } from "../src/lib/model/client";
import { costMicroUsd, worstCaseMicroUsd } from "../src/lib/model/prices";
import { PLAYER_TEXT_SYSTEM_RULE, playerText } from "../src/lib/model/player-text";
import { CREATURE_TYPES } from "../src/lib/strategy/creature-types.generated";
import { creatureTypesNamed } from "../src/lib/guided/note-themes";
import { DIRECTION_MAX_CHARS } from "../src/lib/guided/constants";

/** The cheapest model in `RATES`: mapping a note onto a closed list is a small classification, not reasoning. */
const MODEL = "claude-haiku-5-5";
/** Room for the reply AND any reasoning the model bills as output: 120 truncated 10 of 14 replies in the first run. */
const MAX_TOKENS = 1500;
const TYPES_MAX = 6;

const args = process.argv.slice(2);
const flag = (name: string, fallback: string) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};
const LIVE = args.includes("--live");
const MAX_USD = Number(flag("max-usd", "3"));
if (!Number.isFinite(MAX_USD) || MAX_USD <= 0) { console.error("--max-usd must be a positive number"); process.exit(1); }

type Fixture = { id: string; note: string; expected: string[] };
/** SYNTHETIC notes, written for this measurement, each hand-labeled with the types a player would expect. */
const SYNTHETIC: Fixture[] = [
  { id: "sharks-direct", note: "Captain Howler is my commander and I want this to be a real Shark deck. I keep drawing four or five sharks in a hundred cards and it feels bad. More sharks please, and keep the sea theme going.", expected: ["Shark"] },
  { id: "sea-fuzzy", note: "Something from the ocean: big things lurking in the deep, tentacles, fins, whatever lives in the sea. I do not care which exact creature type as long as it feels like a trip to the bottom of the ocean.", expected: ["Fish", "Octopus", "Kraken", "Leviathan", "Shark", "Whale", "Crab", "Serpent"] },
  { id: "graveyard-fuzzy", note: "I love a deck full of the walking dead, bones and rot and things that crawl out of graves. Skeletons, ghouls, that sort of thing. Please do not turn it into a vampire deck.", expected: ["Zombie", "Skeleton", "Spirit", "Horror"] },
  { id: "woodland-fuzzy", note: "Cozy woodland vibes: little furry critters, squirrels and mice and rabbits and the like, maybe a few birds. A forest where everybody is small and brave.", expected: ["Squirrel", "Mouse", "Rabbit", "Bird", "Rat", "Elf"] },
  { id: "dragons-direct", note: "I want dragons. Lots of dragons, big ones, and I will accept a few drakes. Do not cut my two owned dragons, they were a gift.", expected: ["Dragon", "Drake"] },
  { id: "negation", note: "Soldiers and knights marching together, a proper army. No goblins and no zombies, I have enough of those in other decks. Keep the commander tags I attached and the cards from the box I like.", expected: ["Soldier", "Knight"] },
  { id: "no-creature-theme", note: "I just want a smooth mana base and good removal. No theme at all, no particular creatures, just a deck that works and does not fall over in the late game.", expected: [] },
  { id: "everyday-word", note: "Please keep the walls and the spirit of the deck: defensive, slow, a fortress that wins late. A moat, a gate, nothing fancy, and a few big stompers behind it.", expected: ["Wall"] },
  { id: "long-buried-shark", note: "So this is the deck I bring to the shop on Fridays and honestly it has been a mixed bag. The mana is fine, I replaced a couple of lands last month and the curve feels okay, and my friend keeps saying I should add more draw but I disagree. What actually bugs me is that the whole point was the fish-and-fin angle, the thing with the big toothy ones that bite, and most games I only see one or two of them. Everything else can change, I just want the toothy swimmers to show up more.", expected: ["Shark", "Fish"] },
  { id: "long-two-themes", note: "Two things matter to me here. First, I want the pirates and their crew to be the heart of it, buccaneers, corsairs, the whole gang on deck. Second, and this is a smaller thing, I would love to see some of the parrots and other birds riding on the shoulders. Please do not mess with my treasure cards, I like those where they are, and keep my budget low because I am saving up for a different deck. The rest is up to you.", expected: ["Pirate", "Bird"] },
  { id: "long-lookup-blind", note: "I run this at a casual table with friends who all play huge, scary stuff, so I want my deck to feel like a stampede of enormous prehistoric monsters, the kind you see in museums with giant skeletons and roaring. Thunder lizards, essentially. Nothing small. The commander is already great at making things bigger so lean into that. Also my wife gave me two of the cards for my birthday so those should stay no matter what.", expected: ["Dinosaur", "Beast"] },
  { id: "long-negated-buried", note: "I have been playing for about six years and my last three decks were all slivers, which burned me out, so please no slivers this time and definitely not a changeling pile either. Instead I want to try something with elves, proper forest elves with bows, the sort of deck where the elves do all the work and the rest of the deck just supports them. I also like druids and shamans if they are elven.", expected: ["Elf", "Druid", "Shaman", "Archer"] },
  { id: "long-no-theme-rambling", note: "My kid picked this commander because he likes the art, and I am trying to make it playable for him without making it mean. No infinite combos, no stax, nothing that locks him out, and I would rather not have a lot of counterspells because he gets upset. Keep it friendly, with a bit of ramp and some fun big spells at the top. We play on Sundays at the kitchen table and everyone is a beginner.", expected: [] },
  { id: "long-fuzzy-celestial", note: "I want the deck to feel holy and radiant, like a choir of winged guardians swooping down to protect the little guys. Think messengers from above, bright lights, divine soldiers, that kind of vibe. I do not care about exact card names. It should look beautiful on the table and make my opponents feel a little guilty for attacking me.", expected: ["Angel", "Cleric", "Soldier", "Spirit"] },
];

const notesFile = flag("notes-file", "");
const fixtureSchema = z.array(z.object({ id: z.string().min(1), note: z.string().min(1), expected: z.array(z.string()) })).min(1)
  .refine((xs) => new Set(xs.map((x) => x.id)).size === xs.length, "duplicate ids");
const fixtures: Fixture[] = notesFile ? fixtureSchema.parse(JSON.parse(readFileSync(notesFile, "utf8"))) : SYNTHETIC;
console.log(`notes: ${notesFile ? `file ${notesFile}` : "SYNTHETIC fixture (not a player's real notes)"}, ${fixtures.length}`);

const SYSTEM = [
  "You turn a player's note about the Commander deck they want into creature types.",
  `Reply with JSON {"types": [...]}: up to ${TYPES_MAX} creature types the note is asking for, most wanted first, each copied exactly from the list below.`,
  "Read fuzzy wording as the types it points at (sea creatures: Shark, Fish, Whale, Octopus and so on). Leave out any type the note turns down, and reply {\"types\": []} when the note names no creature theme.",
  `Creature types: ${CREATURE_TYPES.join(", ")}`,
  PLAYER_TEXT_SYSTEM_RULE,
].join("\n");
const buildUser = (note: string) => playerText("Player note", note, DIRECTION_MAX_CHARS);
const reply = z.object({ types: z.array(z.string()).max(TYPES_MAX) });

const tokens = (s: string) => Math.ceil(s.length / 3);
const WORST = worstCaseMicroUsd(MODEL, tokens(SYSTEM) + tokens("x".repeat(DIRECTION_MAX_CHARS)) + 60, MAX_TOKENS) / 1e6;
const known = new Set<string>(CREATURE_TYPES);

console.log(`${LIVE ? "LIVE" : "DRY RUN"}: model ${MODEL}, cap $${MAX_USD.toFixed(2)}, worst case per call $${WORST.toFixed(5)}, note cap ${DIRECTION_MAX_CHARS} chars`);
let inTok = 0;
for (const f of fixtures) {
  const t = tokens(SYSTEM) + tokens(buildUser(f.note));
  inTok += t;
  console.log(`- ${f.id}: ~${t} input tokens, ${f.note.length} chars, expected [${f.expected.join(", ")}]`);
}
const projected = costMicroUsd(MODEL, { inputTokens: inTok, outputTokens: fixtures.length * 40, cacheReadTokens: 0, cacheWriteTokens: 0 }) / 1e6;
console.log(`system prompt ~${tokens(SYSTEM)} tokens. Total input ~${inTok} tokens over ${fixtures.length} calls. Projected cost about $${projected.toFixed(5)} (reply ~40 tokens each; reasoning bills as output, so the live figure runs higher); worst case, every call at the ceiling with both attempts, $${(fixtures.length * WORST).toFixed(5)}.`);
if (!LIVE) process.exit(0);

type Row = { id: string; exp: string[]; lookup: string[]; model: string[]; invalid: string[] };
const rows: Row[] = [];
let spent = 0;
let failed = 0;
let skipped = 0;
for (const [i, f] of fixtures.entries()) {
  if (spent + WORST >= MAX_USD) { skipped = fixtures.length - i; console.log(`cap reached: spent $${spent.toFixed(5)} plus worst case $${WORST.toFixed(5)} would pass $${MAX_USD.toFixed(2)}; stopping, ${skipped} note(s) not run`); break; }
  const out = await callModel({ model: MODEL, system: SYSTEM, user: buildUser(f.note), maxTokens: MAX_TOKENS, effort: "low", schema: reply, deadlineMs: 30_000 });
  const usd = out.usage ? costMicroUsd(MODEL, out.usage) / 1e6 : 0;
  spent += usd;
  // A failed call is not an answer: counted and left out of the scores, never scored as "no types".
  if (!out.ok) { failed++; console.log(`  ${f.id}: FAILED ${out.errorClass} $${usd.toFixed(5)}, left out of the scores`); continue; }
  const got = [...new Set(out.value.types)];
  rows.push({ id: f.id, exp: f.expected, lookup: creatureTypesNamed(f.note), model: got.filter((t) => known.has(t)), invalid: got.filter((t) => !known.has(t)) });
  console.log(`  ${f.id}: ok $${usd.toFixed(5)} (total $${spent.toFixed(5)})`);
}

const score = (got: string[], exp: string[]) => {
  const hit = got.filter((t) => exp.includes(t)).length;
  return { any: exp.length === 0 ? got.length === 0 : hit > 0, recall: exp.length ? hit / exp.length : 1, precision: got.length ? hit / got.length : exp.length === 0 ? 1 : 0 };
};
console.log("\nid | expected | lookup | model | model invalid");
// "model@2" is the model's first two types: the lookup is capped at NOTE_TYPES_MAX (2), so this is the like-for-like recall.
const agg = { lookup: { any: 0, r: 0, p: 0 }, model: { any: 0, r: 0, p: 0 }, "model@2": { any: 0, r: 0, p: 0 } };
for (const r of rows) {
  const exp = r.exp;
  for (const [k, got] of [["lookup", r.lookup], ["model", r.model], ["model@2", r.model.slice(0, 2)]] as const) {
    const s = score(got, exp);
    agg[k].any += s.any ? 1 : 0;
    agg[k].r += s.recall;
    agg[k].p += s.precision;
  }
  console.log(`${r.id} | ${exp.join(",") || "none"} | ${r.lookup.join(",") || "none"} | ${r.model.join(",") || "none"} | ${r.invalid.join(",") || "none"}`);
}
const n = rows.length || 1;
for (const k of ["lookup", "model", "model@2"] as const) console.log(`${k}: hit rate ${agg[k].any}/${rows.length}, mean recall ${(agg[k].r / n).toFixed(2)}, mean precision ${(agg[k].p / n).toFixed(2)}`);
console.log(`scored ${rows.length} of ${fixtures.length} notes (${failed} failed, ${skipped} not run for the cap); spent $${spent.toFixed(5)} of $${MAX_USD.toFixed(2)} cap`);
