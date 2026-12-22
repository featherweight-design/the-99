// The rule on real shapes: each flagged case is a statement this repo has shipped, or the one the plan worries about.
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, describe, expect, it } from "vitest";

import { auditMigrationLive, breakingStatements, liveNote, splitStatements } from "./migration-live.mjs";

const why = (sql: string, earlier: string[] = []) => breakingStatements(sql, earlier).map((b: { why: string }) => b.why);

describe("splitStatements", () => {
  it("keeps quoted text and function bodies whole, and drops comments", () => {
    const sql = `-- DROP TABLE "a";\nINSERT INTO "a" VALUES ('x; -- y');--> statement-breakpoint\nCREATE FUNCTION f() RETURNS trigger AS $$ BEGIN DELETE FROM "b"; END $$ LANGUAGE plpgsql;`;
    const parts = splitStatements(sql);
    expect(parts).toHaveLength(2);
    expect(parts[0].text).toBe(`INSERT INTO "a" VALUES ('x; -- y')`);
    expect(parts[1].text).toContain("DELETE FROM");
    expect(parts[1].bare).not.toContain("DELETE FROM");
  });
});

describe("breakingStatements", () => {
  it.each([
    ["a dropped table", `DROP TABLE "a" CASCADE;`, "drops a table"],
    ["a dropped column", `ALTER TABLE "a" DROP COLUMN "b";`, "drops a column"],
    ["a rename", `ALTER TABLE "a" RENAME COLUMN "b" TO "c";`, "renames a table or column"],
    ["a new NOT NULL", `ALTER TABLE "a" ALTER COLUMN "b" SET NOT NULL;`, "refuses the nulls running code may write"],
    ["a type change", `ALTER TABLE "a" ALTER COLUMN "b" SET DATA TYPE bigint;`, "changes a column's type"],
    ["a required column with no default", `ALTER TABLE "a" ADD COLUMN "b" text NOT NULL;`, "adds a required column running code does not fill"],
    ["deleted rows (0296)", `DELETE FROM "token_ownership" WHERE "source" = 'manual';`, `changes or removes rows of "token_ownership" that running code reads`],
    ["rewritten rows (0303)", `UPDATE "deck_profiles" SET "permits" = ARRAY[4,5] WHERE "permits" = ARRAY[4];`, `changes or removes rows of "deck_profiles" that running code reads`],
    ["a primary key swap (0298)", `ALTER TABLE "t" DROP CONSTRAINT "t_user_id_pk";`, `drops "t_user_id_pk", a key running code's upserts may name`],
    ["a unique index on what is there", `CREATE UNIQUE INDEX "k" ON "a" USING btree ("b");`, `makes "a" refuse rows it accepts today`],
    ["a trigger not put back", `DROP TRIGGER IF EXISTS user_data_touch ON "a";`, "drops a trigger it does not put back"],
    ["an index an upsert may name", `DROP INDEX "a_user_uq";`, `drops "a_user_uq", an index running code's upserts may name`],
    ["an upsert over rows that are there", `INSERT INTO "a" ("id","b") VALUES (1,2) ON CONFLICT ("id") DO UPDATE SET "b" = 2;`, `rewrites rows of "a" that running code reads`],
    ["a renamed enum value", `ALTER TYPE "e" RENAME VALUE 'a' TO 'b';`, "is a kind of statement this check does not know"],
    ["a dropped default", `ALTER TABLE "a" ALTER COLUMN "b" DROP DEFAULT;`, "changes the table in a way this check does not know"],
    ["an unquoted check", `ALTER TABLE a ADD CONSTRAINT c CHECK (b > 3);`, `"c" may refuse what running code writes`],
    ["a unique index over a new column that is never null", `ALTER TABLE "a" ADD COLUMN "b" boolean DEFAULT false NOT NULL;\nCREATE UNIQUE INDEX "k" ON "a" USING btree ("user_id","b");`, `makes "a" refuse rows it accepts today`],
    ["a required column beside a defaulted one", `ALTER TABLE "a" ADD COLUMN "b" text NOT NULL, ADD COLUMN "c" int DEFAULT 0;`, "adds a required column running code does not fill"],
    ["a second constraint in one statement", `ALTER TABLE "a" ADD COLUMN "n" text, ADD CONSTRAINT "u" UNIQUE("n"), ADD CONSTRAINT "v" CHECK ("a"."old" > 3);`, `"v" may refuse what running code writes`],
    ["an existing column set after a subselect", `ALTER TABLE "a" ADD COLUMN "b" text;\nUPDATE "a" SET "b" = (SELECT x FROM y LIMIT 1), "c" = 1;`, `changes or removes rows of "a" that running code reads`],
    ["what follows a breakpoint with no semicolon", `ALTER TABLE "a" ADD COLUMN "b" text\n--> statement-breakpoint\nDROP TABLE "z";`, "drops a table"],
    ["a DO block", `DO $$ BEGIN DELETE FROM "a"; END $$;`, "runs a DO block, which this check cannot read"],
  ])("flags %s", (_name, sql, reason) => {
    expect(why(sql)).toEqual([reason]);
  });

  it.each([
    ["a new table and everything on it", `CREATE TABLE "a" ("b" text NOT NULL);\nALTER TABLE "a" ADD CONSTRAINT "a_b" CHECK ("a"."b" <> '');\nCREATE UNIQUE INDEX "k" ON "a" ("b");\nDELETE FROM "a";`],
    ["a nullable or defaulted column", `ALTER TABLE "a" ADD COLUMN "b" text;\nALTER TABLE "a" ADD COLUMN "c" boolean DEFAULT false NOT NULL;`],
    ["filling a column it adds", `ALTER TABLE "a" ADD COLUMN "b" text;\nUPDATE "a" t SET "b" = 'x' WHERE "c" = 1;`],
    ["a unique index over a column it adds (0302)", `ALTER TABLE "decks" ADD COLUMN "public_token" text;\nCREATE UNIQUE INDEX "k" ON "decks" USING btree ("public_token");`],
    ["a check on a column it adds", `ALTER TABLE "a" ADD COLUMN "b" text;\nALTER TABLE "a" ADD CONSTRAINT "a_b" CHECK ("a"."b" is null or "a"."b" in ('x'));`],
    ["a trigger it re-creates", `DROP TRIGGER IF EXISTS t ON "a";\nCREATE TRIGGER t AFTER UPDATE ON "a" FOR EACH ROW EXECUTE FUNCTION f();`],
    ["dropping a plain index", `DROP INDEX "a_idx";`, [`CREATE INDEX "a_idx" ON "a" USING btree ("b");`]],
    ["seeding rows", `INSERT INTO "a" ("b") VALUES (1) ON CONFLICT DO NOTHING;`],
    ["a relaxed column", `ALTER TABLE "a" ALTER COLUMN "b" DROP NOT NULL;`],
  ] as [string, string, string[]?][])("passes %s", (_name, sql, earlier) => {
    expect(why(sql, earlier)).toEqual([]);
  });

  it("still flags a DELETE that stands beside a function holding one", () => {
    expect(why(`CREATE FUNCTION f() RETURNS trigger AS $$ BEGIN DELETE FROM "b"; END $$ LANGUAGE plpgsql;\nDELETE FROM "a";`)).toHaveLength(1);
  });

  it("does not take a column added beside existing ones as a backfill of all of them", () => {
    expect(why(`ALTER TABLE "a" ADD COLUMN "b" text;\nUPDATE "a" SET "b" = 'x', "c" = 'y';`)).toHaveLength(1);
  });

  const swap = (list: string) => `ALTER TABLE "o" DROP CONSTRAINT "o_kind_check";\nALTER TABLE "o" ADD CONSTRAINT "o_kind_check" CHECK ("o"."kind" in (${list}));`;
  const created = `CREATE TABLE "o" ("kind" text NOT NULL, CONSTRAINT "o_kind_check" CHECK ("o"."kind" in ('a', 'b')), CONSTRAINT "o_other" CHECK ("o"."kind" <> 'z'));`;

  it("passes a check whose list only grows, and flags one that loses a value", () => {
    expect(why(swap("'a', 'b', 'c'"), [created])).toEqual([]);
    expect(why(swap("'a', 'c'"), [created])).toEqual([`"o_kind_check" may refuse what running code writes`]);
    // The value it lost was added by a later migration, not the first.
    expect(why(swap("'a', 'b'"), [created, swap("'a', 'b', 'c'")])).toHaveLength(1);
  });

  it("reads each list in its own place, and a longer `not in` as narrower", () => {
    const check = (rule: string) => `ALTER TABLE "o" ADD CONSTRAINT "c" CHECK (${rule});`;
    const from = (before: string, after: string) => why(check(after), [`CREATE TABLE "o" ("k" text);`, check(before)]);
    expect(from(`"o"."k" in ('a','b') and "o"."j" in ('x')`, `"o"."k" in ('a','b') and "o"."j" in ('x','y')`)).toEqual([]);
    expect(from(`"o"."k" in ('a','b') and "o"."j" in ('x')`, `"o"."k" in ('a') and "o"."j" in ('x','b')`)).toHaveLength(1);
    expect(from(`"o"."k" not in ('a','b')`, `"o"."k" not in ('a','b','c')`)).toHaveLength(1);
  });

  it("flags a check rewritten into another rule, though it names the same values", () => {
    const rewritten = `ALTER TABLE "o" ADD CONSTRAINT "o_kind_check" CHECK ("o"."kind" not in ('a', 'b'));`;
    expect(why(rewritten, [created])).toHaveLength(1);
  });
});

