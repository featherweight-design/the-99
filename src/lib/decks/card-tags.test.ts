import { PgDialect } from "drizzle-orm/pg-core";
import type { SQL } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";

const execute = vi.fn();
const txExecute = vi.fn();
vi.mock("../../db", () => ({
  db: {
    execute: (q: SQL) => execute(q),
    transaction: (fn: (tx: { execute: (q: SQL) => unknown }) => unknown) => fn({ execute: (q: SQL) => txExecute(q) }),
  },
}));

import { deleteDeckTagFor, loadDeckCardTags, renameDeckTagFor, restoreDeckTagFor, setCardTagFor } from "./card-tags";

const DECK = "11111111-1111-4111-8111-111111111111";
const CARD = "22222222-2222-4222-8222-222222222222";
const text = (q: SQL) => new PgDialect().sqlToQuery(q);
const sqlOf = (mock: typeof execute, i: number) => text(mock.mock.calls[i][0] as SQL);

beforeEach(() => { execute.mockReset(); txExecute.mockReset(); });

describe("loadDeckCardTags", () => {
  it("names the owner in both reads, scopes to membership, and leaves this deck's tags out of the other decks'", async () => {
    execute
      .mockResolvedValueOnce({ rows: [{ oracle_id: CARD, tag: "Ramp" }] })
      .mockResolvedValueOnce({ rows: [{ tag: "ramp", decks: 3 }, { tag: "Stax", decks: 2 }] });
    const read = await loadDeckCardTags("user_1", DECK);
    for (const i of [0, 1]) {
      const { sql, params } = sqlOf(execute, i);
      expect(sql).toContain("d.user_id = $");
      expect(params).toContain("user_1");
      expect(sql).toContain("t.removed_at is null");
      expect(sql).toContain("dc.deck_id = t.deck_id and dc.oracle_id = t.oracle_id");
    }
    expect(sqlOf(execute, 1).sql).toContain("t.deck_id <> $");
    expect(sqlOf(execute, 0).sql).toContain("order by t.created_at");
    expect(read).toEqual({ tags: [{ oracleId: CARD, tag: "Ramp" }], elsewhere: [{ tag: "Stax", decks: 2 }] });
  });
});

describe("setCardTagFor", () => {
  it("refuses empty or over-long words before any query", async () => {
    expect(await setCardTagFor("user_1", DECK, CARD, "   ", true)).toEqual({ ok: false, reason: "bad" });
    expect(await setCardTagFor("user_1", DECK, CARD, "x".repeat(25), true)).toEqual({ ok: false, reason: "bad" });
    expect(txExecute).not.toHaveBeenCalled();
  });

  it("refuses a deck that isn't the reader's, under the row lock", async () => {
    txExecute.mockResolvedValueOnce({ rows: [] });
    expect(await setCardTagFor("user_1", DECK, CARD, "Ramp", true)).toEqual({ ok: false, reason: "gone" });
    const { sql } = sqlOf(txExecute, 0);
    expect(sql).toContain("d.user_id = $");
    expect(sql).toContain("for update");
  });

  it("refuses a card the deck does not hold", async () => {
    txExecute.mockResolvedValueOnce({ rows: [{}] }).mockResolvedValueOnce({ rows: [{ held: false }] });
    expect(await setCardTagFor("user_1", DECK, CARD, "Ramp", true)).toEqual({ ok: false, reason: "gone" });
    expect(txExecute).toHaveBeenCalledTimes(2);
  });

  it("takes this deck's spelling case-blind before another deck's (T4, X2)", async () => {
    txExecute
      .mockResolvedValueOnce({ rows: [{}] })
      .mockResolvedValueOnce({ rows: [{ held: true }] })
      .mockResolvedValueOnce({ rows: [{ tag: "STAX", here: false }, { tag: "Stax", here: true }] })
      .mockResolvedValueOnce({ rows: [] });
    expect(await setCardTagFor("user_1", DECK, CARD, " stax ", true)).toEqual({ ok: true, tag: "Stax" });
    const insert = sqlOf(txExecute, 3);
    expect(insert.sql).toContain("on conflict (deck_id, oracle_id, lower(tag)) do update set removed_at = null");
    // A tag put on again goes last in the card's order (the Tags row's hint names the first), as the page drew it.
    expect(insert.sql).toContain("else now() end");
    expect(insert.params).toContain("Stax");
  });

  it("takes a tag off case-blind with no membership check", async () => {
    txExecute.mockResolvedValueOnce({ rows: [{}] }).mockResolvedValueOnce({ rows: [] });
    expect(await setCardTagFor("user_1", DECK, CARD, "ramp", false)).toEqual({ ok: true, tag: "ramp" });
    expect(sqlOf(txExecute, 1).sql).toContain("lower(tag) = lower($");
  });
});

