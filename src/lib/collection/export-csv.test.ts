import { describe, expect, it } from "vitest";
import { parseCollectionCsv } from "../manabox/parse";
import { matchRows } from "./match";
import { BOM, buildExport, csvField, EXPORT_HEADER, MAX_ROW_QUANTITY, type ExportRow } from "./export-csv";

const T1 = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const T2 = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const P1 = "11111111-1111-4111-8111-111111111111";

const card = (o: Partial<ExportRow> = {}): ExportRow => ({
  type: "Card", name: "Sol Ring", setCode: "c21", collectorNumber: "263", quantity: 1, finish: "nonfoil",
  condition: null, scryfallId: P1, ...o,
});
const token = (o: Partial<ExportRow> = {}): ExportRow => ({
  type: "Token", name: "Soldier", setCode: "tc21", collectorNumber: "4", quantity: 2, finish: "nonfoil",
  condition: null, scryfallId: T1, ...o,
});

describe("csvField", () => {
  it("quotes a comma, a quote and a line break, doubling quotes", () => {
    expect(csvField("plain")).toBe("plain");
    expect(csvField("Kiki-Jiki, Mirror Breaker")).toBe('"Kiki-Jiki, Mirror Breaker"');
    expect(csvField('He said "hi"')).toBe('"He said ""hi"""');
  });
});

describe("buildExport", () => {
  it("starts with a BOM and the header, ends every line with CRLF", () => {
    const text = buildExport([card()]);
    expect(text.startsWith(BOM + EXPORT_HEADER.join(",") + "\r\n")).toBe(true);
    expect(text.endsWith("\r\n")).toBe(true);
    expect(text.split("\r\n")[1]).toBe(`Card,Sol Ring,C21,263,1,normal,,${P1}`);
  });

  it("writes a hand count above the parser's cap as several rows that add up", () => {
    const text = buildExport([token({ quantity: 25_000 })]);
    const { rows, errors } = parseCollectionCsv(text);
    expect(errors).toEqual([]);
    expect(rows.map((r) => r.quantity)).toEqual([MAX_ROW_QUANTITY, MAX_ROW_QUANTITY, 5_000]);
  });

  it("writes nothing for a holding below 1", () => {
    expect(buildExport([card({ quantity: 0 })])).toBe(buildExport([]));
  });

  it("defuses a condition a spreadsheet would run as a formula, and folds line breaks", () => {
    const line = buildExport([card({ condition: "=1+1" }), card({ name: "Two\nLines" })]).split("\r\n");
    expect(line[1]).toContain(",'=1+1,");
    expect(line[2]).toContain("Two Lines");
  });
});

describe("round trip through the upload parser (Replace semantics)", () => {
  const source: ExportRow[] = [
    card(),
    card({ finish: "foil" }),
    card({ finish: "etched", quantity: 3 }),
    card({ condition: "near_mint", quantity: 2 }),
    card({ name: "Kiki-Jiki, Mirror Breaker", setCode: "mh2", collectorNumber: "1★", scryfallId: null }),
    card({ name: 'Odd "Quote" Name', collectorNumber: "", scryfallId: null }),
    token(),
    token({ name: "Soldier // Eldrazi", scryfallId: T2, setCode: "sld", collectorNumber: "1969", quantity: 12_000 }),
  ];

  it("reads back the same holdings", () => {
    const { rows, errors } = parseCollectionCsv(buildExport(source));
    expect(errors).toEqual([]);
    const key = (r: { name: string; setCode: string; collectorNumber: string; finish: string; condition: string | null; scryfallId: string | null }) =>
      [r.name, r.setCode, r.collectorNumber, r.finish, r.condition ?? "", r.scryfallId ?? ""].join("|");
    const total = (list: { quantity: number }[] & unknown[], k: (r: never) => string) => {
      const m = new Map<string, number>();
      for (const r of list as { quantity: number }[]) m.set(k(r as never), (m.get(k(r as never)) ?? 0) + r.quantity);
      return m;
    };
    const want = total(source as never, key as never);
    const got = total(rows as never, key as never);
    // Source set codes are lowercase in the database and capitals in the file; the parser lowercases them back.
    expect([...got]).toEqual([...want]);
  });

  it("matches cards by printing id, then name, and tokens by printing id to the same counts", () => {
    const { rows } = parseCollectionCsv(buildExport(source));
    const solOracle = "ffffffff-ffff-4fff-8fff-ffffffffffff";
    const catalog = [
      { oracleId: solOracle, scryfallId: P1, name: "Sol Ring", layout: "normal", typeLine: "Artifact" },
      { oracleId: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee", scryfallId: "22222222-2222-4222-8222-222222222222", name: "Kiki-Jiki, Mirror Breaker", layout: "normal", typeLine: "Legendary Creature" },
      { oracleId: "dddddddd-dddd-4ddd-8ddd-dddddddddddd", scryfallId: "33333333-3333-4333-8333-333333333333", name: 'Odd "Quote" Name', layout: "normal", typeLine: "Creature" },
    ];
    const res = matchRows(rows, catalog, {
      printings: [{ scryfallId: P1, oracleId: solOracle }],
      skippedScryfallIds: [T1, T2],
      tokenPrintings: [{ scryfallId: T1, tokenOracleId: "t1" }, { scryfallId: T2, tokenOracleId: "t2" }],
      tokensRead: true,
    });
    expect(res.unmatched).toEqual([]);
    expect(res.matched.reduce((n, m) => n + m.row.quantity, 0)).toBe(1 + 1 + 3 + 2 + 1 + 1);
    const byToken = new Map<string, number>();
    for (const t of res.tokenRows) byToken.set(t.tokenOracleId, (byToken.get(t.tokenOracleId) ?? 0) + t.row.quantity);
    expect(Object.fromEntries(byToken)).toEqual({ t1: 2, t2: 12_000 });
  });
});

describe("formula defanging", () => {
  it("quotes a set code or collector number a spreadsheet would run, and leaves real ones alone", () => {
    const line = buildExport([card({ setCode: "=cmd", collectorNumber: "@SUM(1)" }), card({ collectorNumber: "1★" })]).split("\r\n");
    expect(line[1]).toContain(",'=CMD,'@SUM(1),");
    expect(line[2]).toContain(",C21,1★,");
  });
});
