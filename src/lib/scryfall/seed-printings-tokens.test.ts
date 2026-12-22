import { beforeEach, describe, expect, it, vi } from "vitest";

const H = vi.hoisted(() => ({
  order: [] as string[],
  entries: [] as Record<string, unknown>[],
  known: [] as { oracleId: string }[],
  published: [] as unknown[],
  publishThrows: false,
  inserted: [] as unknown[],
  conflicts: [] as { table: unknown; set: Record<string, unknown> }[],
  removed: [] as { pairs: unknown; after: number }[],
  sharing: [] as Record<string, string>[],
}));

vi.mock("./one-language", async (orig) => ({
  ...(await orig<typeof import("./one-language")>()),
  storedSharingNumber: async () => H.sharing,
  onlyForeign: async (pairs: { duplicate: string }[]) => pairs.filter((p) => p.duplicate.startsWith("ja")),
  removeLanguageDuplicates: async (pairs: unknown[]) => { H.removed.push({ pairs, after: H.inserted.length }); return pairs.length; },
}));

vi.mock("../../db", () => {
  const insertChain = (table: unknown) => ({
    values: (rows: unknown[]) => {
      H.inserted.push(...rows);
      return { onConflictDoUpdate: async (c: { set: Record<string, unknown> }) => { H.conflicts.push({ table, set: c.set }); } };
    },
    _t: table,
  });
  const tx = {
    execute: async () => ({ rows: [{ count: 1, base_set_size: 5 }] }),
  };
  return {
    db: {
      select: () => ({ from: async () => H.known }),
      insert: insertChain,
      execute: async () => ({ rows: [] }),
      transaction: async (fn: (t: typeof tx) => unknown) => fn(tx),
    },
  };
});
vi.mock("./bulk", () => ({
  fetchBulkIndex: async () => ({ jsonlDownloadUri: "x", compressedSize: 1 }),
  streamBulkEntries: async function* () { for (const e of H.entries) yield e; },
}));
vi.mock("../cache/stamp-catalog", () => ({ stampCatalogRefresh: async () => { H.order.push("stamp"); } }));
vi.mock("../tokens/publish", () => ({
  publishTokenCatalog: async (catalog: unknown) => {
    H.order.push("publish");
    H.published.push(catalog);
    if (H.publishThrows) throw new Error("publish failed");
    return { status: "skipped", reason: "test" };
  },
}));

import { getTableColumns } from "drizzle-orm";
import { printings } from "../../db/schema";
import { seedPrintings } from "./seed-printings";

const CARD = "cccccccc-0000-4000-8000-000000000001";
const TOKEN = "11111111-1111-4111-8111-111111111111";
const TOKEN_PRINTING = "aaaaaaa1-0000-4000-8000-000000000001";

const entries = () => [
  // A real card that makes the token: an ordinary printing AND a maker.
  { id: "p-1", oracle_id: CARD, layout: "normal", name: "Maker", type_line: "Creature", set: "tst", collector_number: "1",
    all_parts: [{ id: TOKEN_PRINTING, component: "token" }] },
  { id: TOKEN_PRINTING, oracle_id: TOKEN, layout: "token", name: "Treasure", type_line: "Token Artifact", set: "ttst", collector_number: "1" },
  { id: "emb-1", oracle_id: "eeeeeeee-0000-4000-8000-000000000001", layout: "emblem", name: "Emblem", type_line: "Emblem", set: "temb", collector_number: "1" },
];

describe("seedPrintings keeps one language per number", () => {
  beforeEach(() => {
    H.order = []; H.published = []; H.inserted = []; H.conflicts = []; H.publishThrows = false;
    H.removed = []; H.sharing = []; H.known = [{ oracleId: CARD }];
  });
  const printing = (id: string, lang: string, number: string) =>
    ({ id, lang, oracle_id: CARD, layout: "normal", name: "Maker", type_line: "Creature", set: "tst", collector_number: number });

  it("stores the English record and the foreign-only number, never the foreign twin", async () => {
    H.entries = [printing("ja-1", "ja", "1"), printing("en-1", "en", "1"), printing("ja-2", "ja", "2")];
    const r = await seedPrintings();
    expect((H.inserted as { scryfallId: string }[]).map((p) => p.scryfallId)).toEqual(["en-1", "ja-2"]);
    expect(r).toMatchObject({ upserted: 2, skippedLanguage: 1, removedLanguage: 1 });
    // Handed to the delete, and only once every row is written: the English twin has to be stored first.
    expect(H.removed).toEqual([{ pairs: [{ duplicate: "ja-1", english: "en-1" }], after: 2 }]);
  });

  it("deletes a stored duplicate the bulk no longer holds, and counts it by set", async () => {
    H.entries = [printing("en-1", "en", "1")];
    H.sharing = ["en-1", "ja-1", "reissued-1"].map((scryfallId) => ({ scryfallId, oracleId: CARD, setCode: "tst", collectorNumber: "1" }));
    const r = await seedPrintings();
    expect(r).toMatchObject({ skippedLanguage: 0, withdrawn: { tst: 1 }, removedLanguage: 1 });
    expect(H.removed).toEqual([{ pairs: [{ duplicate: "ja-1", english: "en-1", setCode: "tst" }], after: 1 }]);
  });
});

describe("seedPrintings feeds the token collector", () => {
  beforeEach(() => {
    H.order = []; H.published = []; H.inserted = []; H.conflicts = []; H.publishThrows = false;
    H.entries = entries(); H.known = [{ oracleId: CARD }];
  });

  it("hands the publisher the tokens and links from the same pass, leaving the printing counters alone", async () => {
    const r = await seedPrintings();
    const catalog = H.published[0] as { tokens: { oracleId: string }[]; links: unknown[]; printings: unknown[] };
    expect(catalog.tokens.map((t) => t.oracleId)).toEqual([TOKEN]);
    expect(catalog.links).toEqual([{ cardOracleId: CARD, tokenOracleId: TOKEN }]);
    // The existing counters: one ordinary printing, the token and the emblem both skipped by layout.
    expect(r).toMatchObject({ upserted: 1, skippedLayout: 2, skippedOrphan: 0, skippedReversible: 0 });
    expect(r.tokens).toEqual({ status: "skipped", reason: "test" });
  });

  it("publishes tokens before the catalog stamp, so the stamp covers them", async () => {
    await seedPrintings();
    expect(H.order).toEqual(["publish", "stamp"]);
  });

  it("still stamps the catalog when the token publish throws", async () => {
    H.publishThrows = true;
    await expect(seedPrintings()).rejects.toThrow("publish failed");
    expect(H.order).toEqual(["publish", "stamp"]);
  });
});

describe("seedPrintings refreshes every printing column on a re-run", () => {
  beforeEach(() => {
    H.order = []; H.published = []; H.inserted = []; H.conflicts = []; H.publishThrows = false;
    H.entries = entries(); H.known = [{ oracleId: CARD }];
  });

  it("updates every column but the key and the post-load pass's is_representative, illustration_id included", async () => {
    await seedPrintings();
    const upsert = H.conflicts.find((c) => c.table === printings);
    expect(upsert).toBeDefined();
    // A column left out of the set is filled for new printings only: an existing row keeps its old value forever
    // (illustration_id would stay null and the signature picker would draw duplicate tiles).
    const expected = Object.keys(getTableColumns(printings)).filter((k) => k !== "scryfallId" && k !== "isRepresentative");
    expect(Object.keys(upsert!.set).sort()).toEqual(expected.sort());
  });
});