describe("renameDeckTagFor", () => {
  it("merges into another tag's spelling case-blind, dropping the old row where a card carries both", async () => {
    txExecute
      .mockResolvedValueOnce({ rows: [{}] })
      .mockResolvedValueOnce({ rows: [{ tag: "Landfall", here: true }, { tag: "Wincons", here: true }] })
      .mockResolvedValue({ rows: [] });
    expect(await renameDeckTagFor("user_1", DECK, "Landfall", "wincons")).toEqual({ ok: true, tag: "Wincons" });
    expect(sqlOf(txExecute, 2).sql).toContain("delete from deck_card_tags o");
    expect(sqlOf(txExecute, 3).sql).toContain("update deck_card_tags set tag = $");
  });

  it("allows a change of case alone", async () => {
    txExecute.mockResolvedValueOnce({ rows: [{}] }).mockResolvedValueOnce({ rows: [{ tag: "ramp", here: true }] }).mockResolvedValue({ rows: [] });
    expect(await renameDeckTagFor("user_1", DECK, "ramp", "Ramp")).toEqual({ ok: true, tag: "Ramp" });
  });
});

describe("deleteDeckTagFor and restoreDeckTagFor", () => {
  const OUT = "33333333-3333-4333-8333-333333333333";

  it("deletes live and dormant rows in one statement, and names each kind of card for Undo", async () => {
    txExecute.mockResolvedValueOnce({ rows: [{}] }).mockResolvedValueOnce({
      rows: [{ oracle_id: CARD, tag: "Ramp", live: true }, { oracle_id: OUT, tag: "Ramp", live: false }],
    });
    expect(await deleteDeckTagFor("user_1", DECK, "ramp")).toEqual({ ok: true, tag: "Ramp", oracleIds: [CARD], dormant: [OUT] });
    const { sql } = sqlOf(txExecute, 1);
    expect(sql).toContain("lower(tag) = lower($");
    expect(sql).not.toContain("removed_at is null and");
  });

  it("Undo puts the tag back live on held cards and dormant on cards still out, in the deck's live spelling", async () => {
    txExecute
      .mockResolvedValueOnce({ rows: [{}] })
      // Since the Delete the player made RAMP on another card: Undo takes that spelling, so the deck never holds two.
      .mockResolvedValueOnce({ rows: [{ tag: "RAMP", here: true }] })
      .mockResolvedValue({ rows: [] });
    expect(await restoreDeckTagFor("user_1", DECK, "Ramp", [CARD], [OUT])).toEqual({ ok: true, tag: "RAMP" });
    const live = sqlOf(txExecute, 2);
    expect(live.sql).toContain("from deck_cards dc");
    expect(live.params).toContain("RAMP");
    const dormant = sqlOf(txExecute, 3);
    expect(dormant.sql).toContain("removed_at)");
    expect(dormant.sql).toContain("not exists (select 1 from deck_cards dc where dc.deck_id = $");
    expect(dormant.sql).toContain("do nothing");
  });
});
