// SPIKE (2026-12-18): how fast can each deck win by its own combo lines, and does that line up with the brackets'
// turn expectations (Dec 14: High-Power about 5 turns of setup before losing, Clash 7, Battlecruiser 8, Exhibition 9)?
// Goldfishes every stored reading with `killTurn` (src/lib/benchmarks/kill-turn.ts) and prints the spread by bracket.
//
//   SPIKE_TARGET_URL=<url> SPIKE_TARGET_BRANCH=br-... [SPIKE_NAMED_USER_SHA256=<hex> SPIKE_NAMED_OUT=<file>] pnpm spike:kill-turn
//
// READ ONLY. Every read, the benchmark loader's included, runs on one connection inside a `read only` transaction
// (one per deck), so the database itself refuses a write. No model is called, no credit is spent. Fails closed like
// `pull:staging`: the target is never defaulted and must report exactly the branch the caller named by
// `neon.branch_id`, or the run exits 2 having read nothing.
//
// WHAT IT PRINTS. Counts and percentiles by bracket, to stdout: the repository is public, so its Actions logs are too,
// and they carry no deck name, deck id or user id. The decks of the one account whose user id hashes to SPIKE_NAMED_USER_SHA256
// (the owner asked to see his own; a hash, so the id is in neither the workflow nor its log) are written by name to SPIKE_NAMED_OUT, a file the workflow encrypts before it leaves the job.
import { createHash } from "node:crypto";
import "./lib/env.mjs";

if (process.env.SPIKE_TARGET_URL) process.env.DATABASE_URL = process.env.SPIKE_TARGET_URL;

const url = process.env.SPIKE_TARGET_URL;
const named = process.env.SPIKE_TARGET_BRANCH;
const namedUser = process.env.SPIKE_NAMED_USER_SHA256?.trim().toLowerCase() || null;
const namedOut = process.env.SPIKE_NAMED_OUT?.trim() || null;
if (!url || !named) {
  console.error("SPIKE_TARGET_URL and SPIKE_TARGET_BRANCH are both required and never defaulted.");
  process.exit(2);
}
if (namedUser && !namedOut) {
  console.error("SPIKE_NAMED_USER_SHA256 needs SPIKE_NAMED_OUT: deck names never go to stdout.");
  process.exit(2);
}

type Row = { deck_id: string; user_id: string; name: string; declared: number | null; permits: number[]; profile: unknown };

const BRACKET = ["", "Exhibition", "Battlecruiser", "Clash", "High-Power", "Unlimited"];
/** Dec 14, 2026: "Around N turns of setup before losing". Unlimited names no number. */
const EXPECTED: Record<number, number | null> = { 1: 9, 2: 8, 3: 7, 4: 5, 5: null };

