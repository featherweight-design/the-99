import { beforeEach, describe, expect, it, vi } from "vitest";

const stub = vi.hoisted(() => ({ db: {} as Record<string, unknown> }));
vi.mock("../../db", () => ({ db: stub.db }));

import { MIN_CARDS, readRulings, saveRulings, type CardRuling } from "./rulings";

const ID = "76678885-3674-443d-b9a2-2a460cf6aac0";
const OTHER = "86678885-3674-443d-b9a2-2a460cf6aac1";
// The file's fields as Scryfall gives them (2026-12-30).
const entry = (over: Record<string, unknown> = {}) => ({
  object: "ruling", oracle_id: ID, source: "wotc", published_at: "2021-03-19", comment: "It affects its own abilities.", ...over,
});
async function* feed(...entries: Record<string, unknown>[]) { yield* entries; }

describe("readRulings", () => {
  it("groups by card, newest day first, a day's rulings in the file's order", async () => {
    const r = await readRulings(feed(
      entry({ comment: "One." }), entry({ comment: "Two." }), entry({ published_at: "2024-06-07", comment: "Three." }), entry({ oracle_id: OTHER }),
    ));
    expect(r.cards.get(ID)).toEqual([
      { date: "2024-06-07", text: "Three." }, { date: "2021-03-19", text: "One." }, { date: "2021-03-19", text: "Two." },
    ]);
    expect([r.cards.size, r.rulings]).toEqual([2, 4]);
  });

  it("leaves out what Wizards didn't write, and counts a repeated ruling once", async () => {
    const r = await readRulings(feed(entry(), entry(), entry({ source: "scryfall", comment: "A note." })));
    expect(r.cards.get(ID)).toHaveLength(1);
    expect(r.notWizards).toBe(1);
  });

  it.each([{ source: undefined }, { oracle_id: "nope" }, { published_at: "March 2021" }, { comment: null }])("refuses an entry whose shape has moved: %o", async (over) => {
    await expect(readRulings(feed(entry(over)))).rejects.toThrow(/rulings:/);
  });
});

describe("saveRulings", () => {
  let saved: number;
  let written: number;
  let deletes: number;
  beforeEach(() => {
    saved = 0;
    written = 0;
    deletes = 0;
    const tx = {
      select: () => ({ from: async () => [{ saved }] }),
      insert: () => ({ values: (rows: unknown[]) => ({ onConflictDoUpdate: () => ({ returning: async () => { written += rows.length; return rows; } }) }) }),
      delete: () => ({ where: () => ({ returning: async () => { deletes++; return []; } }) }),
    };
    stub.db.transaction = (run: (t: typeof tx) => unknown) => run(tx);
  });
  const cards = (n: number) => new Map<string, CardRuling[]>(Array.from({ length: n }, (_, i) => [`id-${i}`, [{ date: "2021-03-19", text: "One." }]]));

  it("writes every card in the file, then removes the ones it no longer lists", async () => {
    saved = MIN_CARDS;
    expect(await saveRulings({ cards: cards(MIN_CARDS) })).toEqual({ changed: MIN_CARDS, removed: 0 });
    expect([written, deletes]).toEqual([MIN_CARDS, 1]);
  });

  it("refuses a file that has collapsed, and writes nothing", async () => {
    await expect(saveRulings({ cards: cards(MIN_CARDS - 1) })).rejects.toThrow(/nothing saved/);
    saved = MIN_CARDS * 2;
    await expect(saveRulings({ cards: cards(MIN_CARDS) })).rejects.toThrow(/nothing saved/);
    expect([written, deletes]).toEqual([0, 0]);
  });
});
