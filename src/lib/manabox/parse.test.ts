import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { resolveDeckListInput } from "../decks/import";
import { deckPasteCardCount } from "../decks/paste-count";
import { looksLikeCsv, missingRequiredColumn, parseCollectionCsv } from "./parse";

// import.meta.url, not __dirname: Vitest runs tests as ESM.
const fixturesDir = join(dirname(fileURLToPath(import.meta.url)), "__fixtures__");
const manabox = readFileSync(join(fixturesDir, "sample.csv"), "utf8");
const moxfield = readFileSync(join(fixturesDir, "moxfield.csv"), "utf8");
const archidekt = readFileSync(join(fixturesDir, "archidekt.csv"), "utf8");
const plain = readFileSync(join(fixturesDir, "plain.csv"), "utf8");

describe("parseCollectionCsv", () => {
  it("parses the ManaBox export shape (all seven columns present)", () => {
    const { rows } = parseCollectionCsv(manabox);
    expect(rows[0]).toEqual({
      name: "Sol Ring", setCode: "c21", collectorNumber: "263", quantity: 2,
      scryfallId: "83f43730-1c1f-4150-8771-d901c54bedd4",
      finish: "nonfoil", condition: "near_mint",
      line: 2,
    });
  });

  it("picks up the Collector number column", () => {
    const { rows } = parseCollectionCsv(manabox);
    expect(rows.map((r) => r.collectorNumber)).toEqual(["263", "7", "97"]);
  });

  it("keeps collector numbers as text (\"12a\", \"★\" are legal Scryfall values)", () => {
    const { rows } = parseCollectionCsv("Name,Quantity,Collector number\nDelver,1,12a\nPlains,1,★\n");
    expect(rows.map((r) => r.collectorNumber)).toEqual(["12a", "★"]);
  });

  it("accepts the alternative collector-number headers", () => {
    for (const header of ["Collector No", "Number", "CN"]) {
      const { rows } = parseCollectionCsv(`Name,Quantity,${header}\nSol Ring,1,263\n`);
      expect(rows[0].collectorNumber).toBe("263");
    }
  });

  it("leaves collectorNumber empty when the export has no such column", () => {
    const { rows } = parseCollectionCsv(plain);
    expect(rows[0].collectorNumber).toBe("");
  });

  it("still prefers `Set code` over `Set name` when both are present", () => {
    // findHeaderIndex tries candidates in order, so "set code" must stay ahead of "set".
    const { rows } = parseCollectionCsv(manabox);
    expect(rows[0].setCode).toBe("c21");   // not "commander 2021"
  });

  it("lowercases set codes so the printings join is exact (§3.3)", () => {
    const { rows } = parseCollectionCsv(manabox);
    expect(rows.map((r) => r.setCode)).toEqual(["c21", "c14", "2xm"]);
  });

  it("maps the Foil column onto Scryfall's finish vocabulary", () => {
    const { rows } = parseCollectionCsv(
      "Name,Quantity,Foil\nA,1,normal\nB,1,foil\nC,1,etched\nD,1,\nE,1,Foil Etched\n",
    );
    expect(rows.map((r) => r.finish)).toEqual(["nonfoil", "foil", "etched", "nonfoil", "etched"]);
  });

  it("reads a boolean-encoded Foil column, where 1 is foil and 0 is not", () => {
    // The old boolean allowlisted the non-foil values, so "1" was foil by falling through.
    // Inverting the allowlist drops that unless "1" is listed explicitly.
    const { rows } = parseCollectionCsv("Name,Quantity,Foil\nA,1,1\nB,1,0\n");
    expect(rows.map((r) => r.finish)).toEqual(["foil", "nonfoil"]);
  });

  it("falls back to nonfoil for any unrecognized finish value", () => {
    // Unknown strings must not become foil: that is what keeps the non-ManaBox exports
    // (Moxfield, Archidekt, Deckbox, bare Name,Qty) importing as they always have.
    const { rows } = parseCollectionCsv("Name,Quantity,Foil\nA,1,shiny\nB,1,0\nC,1,rainbow\n");
    expect(rows.map((r) => r.finish)).toEqual(["nonfoil", "nonfoil", "nonfoil"]);
  });

  it("carries the source line number on each row (header is line 1)", () => {
    const { rows } = parseCollectionCsv(manabox);
    expect(rows.map((r) => r.line)).toEqual([2, 3, 4]);
  });

  it("treats foil=`foil` as finish foil and foil=`normal` as finish nonfoil", () => {
    const { rows } = parseCollectionCsv(manabox);
    expect(rows[2].finish).toBe("foil");      // Lightning Bolt row is "foil"
    expect(rows[0].finish).toBe("nonfoil");   // Sol Ring row is "normal"
  });

  it("parses Moxfield-style headers (Count/Name/Edition/Foil, quoted fields)", () => {
    const { rows, errors } = parseCollectionCsv(moxfield);
    expect(errors).toEqual([]);
    expect(rows).toHaveLength(3);
    expect(rows[0]).toMatchObject({ name: "Sol Ring", quantity: 2, setCode: "c21", finish: "nonfoil" });
    expect(rows[2]).toMatchObject({ name: "Lightning Bolt", finish: "foil" });
  });

  it("parses Archidekt-style headers (Quantity/Name/Edition/Finish)", () => {
    const { rows } = parseCollectionCsv(archidekt);
    expect(rows[0]).toMatchObject({ name: "Sol Ring", quantity: 2, setCode: "c21", finish: "nonfoil" });
    expect(rows[1]).toMatchObject({ name: "Lightning Bolt", finish: "foil" });
  });

  it("parses a minimal plain CSV (Card Name + Qty only)", () => {
    const { rows, errors } = parseCollectionCsv(plain);
    expect(errors).toEqual([]);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toEqual({
      name: "Sol Ring", setCode: "", collectorNumber: "", quantity: 2,
      scryfallId: null, finish: "nonfoil", condition: null, line: 2,
    });
  });

  it("matches headers case-insensitively", () => {
    const { rows } = parseCollectionCsv("name,qty\nSol Ring,3\n");
    expect(rows[0]).toMatchObject({ name: "Sol Ring", quantity: 3 });
  });

  it("rejects a CSV missing a Name column", () => {
    const { rows, errors } = parseCollectionCsv("Foo,Quantity\nBar,1\n");
    expect(rows).toHaveLength(0);
    expect(errors[0].reason).toMatch(/name/i);
    expect(errors[0].line).toBe(1);
  });

  it("rejects a CSV missing a Quantity column", () => {
    const { rows, errors } = parseCollectionCsv("Name,Foo\nSol Ring,x\n");
    expect(rows).toHaveLength(0);
    expect(errors[0].reason).toMatch(/quantity/i);
    expect(errors[0].line).toBe(1);
  });

  it("reports rows with invalid quantity as errors with line numbers", () => {
    const { rows, errors } = parseCollectionCsv(manabox);
    expect(rows).toHaveLength(3);
    expect(errors).toHaveLength(1);
    expect(errors[0].line).toBe(5);
    expect(errors[0].reason).toMatch(/quantity/i);
  });

  it("rejects quantities above the 10,000 cap", () => {
    const { rows, errors } = parseCollectionCsv("Name,Quantity\nSol Ring,10001\nArcane Signet,10000\n");
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ name: "Arcane Signet", quantity: 10_000 });
    expect(errors).toHaveLength(1);
    expect(errors[0].reason).toMatch(/quantity/i);
  });

  it("handles CRLF line endings", () => {
    const { rows, errors } = parseCollectionCsv("Name,Quantity,Foil\r\nSol Ring,2,foil\r\nArcane Signet,1,\r\n");
    expect(errors).toHaveLength(0);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ name: "Sol Ring", quantity: 2, finish: "foil", line: 2 });
    expect(rows[1]).toMatchObject({ name: "Arcane Signet", quantity: 1, finish: "nonfoil", line: 3 });
  });

  it("uses the first match when a header appears twice", () => {
    const { rows, errors } = parseCollectionCsv("Name,Name,Quantity\nSol Ring,Wrong,3\n");
    expect(errors).toHaveLength(0);
    expect(rows[0]).toMatchObject({ name: "Sol Ring", quantity: 3 });
  });

  it("reports empty file as a parse error on line 1", () => {
    const { rows, errors } = parseCollectionCsv("");
    expect(rows).toHaveLength(0);
    expect(errors[0].line).toBe(1);
    expect(errors[0].reason).toMatch(/empty/i);
  });
});

