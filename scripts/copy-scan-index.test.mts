import { describe, expect, it } from "vitest";
import { EMBED_DIM } from "../src/lib/card-scan/match";
import { parseHalfvec, publishScanIndexIn } from "./lib/scan-index";
import { MISSING_ORACLE_IDS_SQL, missingCardsRefusal } from "./copy-scan-index";

describe("db:copy:scan-index", () => {
  it("reads a halfvec's text back into floats, refusing one of the wrong length", () => {
    const out = new Float32Array(EMBED_DIM);
    parseHalfvec(`[${Array.from({ length: EMBED_DIM }, (_, i) => (i === 3 ? "0.5" : "0")).join(",")}]`, out, 0);
    expect(out[3]).toBe(0.5);
    expect(() => parseHalfvec("[1,2,3]", out, 0)).toThrow();
  });

  it("refuses a target whose catalog lacks more than 1% of the index's cards", () => {
    expect(missingCardsRefusal(1000, 10)).toBeNull();
    expect(missingCardsRefusal(1000, 11)).toMatch(/lacks 11 of the index's 1000 cards/);
    expect(missingCardsRefusal(0, 0)).toMatch(/no cards/);
  });

  // The index holds token rows whose oracle id is a token oracle id: production refused 997 of 35315 on 2026-12-10
  // because the count looked in `cards` alone. An id is known in `cards` OR `tokens`; the 1% share is unchanged.
  it("counts an index id as held when the target has it in cards or in tokens", () => {
    expect(MISSING_ORACLE_IDS_SQL).toMatch(/not exists \(select 1 from cards c where c\.oracle_id = o\.id\)/);
    expect(MISSING_ORACLE_IDS_SQL).toMatch(/and not exists \(select 1 from tokens t where t\.oracle_id = o\.id\)/);
    expect(missingCardsRefusal(35315, 997)).toMatch(/lacks 997/);
    expect(missingCardsRefusal(35315, 0)).toBeNull();
    expect(missingCardsRefusal(35315, 353)).toBeNull();
  });

  it("writes a copied row's embedding as the source printed it, never re-rounded through floats", async () => {
    const literal = `[${Array.from({ length: EMBED_DIM }, (_, i) => (i === 0 ? "0.0123" : "0")).join(",")}]`;
    const params: unknown[][] = [];
    const q = async (text: string, p?: unknown[]) => {
      if (text.startsWith("insert into scan_index ")) params.push(p ?? []);
      return { rows: text.startsWith("select count") ? [{ n: 1 }] : [] };
    };
    const vectors = new Float32Array(EMBED_DIM);
    parseHalfvec(literal, vectors, 0);
    await publishScanIndexIn(q, {
      version: "v", model: "m", keys: [["00000000-0000-0000-0000-000000000001", "0", "00000000-0000-0000-0000-000000000002"]],
      vectors, literals: [literal],
    });
    expect(params[0][3]).toBe(literal);
  });
});
