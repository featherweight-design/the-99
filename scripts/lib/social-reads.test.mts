import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { socialReadFindings, socialReadsIn } from "./social-reads.mjs";

describe("socialReadsIn", () => {
  it("finds a social table imported from the schema, under an alias too", () => {
    expect(socialReadsIn(`import { decks, friendLinks as fl } from "../../db/schema";`)).toEqual([{ line: 1, why: "imports friendLinks" }]);
  });

  it("finds a table read through a schema namespace", () => {
    const src = `import * as schema from "../db/schema";\nconst q = db.select().from(schema.podMembers);`;
    expect(socialReadsIn(src)).toEqual([{ line: 2, why: "reads schema.podMembers" }]);
  });

  it("finds the relational API, which needs no schema import", () => {
    expect(socialReadsIn(`const rows = await db.query.friendLinks.findMany();`)).toEqual([{ line: 1, why: "reads db.query.friendLinks" }]);
  });

  it("finds a table named in raw SQL, pods included where SQL names a table", () => {
    expect(socialReadsIn("sql`select * from friend_links where user_id = ${id}`").map((f) => f.why)).toEqual(["names friend_links in SQL"]);
    expect(socialReadsIn('sql`select 1 from "pods" p`').map((f) => f.why)).toEqual(['names from "pods" in SQL']);
    expect(socialReadsIn("sql`SELECT * FROM FRIEND_LINKS`").map((f) => f.why)).toEqual(["names FRIEND_LINKS in SQL"]);
  });

  it("covers friend_spare_shares, by binding and by name (Social R3 addendum)", () => {
    expect(socialReadsIn(`import { friendSpareShares } from "../../db/schema";`)).toEqual([{ line: 1, why: "imports friendSpareShares" }]);
    expect(socialReadsIn("sql`delete from friend_spare_shares where user_id = ${id}`").map((f) => f.why)).toEqual(["names friend_spare_shares in SQL"]);
  });

  it("covers spare_share_asks, by binding and by name (Social R3 addendum A2)", () => {
    expect(socialReadsIn(`import { spareShareAsks } from "../../db/schema";`)).toEqual([{ line: 1, why: "imports spareShareAsks" }]);
    expect(socialReadsIn("sql`update spare_share_asks set closed_at = now()`").map((f) => f.why)).toEqual(["names spare_share_asks in SQL"]);
  });

  it("covers pod_spare_shares, by binding and by name", () => {
    expect(socialReadsIn(`import { podSpareShares } from "../../db/schema";`)).toEqual([{ line: 1, why: "imports podSpareShares" }]);
    expect(socialReadsIn("sql`delete from pod_spare_shares where user_id = ${id}`").map((f) => f.why)).toEqual(["names pod_spare_shares in SQL"]);
  });

  it("covers the Rule 0 tables, by binding and by name", () => {
    for (const [binding, name] of [["ruleZeroTables", "rule_zero_tables"], ["ruleZeroSeats", "rule_zero_seats"], ["ruleZeroSeen", "rule_zero_seen"], ["ruleZeroLogHidden", "rule_zero_log_hidden"]]) {
      expect(socialReadsIn(`import { ${binding} } from "../../db/schema";`)).toEqual([{ line: 1, why: `imports ${binding}` }]);
      expect(socialReadsIn(`sql\`select 1 from ${name} where user_id = \${id}\``).map((f) => f.why)).toEqual([`names ${name} in SQL`]);
    }
  });

  it("covers the trade tables, by binding and by name, and reads trades only where SQL names a table", () => {
    expect(socialReadsIn(`import { trades, tradeRounds, tradeCards } from "../../db/schema";`).map((f) => f.why)).toEqual(["imports trades", "imports tradeRounds", "imports tradeCards"]);
    expect(socialReadsIn("sql`select 1 from trade_cards where side = ${side}`").map((f) => f.why)).toEqual(["names trade_cards in SQL"]);
    expect(socialReadsIn("sql`select 1 from trade_rounds where trade_id = ${id}`").map((f) => f.why)).toEqual(["names trade_rounds in SQL"]);
    expect(socialReadsIn('sql`update "trades" set status = \'open\'`').map((f) => f.why)).toEqual(['names update "trades" in SQL']);
    // Schema-qualified, quoted or not, and `only`, for both words matched by position.
    expect(socialReadsIn("sql`select 1 from public.trades t`").map((f) => f.why)).toEqual(["names from public.trades in SQL"]);
    expect(socialReadsIn('sql`delete from only "public"."pods"`').map((f) => f.why)).toEqual(['names from only "public"."pods" in SQL']);
    // Deck tuning's "trades" (a swap of one card for another) is a word in copy and comments, never a table.
    expect(socialReadsIn(`const line = "Three trades would fix the curve.";`)).toEqual([]);
  });

  it("does not read the word pods in copy, or a type-only import", () => {
    expect(socialReadsIn(`const line = "Your pods are where game nights start.";`)).toEqual([]);
    expect(socialReadsIn(`import type { pods } from "../db/schema";`)).toEqual([]);
    expect(socialReadsIn(`import { decks, type friendLinks } from "../db/schema";`)).toEqual([]);
  });
});

describe("the shipped tree", () => {
  it("reads the social tables only through src/lib/social", async () => {
    const { files, findings } = await socialReadFindings(process.cwd());
    expect(files).toBeGreaterThan(100);
    expect(findings).toEqual([]);
  });
});

describe("a file that is gone between the listing and the read", () => {
  // Other tests in the same run write and remove temporary fixture trees under src/ (list-cache-tables.test.mts), and the
  // scan used to meet one half-way as an ENOENT and fail. A dangling symlink is the same state, made on purpose: listed
  // as a source file, gone when read.
  it("is skipped, while a real violation beside it is still found", async () => {
    const root = mkdtempSync(join(tmpdir(), "social-reads-"));
    try {
      mkdirSync(join(root, "src/app"), { recursive: true });
      writeFileSync(join(root, "src/app/bad.ts"), `import { friendLinks } from "../db/schema";\n`);
      writeFileSync(join(root, "src/app/ok.ts"), "export const x = 1;\n");
      symlinkSync(join(root, "src/app/never-existed.ts"), join(root, "src/app/vanished.ts"));
      const { files, findings } = await socialReadFindings(root);
      expect(findings).toEqual([{ path: "src/app/bad.ts", line: 1, why: "imports friendLinks" }]);
      expect(files).toBe(2);
    } finally {
      rmSync(root, { recursive: true });
    }
  });

  it("still fails when the tree to scan is itself missing, rather than reporting zero files and passing", async () => {
    const root = mkdtempSync(join(tmpdir(), "social-reads-"));
    try {
      await expect(socialReadFindings(root)).rejects.toThrow(/ENOENT/);
    } finally {
      rmSync(root, { recursive: true });
    }
  });

  it("still throws on an error that is not a missing file", async () => {
    const root = mkdtempSync(join(tmpdir(), "social-reads-"));
    try {
      mkdirSync(join(root, "src"), { recursive: true });
      writeFileSync(join(root, "src/file-as-dir"), "x");
      await expect(socialReadFindings(root, "src/file-as-dir")).rejects.toThrow();
    } finally {
      rmSync(root, { recursive: true });
    }
  });
});