describe("looksLikeCsv", () => {
  it("recognizes every fixture's own header row", () => {
    expect(looksLikeCsv(manabox)).toBe(true);
    expect(looksLikeCsv(moxfield)).toBe(true);
    expect(looksLikeCsv(archidekt)).toBe(true);
    expect(looksLikeCsv(plain)).toBe(true);
  });

  it("recognizes alternative header spellings, case-insensitively", () => {
    expect(looksLikeCsv("card name,count\nSol Ring,1\n")).toBe(true);
    expect(looksLikeCsv("NAME,QTY\nSol Ring,1\n")).toBe(true);
  });

  it("does not mistake a plain decklist for a CSV header", () => {
    expect(looksLikeCsv("1 Sol Ring\n1 Cultivate\n")).toBe(false);
    expect(looksLikeCsv("Commander\n1 Atraxa, Praetors' Voice\n\nDeck\n1 Sol Ring")).toBe(false);
  });

  it("is not CSV when the only cell is Name or Quantity alone — a single cell, no comma", () => {
    expect(looksLikeCsv("Name\nSol Ring\n")).toBe(false);
    expect(looksLikeCsv("Quantity\n1\n")).toBe(false);
  });

  it("is CSV for a multi-column header carrying only ONE of the two required columns", () => {
    // Reaching parseCollectionCsv even here matters: its own "header missing
    // Quantity column" error is the whole point — a header this test's
    // sibling above treats as plain text would instead fall through to the
    // paste parser and report "none of these lines matched a card".
    expect(looksLikeCsv("Name,Amount\nSol Ring,1\n")).toBe(true);
    expect(looksLikeCsv("Foo,Quantity\nSol Ring,1\n")).toBe(true);
  });

  it("is not CSV for a multi-column header with neither required column", () => {
    expect(looksLikeCsv("Set,Foil\nc21,foil\n")).toBe(false);
  });

  it("reads line 0 literally, exactly as parseCollectionCsv does — a leading blank line is not CSV", () => {
    expect(looksLikeCsv("\n\nName,Quantity\nSol Ring,1\n")).toBe(false);
  });

  it("is false for an empty string", () => {
    expect(looksLikeCsv("")).toBe(false);
  });
});

