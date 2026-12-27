// One-off (Hugh, 2026-12-27, "Through the Breach", one run under 5 cents): "Find a deck for it" on one card the landing demo's fictional
// player owns, on the demo's scratch branch, through the app's own `pressFitsRead`. Every request's worst case is held against the cap
// before it is sent. Never merged.
import { sql } from "drizzle-orm";
const CAP = 0.05;
const RATE = { in: 0.1e-6, out: 0.5e-6 };
let held = 0;
let calls = 0;
const real = globalThis.fetch;
globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  if (!url.includes("api.anthropic.com")) return real(input, init);
  const body = String(init?.body ?? "");
  if (!body.includes("claude-haiku-5-5")) throw new Error("not the model this was priced for");
  const worst = (body.length / 3) * RATE.in + Number(/"max_tokens":(\d+)/.exec(body)?.[1] ?? 1e9) * RATE.out;
  if (body.length / 3 > 100_000 || held + worst > CAP) throw new Error("over the cap");
  held += worst;
  calls += 1;
  return real(input, init);
};
const { db } = await import("../src/db");
const [{ b }] = (await db.execute(sql`select current_setting('neon.branch_id', true) as b`)).rows as { b: string }[];
if (b !== "br-snowy-dream-a6w1pvdt") throw new Error("not the demo's scratch branch");
const { resolveFlagsStrict } = await import("../src/lib/flags/snapshot");
const { pressFitsRead } = await import("../src/lib/swaps/fits-read-run");
const userId = "user_demoFixture0001";
const env = await resolveFlagsStrict(userId);
for (const name of ["Through the Breach"]) {
  const [{ id }] = (await db.execute(sql`select oracle_id::text as id from cards where name = ${name}`)).rows as { id: string }[];
  const r = await pressFitsRead(userId, id, undefined, env, "manapool");
  console.log(name, r.ok ? (r.panel?.view.stored?.outcome ?? "no stored read") : r.reason);
}
const rows = (await db.execute(sql`select cost_micro_usd as cost, status from model_calls where user_id = ${userId} and feature = 'fits_read' and created_at > now() - interval '10 minutes'`)).rows;
console.log(JSON.stringify(rows), `${calls} requests, at most $${held.toFixed(4)}`);
process.exit(0);
