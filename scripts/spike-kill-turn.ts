// SPIKE (2026-12-18): how fast can each deck win by its own combo lines, and does that line up with the brackets'
// turn expectations (Dec 14: High-Power about 5 turns of setup before losing, Clash 7, Battlecruiser 8, Exhibition 9)?
// Goldfishes every stored reading with `killTurn` (src/lib/benchmarks/kill-turn.ts) and prints the spread by bracket.
//
//   SPIKE_TARGET_URL=<url> SPIKE_TARGET_BRANCH=br-... [SPIKE_NAMED_USER=user_...] pnpm spike:kill-turn
//
// READ ONLY. Every query here is a select, and the script's own reads run in a `read only` transaction. Nothing is written,
// no model is called, no credit is spent. Fails closed like `pull:staging`: the target is never defaulted and must report
// exactly the branch the caller named by `neon.branch_id`, or the run exits 2 having read nothing.
//
// WHAT IT PRINTS. Counts and percentiles by bracket for every deck. Deck NAMES only for the one account named in
// SPIKE_NAMED_USER (the owner asked to see his own); every other deck is a number in an aggregate, never a name or an id.
import "./lib/env.mjs";

if (process.env.SPIKE_TARGET_URL) process.env.DATABASE_URL = process.env.SPIKE_TARGET_URL;

const url = process.env.SPIKE_TARGET_URL;
const named = process.env.SPIKE_TARGET_BRANCH;
const namedUser = process.env.SPIKE_NAMED_USER?.trim() || null;
if (!url || !named) {
  console.error("SPIKE_TARGET_URL and SPIKE_TARGET_BRANCH are both required and never defaulted.");
  process.exit(2);
}

type Row = { deck_id: string; user_id: string; name: string; declared: number | null; permits: number[]; profile: unknown };

const BRACKET = ["", "Exhibition", "Battlecruiser", "Clash", "High-Power", "Unlimited"];
/** Dec 14, 2026: "Around N turns of setup before losing". Unlimited names no number. */
const EXPECTED: Record<number, number | null> = { 1: 9, 2: 8, 3: 7, 4: 5, 5: null };

async function main() {
  // Imported after DATABASE_URL points at the target: `src/db` reads it once, at import.
  const [{ Pool, neonConfig }, { default: ws }, { loadBenchmarkInput }, { killTurn, MAX_TURN }] = await Promise.all([
    import("@neondatabase/serverless"), import("ws"), import("../src/lib/benchmarks/load"), import("../src/lib/benchmarks/kill-turn"),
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
    let rows: Row[];
    try {
      await client.query("begin transaction read only");
      rows = (await client.query(
        `select p.deck_id, p.user_id, d.name, d.declared_bracket as declared, p.permits, p.profile
           from deck_profiles p join decks d on d.id = p.deck_id
          order by p.user_id, d.name`,
      )).rows as Row[];
      await client.query("rollback");
    } finally {
      client.release();
    }
    console.log(`${rows.length} stored readings.`);

    type Out = { row: Row; median: number | null; by5: number; by7: number; lines: number; mana4: number; bracket: number };
    const out: Out[] = [];
    let failed = 0;
    for (const row of rows) {
      // The stored document is the DeckProfile the app wrote.
      const input = await loadBenchmarkInput(row.profile as never);
      if (!input) {
        failed += 1;
        continue;
      }
      const k = killTurn(input.cards, input.lines);
      // The bracket the deck is filed under: its own declaration, else the lowest it is permitted.
      const bracket = row.declared ?? Math.min(...row.permits);
      out.push({ row, median: k.median, by5: k.byTurn[4], by7: k.byTurn[6], lines: k.lines, mana4: k.manaByTurn[3], bracket });
    }

    const pct = (x: number) => `${Math.round(x * 100)}%`;
    const turn = (m: number | null) => (m == null ? `>${MAX_TURN}` : `T${m}`);
    console.log(`\nBy bracket (declared, else lowest permitted). Win turn = goldfished turn half the games have won by a combo line.`);
    console.log("bracket          decks  with line  median win turn (with line)   won by T5   won by T7   expected");
    for (let b = 1; b <= 5; b++) {
      const group = out.filter((o) => o.bracket === b);
      if (group.length === 0) continue;
      const withLine = group.filter((o) => o.lines > 0);
      const turns = withLine.map((o) => o.median ?? MAX_TURN + 1).sort((x, y) => x - y);
      const spread = turns.length === 0 ? "-" : `${turnOf(turns[0])} / ${turnOf(turns[Math.floor(turns.length / 2)])} / ${turnOf(turns[turns.length - 1])}`;
      const avg = (f: (o: Out) => number) => (group.length ? group.reduce((n, o) => n + f(o), 0) / group.length : 0);
      console.log(
        `${`${b} ${BRACKET[b]}`.padEnd(17)}${String(group.length).padStart(5)}  ${String(withLine.length).padStart(9)}  `
        + `${("min/median/max " + spread).padEnd(29)}  ${pct(avg((o) => o.by5)).padStart(9)}   ${pct(avg((o) => o.by7)).padStart(9)}   `
        + `${EXPECTED[b] == null ? "fast" : `~${EXPECTED[b]} turns`}`,
      );
    }
    const counts = new Map<string, number>();
    for (const o of out) {
      const key = `${o.bracket}:${o.median == null ? "none" : o.median <= 4 ? "<=4" : o.median <= 6 ? "5-6" : o.median <= 8 ? "7-8" : "9-10"}`;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    console.log("\nWin-turn bands by bracket (decks): none = no line won in half the games by T10");
    for (let b = 1; b <= 5; b++) {
      const cells = ["<=4", "5-6", "7-8", "9-10", "none"].map((k) => `${k} ${counts.get(`${b}:${k}`) ?? 0}`);
      if (out.some((o) => o.bracket === b)) console.log(`${`${b} ${BRACKET[b]}`.padEnd(17)}${cells.join("   ")}`);
    }

    if (namedUser) {
      const mine = out.filter((o) => o.row.user_id === namedUser);
      console.log(`\nThe named account's decks (${mine.length}):`);
      console.log("deck                                   bracket  lines  win turn  by T5  by T7  mana T4");
      for (const o of mine.sort((a, b) => (a.median ?? 99) - (b.median ?? 99) || a.row.name.localeCompare(b.row.name))) {
        console.log(
          `${o.row.name.slice(0, 38).padEnd(39)}${String(o.bracket).padStart(7)}  ${String(o.lines).padStart(5)}  ${turn(o.median).padStart(8)}  `
          + `${pct(o.by5).padStart(5)}  ${pct(o.by7).padStart(5)}  ${String(o.mana4).padStart(7)}`,
        );
      }
    }
    console.log(`\n${out.length} decks read, ${failed} could not be read.`);
  } finally {
    await pool.end();
  }
}

function turnOf(t: number): string {
  return t > 10 ? ">T10" : `T${t}`;
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
}).finally(() => process.exit());