// Landing PR 7b: the upload's pre-check reads the header by the parser's own rule.
describe("missingRequiredColumn", () => {
  it("is null when both columns are there, through a BOM, a sep= line and CRLF", () => {
    expect(missingRequiredColumn("Name,Quantity\nSol Ring,1")).toBeNull();
    expect(missingRequiredColumn("\uFEFFName,Quantity\nSol Ring,1")).toBeNull();
    expect(missingRequiredColumn("sep=,\r\nName,Quantity\r\nSol Ring,1")).toBeNull();
  });
  it("is null for blank text and for a sep= line with no header after it yet", () => {
    expect(missingRequiredColumn("")).toBeNull();
    expect(missingRequiredColumn("  \n\n")).toBeNull();
    expect(missingRequiredColumn("sep=,")).toBeNull();
  });
  it("names Name when Name is missing, Quantity when only Quantity is, and Name when both are", () => {
    expect(missingRequiredColumn("Title,Quantity\nx,1")).toBe("Name");
    expect(missingRequiredColumn("Name,Amount\nx,1")).toBe("Quantity");
    expect(missingRequiredColumn("Title,Amount\nx,1")).toBe("Name");
  });
  it("reads a single-cell first line as a header with neither column", () => {
    expect(missingRequiredColumn("1 Sol Ring\n1 Cultivate")).toBe("Name");
  });
  it("agrees with the parser's own error on every case", () => {
    for (const t of ["Title,Quantity\nx,1", "Name,Amount\nx,1", "Title,Amount\nx,1", "sep=,\nName,Amount\nx,1", "\uFEFFcard,qty\nx,1"]) {
      const miss = missingRequiredColumn(t);
      const reason = parseCollectionCsv(t).errors[0]?.reason;
      expect(miss ? `header missing ${miss} column` : undefined).toBe(reason?.startsWith("header missing") ? reason : undefined);
    }
  });
});

describe("files saved again from a spreadsheet", () => {
  it.each([[";"], ["\t"]])("reads cells split on %j", (sep) => {
    const csv = [["Name", "Quantity", "Set code"], ["Sol Ring", "2", "CMR"], ["Atraxa, Praetors' Voice", "1", "C16"]].map((r) => r.join(sep)).join("\r\n");
    const { rows, errors } = parseCollectionCsv(csv);
    expect(errors).toEqual([]);
    expect(rows.map((r) => [r.name, r.quantity, r.setCode])).toEqual([["Sol Ring", 2, "cmr"], ["Atraxa, Praetors' Voice", 1, "c16"]]);
    expect(missingRequiredColumn(csv)).toBeNull();
    expect(looksLikeCsv(csv)).toBe(true);
  });

  it("skips a sep= line that names a tab", () => {
    expect(parseCollectionCsv("sep=\t\nName\tQuantity\nSol Ring\t1\n").rows.map((r) => r.name)).toEqual(["Sol Ring"]);
  });

  it("keeps the comma where a header cell holds a semicolon", () => {
    const { rows } = parseCollectionCsv('Name,Quantity,"Notes; mine"\nSol Ring,1,"a; b"\n');
    expect(rows.map((r) => r.name)).toEqual(["Sol Ring"]);
  });

  it("still names the missing column of a semicolon file", () => {
    expect(missingRequiredColumn("Name;Foo\nSol Ring;1\n")).toBe("Quantity");
  });
});