async function main() {
  // Imported after DATABASE_URL points at the target: `src/db` reads it once, at import.
  const [{ Pool, neonConfig }, { default: ws }, { drizzle }, schema, { loadBenchmarkInput }, { killTurn, landBackIdsOf, MAX_TURN }, { writeFileSync }, { PROFILE_VERSION }] = await Promise.all([
    import("@neondatabase/serverless"), import("ws"), import("drizzle-orm/neon-serverless"), import("../src/db/schema"),
    import("../src/lib/benchmarks/load"), import("../src/lib/benchmarks/kill-turn"), import("node:fs"), import("../src/lib/profile/version"),
  ]);
  neonConfig.webSocketConstructor = ws;
  const pool = new Pool({ connectionString: url, max: 1 });
  try {
    const [{ branch }] = (await pool.query("select current_setting('neon.branch_id', true) as branch")).rows as { branch: string | null }[];
    if (branch !== named) {
      console.error(`refusing: the database reports branch ${branch ?? "(unknown)"}, not ${named}. Nothing was read.`);
      process.exitCode = 2;
      return;
    }
    const client = await pool.connect();
    const reader = drizzle(client, { schema });
    /** One read-only transaction around `work`, always rolled back. */
    const readOnly = async <T>(work: () => Promise<T>): Promise<T> => {
      await client.query("begin transaction read only");
      try {
        return await work();
      } finally {
        await client.query("rollback");
      }
    };
    type Out = { row: Row; median: number | null; by5: number; by7: number; lines: number; mana4: number; bracket: number };
    const out: Out[] = [];
    let failed = 0;
    try {
      const rows = await readOnly(async () => (await client.query(
        `select p.deck_id, p.user_id, d.name, d.declared_bracket as declared, p.permits, p.profile, p.profile_version
           from deck_profiles p join decks d on d.id = p.deck_id
          order by p.user_id, d.name`,
      )).rows as (Row & { profile_version: number })[]);
      // Only readings under the current rules: an older one (a deck whose re-read was held) is filed by the old brackets.
      const current = rows.filter((r) => r.profile_version === PROFILE_VERSION);
      console.log(`${rows.length} stored readings, ${current.length} under the current rules (PROFILE_VERSION ${PROFILE_VERSION}); ${rows.length - current.length} older ones left out.`);
      // The loader logs a failed read with the query and its parameters (a deck's card ids): never in this public log.
      const loggedError = console.error;
      console.error = () => {};
      for (const row of current) {
        try {
          // The stored document is the DeckProfile the app wrote.
          const profile = row.profile as { cards: { oracleId: string; typeLine: string; layout: string }[] };
          const input = await readOnly(() => loadBenchmarkInput(row.profile as never, reader));
          // The bracket the deck is filed under: its own declaration, else the lowest it is permitted.
          const bracket = row.declared ?? (row.permits.length ? Math.min(...row.permits) : null);
          if (!input || bracket == null) {
            failed += 1;
            console.warn("a reading could not be read (no input or no bracket).");
            continue;
          }
          const k = killTurn(input.cards, input.lines, landBackIdsOf(profile.cards));
          out.push({ row, median: k.median, by5: k.byTurn[4], by7: k.byTurn[6], lines: k.lines, mana4: k.manaByTurn[3], bracket });
        } catch (error) {
          // No deck id or name: the log is public. The error's class and message only.
          failed += 1;
          console.warn(`a reading could not be read (${error instanceof Error ? error.name : "unknown error"}).`);
        }
      }
      console.error = loggedError;
    } finally {
      client.release();
    }

    const pct = (x: number) => `${Math.round(x * 100)}%`;
    const turn = (m: number | null) => (m == null ? `>${MAX_TURN}` : `T${m}`);
    console.log(`\nBy bracket (declared, else lowest permitted). Win turn = goldfished turn half the games have won by a combo line.`);
    console.log("Won by T5 / T7: share of goldfished games won, averaged over the decks WITH a line.");
    console.log("bracket          decks  with line  win turn, decks with a line   won by T5   won by T7   expected");
    for (let b = 1; b <= 5; b++) {
      const group = out.filter((o) => o.bracket === b);
      if (group.length === 0) continue;
      const withLine = group.filter((o) => o.lines > 0);
      const turns = withLine.map((o) => o.median ?? MAX_TURN + 1).sort((x, y) => x - y);
      const spread = turns.length === 0 ? "-" : `${turnOf(turns[0], MAX_TURN)} / ${turnOf(turns[Math.floor(turns.length / 2)], MAX_TURN)} / ${turnOf(turns[turns.length - 1], MAX_TURN)}`;
      const avg = (f: (o: Out) => number) => (withLine.length ? withLine.reduce((n, o) => n + f(o), 0) / withLine.length : 0);
      console.log(
        `${`${b} ${BRACKET[b]}`.padEnd(17)}${String(group.length).padStart(5)}  ${String(withLine.length).padStart(9)}  `
        + `${("fastest/median/slowest " + spread).padEnd(29)}  ${pct(avg((o) => o.by5)).padStart(9)}   ${pct(avg((o) => o.by7)).padStart(9)}   `
        + `${EXPECTED[b] == null ? "fast" : `~${EXPECTED[b]} turns`}`,
      );
    }
    const counts = new Map<string, number>();
    for (const o of out) {
      const key = `${o.bracket}:${o.lines === 0 ? "no line" : o.median == null ? "slow" : o.median <= 4 ? "<=4" : o.median <= 6 ? "5-6" : o.median <= 8 ? "7-8" : "9+"}`;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    console.log(`\nWin-turn bands by bracket (decks). slow = has a line, but fewer than half the games win by T${MAX_TURN}.`);
    for (let b = 1; b <= 5; b++) {
      const cells = ["<=4", "5-6", "7-8", "9+", "slow", "no line"].map((k) => `${k} ${counts.get(`${b}:${k}`) ?? 0}`);
      if (out.some((o) => o.bracket === b)) console.log(`${`${b} ${BRACKET[b]}`.padEnd(17)}${cells.join("   ")}`);
    }

    if (namedUser && namedOut) {
      const mine = out.filter((o) => createHash("sha256").update(o.row.user_id).digest("hex") === namedUser);
      const lines = ["deck                                   bracket  lines  win turn  by T5  by T7  mana T4"];
      for (const o of mine.sort((a, b) => (a.median ?? 99) - (b.median ?? 99) || a.row.name.localeCompare(b.row.name))) {
        lines.push(
          `${o.row.name.slice(0, 38).padEnd(39)}${String(o.bracket).padStart(7)}  ${String(o.lines).padStart(5)}  ${turn(o.median).padStart(8)}  `
          + `${pct(o.by5).padStart(5)}  ${pct(o.by7).padStart(5)}  ${String(o.mana4).padStart(7)}`,
        );
      }
      writeFileSync(namedOut, `${lines.join("\n")}\n`, { mode: 0o600 });
      // A count only: the names are in the file.
      console.log(`\nThe named account's ${mine.length} decks are in the named file.`);
    }
    console.log(`\n${out.length} decks read, ${failed} could not be read.`);
  } finally {
    await pool.end();
  }
}

function turnOf(t: number, max: number): string {
  return t > max ? `>T${max}` : `T${t}`;
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
}).finally(() => process.exit());
