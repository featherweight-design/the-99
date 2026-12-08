// Proves the refused-call log (`recordRefusedCall`, written from `reserveModelCall`'s allowance refusal) against a
// real database: that a refusal whose transaction the caller then rolls back still leaves exactly ONE row, that a
// second refusal within five minutes for the same player and feature adds none, that another feature adds one, and
// that the row carries no more than the player, feature, source, cause, limit and time.
//
// It WRITES (model_calls rows and refused_model_calls rows of its own made-up player), so it fails closed on its
// target: `PROBE_DB_BRANCH` must name the Neon branch `DATABASE_URL` reports, and never staging, production or
// local-dev. It removes every row it wrote, in a finally.
//
//   PROBE_DB_BRANCH=br-… pnpm probe:refused-log
import "./lib/env.mjs";

const PROTECTED = new Set(["br-polished-pond-a6e63y0b", "br-noisy-violet-a6vw4ess", "br-patient-hall-a6nbonvo"]);
const U = `probe_refused_${Date.now().toString(36)}`;

let failed = 0;
const check = (label: string, ok: boolean, detail = "") => {
  console.log(`${ok ? "ok  " : "FAIL"} ${label}${detail ? ` (${detail})` : ""}`);
  if (!ok) failed++;
};

async function main() {
  const named = process.env.PROBE_DB_BRANCH;
  if (!named) throw new Error("probe:refused-log: set PROBE_DB_BRANCH");
  if (PROTECTED.has(named)) throw new Error(`probe:refused-log: ${named} is staging, production or local-dev; it writes`);
  const { db } = await import("../src/db");
  const { sql } = await import("drizzle-orm");
  const { rows: b } = await db.execute<{ b: string | null }>(sql`select current_setting('neon.branch_id', true) as b`);
  if (b[0]?.b !== named) throw new Error(`probe:refused-log: database reports ${b[0]?.b}, not ${named}`);
  const { reserveModelCall } = await import("../src/lib/model/allowance");

  const rowsFor = async (feature?: string) => {
    const { rows } = await db.execute<{ feature: string; source: string; cause: string; limit_applied: number }>(
      sql`select feature, source, cause, limit_applied from refused_model_calls where user_id = ${U}
          ${feature ? sql`and feature = ${feature}` : sql``}`);
    return rows;
  };
  // What a caller does on a refusal: reserve inside a transaction, then throw so the transaction rolls back.
  const refuse = async (feature: "tuning" | "guided_build") => {
    let got: unknown;
    await db.transaction(async (tx) => {
      got = await reserveModelCall(tx, U, feature, "claude-sonnet-5");
      if (!("refused" in (got as object))) return;
      throw new Error("rolled back");
    }).catch((e: Error) => { if (e.message !== "rolled back") throw e; });
    return got as { id?: string; refused?: string };
  };

  try {
    // Spend the free allowance (committed), so the next run is refused.
    let spent = 0;
    for (; spent < 50; spent++) {
      const got = await db.transaction((tx) => reserveModelCall(tx, U, "tuning", "claude-sonnet-5"));
      if ("refused" in got) {
        check("the model-call switch is on (a run is not refused as paused)", got.refused === "allowance", `refused ${got.refused}`);
        break;
      }
    }
    check("the free allowance ran out within 50 runs", spent < 50, `${spent} runs`);

    // Each loop above ended on a refusal that committed nothing; its log row (if any) is the first row.
    const first = await rowsFor("tuning");
    check("one refusal leaves one row, though its transaction rolled back", first.length === 1, `${first.length} rows`);
    check("the row says a free player, refused by the free allowance, at the free limit",
      first[0]?.source === "free" && first[0]?.cause === "free" && first[0]?.limit_applied === spent, JSON.stringify(first[0]));

    const again = await refuse("tuning");
    check("a second refusal is still a refusal", again.refused === "allowance");
    check("a second refusal within five minutes adds no row", (await rowsFor("tuning")).length === 1);

    check("the other feature is refused too", (await refuse("guided_build")).refused === "allowance");
    check("another feature adds its own row", (await rowsFor("guided_build")).length === 1);
    check("two rows in all", (await rowsFor()).length === 2);

    const { rows: cols } = await db.execute<{ column_name: string }>(sql`
      select column_name from information_schema.columns where table_name = 'refused_model_calls' order by column_name`);
    check("the table holds only the player, feature, source, cause, limit and times",
      cols.map((c) => c.column_name).join() === "cause,created_at,feature,id,limit_applied,source,user_id", cols.map((c) => c.column_name).join());
  } finally {
    await db.execute(sql`delete from refused_model_calls where user_id = ${U}`);
    await db.execute(sql`delete from model_calls where user_id = ${U}`);
  }
  console.log(failed ? `\n${failed} check(s) FAILED` : "\nall checks passed");
  process.exit(failed ? 1 : 0);
}

main().catch((e) => { console.error(e); process.exit(1); });