describe("a quoted cell with a line break in it", () => {
  it("is one row, never a card of its own, and the rows after it keep their line numbers", () => {
    const { rows, errors } = parseCollectionCsv('Name,Quantity,Notes\nSol Ring,1,"from Dana\nBrainstorm,2,see binder"\nOpt,4,\n');
    expect(errors).toEqual([]);
    expect(rows.map((r) => [r.name, r.quantity, r.line])).toEqual([["Sol Ring", 1, 2], ["Opt", 4, 4]]);
  });

  it("a stray quote that never closes costs its own line and nothing after it", () => {
    const { rows } = parseCollectionCsv('Name,Quantity,Notes\nSol Ring,1,"unclosed\nOpt,4,\n"Atraxa, Praetors\' Voice",1,\nBrainstorm,2,"a note"\n');
    expect(rows.map((r) => r.name)).toEqual(["Sol Ring", "Opt", "Atraxa, Praetors' Voice", "Brainstorm"]);
  });

  it("an inch mark inside a plain cell opens nothing", () => {
    const { rows } = parseCollectionCsv('Name,Quantity,Notes\nSol Ring,1,the 3" one\nOpt,4,a 5" one\n');
    expect(rows.map((r) => r.name)).toEqual(["Sol Ring", "Opt"]);
  });
});

describe("ManaBox lists (Binder Type)", () => {
  // The whole-collection export's own header. A made-up collection: a binder, a deck, and a wishlist.
  const HEADER = "Binder Name,Binder Type,Name,Set code,Set name,Collector number,Foil,Rarity,Quantity,ManaBox ID,Scryfall ID,Purchase price,Misprint,Altered,Signed,Condition,Language,Proxy,Purchase price currency,Added";
  const row = (place: string, type: string, name: string, quantity: string) =>
    `${place},${type},${name},C21,Commander 2021,263,normal,uncommon,${quantity},1,,1.50,false,false,false,near_mint,en,false,USD,2026-01-01T00:00:00.000Z`;
  const read = (...lines: string[]) => parseCollectionCsv([HEADER, ...lines].join("\n"));
  const names = (r: ReturnType<typeof read>) => r.rows.map((x) => [x.name, x.quantity, x.line]);

  it("counts binder and deck rows as owned and leaves list rows out", () => {
    const result = read(
      row("Wishlist", "list", "Mana Crypt", "3"),
      row("Main", "binder", "Sol Ring", "2"),
      row("Elves", "deck", "Llanowar Elves", "1"),
      row("Wishlist", "List", "Sol Ring", "1"),
    );
    expect(names(result)).toEqual([["Sol Ring", 2, 3], ["Llanowar Elves", 1, 4]]);
    expect(result.errors).toEqual([]);
    expect(result.listCards).toBe(4);
  });

  it("does not report an unreadable list row, and still reports a binder's", () => {
    const { errors, listCards } = read(
      row("Wishlist", "list", "Mana Crypt", "abc"),
      row("Main", "binder", "Sol Ring", "abc"),
      row("Main", "binder", "Opt", "1"),
    );
    expect(errors.map((e) => e.line)).toEqual([3]);
    expect(listCards).toBe(1);
  });

  it("keeps a row whose type is blank or unknown", () => {
    expect(names(read(row("", "", "Sol Ring", "1"), row("Box", "box", "Opt", "1"), row("Wishlist", "list", "Mana Crypt", "1"))))
      .toEqual([["Sol Ring", 1, 2], ["Opt", 1, 3]]);
  });

  it("reads a file that holds only lists whole", () => {
    expect(names(read(row("Shoebox", "list", "Sol Ring", "1"), row("Other", "list", "Opt", "3"))))
      .toEqual([["Sol Ring", 1, 2], ["Opt", 3, 3]]);
  });

  it("reads the lists when the only other row is unreadable, and reports that row", () => {
    const result = read(row("Shoebox", "list", "Sol Ring", "1"), row("Main", "binder", "Opt", "abc"));
    expect(names(result)).toEqual([["Sol Ring", 1, 2]]);
    expect(result.errors.map((e) => e.line)).toEqual([3]);
    expect(result.listCards).toBe(0);
  });

  it("keeps list rows for a deck import", () => {
    const text = [HEADER, row("Main", "binder", "Sol Ring", "1"), row("Ideas", "list", "Opt", "1")].join("\n");
    expect(parseCollectionCsv(text, { keepLists: true }).rows.map((r) => r.name)).toEqual(["Sol Ring", "Opt"]);
    expect(deckPasteCardCount(text)).toBe(2);
    expect(resolveDeckListInput(text)).toMatchObject({ kind: "rows", rows: [{ name: "Sol Ring" }, { name: "Opt" }] });
  });

  it("goes by Binder Type alone: a binder named Wishlist is owned", () => {
    expect(names(read(row("Wishlist", "binder", "Sol Ring", "1"), row("Trades", "list", "Opt", "1")))).toEqual([["Sol Ring", 1, 2]]);
  });
});
