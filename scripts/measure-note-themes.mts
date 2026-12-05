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
const MAX_TOKENS = 120;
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
];

const notesFile = flag("notes-file", "");
const fixtures: Fixture[] = notesFile ? JSON.parse(readFileSync(notesFile, "utf8")) : SYNTHETIC;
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
const projected = (inTok * 0.1 + fixtures.length * 40 * 0.5) / 1e6;
console.log(`system prompt ~${tokens(SYSTEM)} tokens. Total input ~${inTok} tokens over ${fixtures.length} calls. Projected cost about $${projected.toFixed(5)} (reply ~40 tokens each); worst case, every call at the ceiling with both attempts, $${(fixtures.length * WORST).toFixed(5)}.`);
if (!LIVE) process.exit(0);

type Row = { id: string; lookup: string[]; model: string[]; invalid: number };
const rows: Row[] = [];
let spent = 0;
for (const f of fixtures) {
  if (spent + WORST >= MAX_USD) { console.log(`cap reached: spent $${spent.toFixed(5)} plus worst case $${WORST.toFixed(5)} would pass $${MAX_USD.toFixed(2)}; stopping`); break; }
  const out = await callModel({ model: MODEL, system: SYSTEM, user: buildUser(f.note), maxTokens: MAX_TOKENS, schema: reply, deadlineMs: 30_000 });
  const usd = out.usage ? costMicroUsd(MODEL, out.usage) / 1e6 : 0;
  spent += usd;
  const got = out.ok ? out.value.types : [];
  const valid = got.filter((t) => known.has(t));
  rows.push({ id: f.id, lookup: creatureTypesNamed(f.note), model: valid, invalid: got.length - valid.length });
  console.log(`  ${f.id}: ${out.ok ? "ok" : out.errorClass} $${usd.toFixed(5)} (total $${spent.toFixed(5)})`);
}

const score = (got: string[], exp: string[]) => {
  const hit = got.filter((t) => exp.includes(t)).length;
  return { any: exp.length === 0 ? got.length === 0 : hit > 0, recall: exp.length ? hit / exp.length : 1, precision: got.length ? hit / got.length : exp.length === 0 ? 1 : 0 };
};
console.log("\nid | expected | lookup | model | model invalid");
const agg = { lookup: { any: 0, r: 0, p: 0 }, model: { any: 0, r: 0, p: 0 } };
for (const r of rows) {
  const exp = fixtures.find((f) => f.id === r.id)!.expected;
  for (const [k, got] of [["lookup", r.lookup], ["model", r.model]] as const) {
    const s = score(got, exp);
    agg[k].any += s.any ? 1 : 0;
    agg[k].r += s.recall;
    agg[k].p += s.precision;
  }
  console.log(`${r.id} | ${exp.join(",") || "none"} | ${r.lookup.join(",") || "none"} | ${r.model.join(",") || "none"} | ${r.invalid}`);
}
const n = rows.length || 1;
for (const k of ["lookup", "model"] as const) console.log(`${k}: hit rate ${agg[k].any}/${rows.length}, mean recall ${(agg[k].r / n).toFixed(2)}, mean precision ${(agg[k].p / n).toFixed(2)}`);
console.log(`spent $${spent.toFixed(5)} of $${MAX_USD.toFixed(2)} cap over ${rows.length} calls`);