describe("auditMigrationLive", () => {
  const dirs: string[] = [];
  afterEach(() => {
    for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
  });
  const audit = (sql: string, age: number | null = null) => {
    const dir = mkdtempSync(join(tmpdir(), "live-"));
    dirs.push(dir);
    writeFileSync(join(dir, "0001_old.sql"), `DROP TABLE "before_the_check";`);
    writeFileSync(join(dir, "0002_new.sql"), sql);
    return auditMigrationLive(dir, { baseline: 1, commitAge: async () => age });
  };
  const drop = `DROP TABLE "a";`;

  it("reads only what comes after the baseline, and fails an unexplained removal", async () => {
    const problems = await audit(drop);
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain("0002_new.sql: drops a table");
  });

  it("takes a reason, but not an empty one", async () => {
    expect(await audit(`-- live-safe: nothing has read it since spring\n${drop}`)).toEqual([]);
    expect(await audit(`-- live-safe:\n${drop}`)).toHaveLength(1);
    expect(liveNote(`-- live-safe:\n${drop}`)).toBeNull();
  });

  it("holds a removal until the commit it names has been on main for the whole window", async () => {
    const noted = `-- needs-live: 5a0feb69\n${drop}`;
    expect(await audit(noted, null)).toEqual([expect.stringContaining("is not on main")]);
    expect(await audit(noted, 0.9)).toEqual([expect.stringContaining("0.9 days ago")]);
    expect(await audit(noted, 1)).toEqual([]);
  });
});
