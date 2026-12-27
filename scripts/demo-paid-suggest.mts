// One-off (Hugh, 2026-12-26, "Run both, up to 50 cents"): one Suggested changes run on the landing demo's fictional deck, on its scratch
// branch, through the app's own `startTuningV2`. Every request's worst case is held against `CAP_USD` before it is sent.
import { sql } from "drizzle-orm";
const CAP = Number(process.env.CAP_USD);
if (!(CAP > 0 && CAP <= 0.5)) throw new Error("CAP_USD");
const RATE = { in: 2.5e-6, out: 10e-6 };
let held = 0; let calls = 0;
const real = globalThis.fetch;
globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  if (!url.includes("api.anthropic.com")) return real(input, init);
  const body = String(init?.body ?? ""); const max = Number(/"max_tokens":(\d+)/.exec(body)?.[1] ?? 1e9);
  const worst = (body.length / 3) * RATE.in + max * RATE.out;
  if (held + worst > CAP) { console.log(`refused: held $${held.toFixed(3)} + worst $${worst.toFixed(3)} is over $${CAP.toFixed(3)}`); throw new Error("over the cap"); }
  held += worst; calls += 1;
  const res = await real(input, init);
  void res.clone().text().then((t) => {
    const nums = (k: string) => Math.max(0, ...[...t.matchAll(new RegExp(`"${k}":(\\d+)`, "g"))].map((m) => Number(m[1])));
    const usd = (nums("input_tokens") + nums("cache_creation_input_tokens") + nums("cache_read_input_tokens")) * RATE.in + nums("output_tokens") * RATE.out;
    if (usd > 0) held += usd - worst;
    console.log(`call: at most $${usd.toFixed(4)}`);
  }).catch(() => {});
  return res;
};
const DECK = "3237a80d-7485-52dd-b69e-31acda7dd9ef";
const { db } = await import("../src/db");
const [{ b }] = (await db.execute(sql`select current_setting('neon.branch_id', true) as b`)).rows as { b: string }[];
if (b !== "br-quiet-recipe-a6fbb6hw") throw new Error("not the demo's scratch branch");
const [{ user_id: userId }] = (await db.execute(sql`select user_id from decks where id = ${DECK}::uuid`)).rows as { user_id: string }[];
const { resolveFlagsStrict } = await import("../src/lib/flags/snapshot");
const { startTuningV2 } = await import("../src/lib/tuning/v2/run");
const env = await resolveFlagsStrict(userId);
const request = "More interaction";
const started = await startTuningV2({ deckId: DECK, userId, env, request, wire: { requestedCount: 5, request, bracket: { choice: "keep", target: 3 }, confirmed: true } });
if (started.kind !== "started") { console.log(started.kind, "message" in started ? started.message : ""); process.exit(1); }
await started.work(() => {});
const [r] = (await db.execute(sql`select r.id::text, r.status, m.cost_micro_usd as cost, (select count(*)::int from deck_suggestion_items i where i.run_id = r.id) as lines from deck_suggestion_runs r join model_calls m on m.id = r.model_call_id where r.id = ${started.runId}::uuid`)).rows;
console.log(JSON.stringify(r), `${calls} requests, held $${held.toFixed(4)}`);
process.exit(0);
