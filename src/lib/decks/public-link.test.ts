// The owner's public link write: the token alone, the owner in the WHERE, only on a change; an ended token is never live
// again, checked before the UPDATE and again after it (a concurrent end commits while the UPDATE waits).
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ deck: vi.fn(), retired: vi.fn(), update: vi.fn(), calls: [] as string[] }));

vi.mock("../../db", async (orig) => {
  const real = await orig<typeof import("../../db")>();
  const tx = {
    // The deck's own row (`for update`), or a look in the retired table.
    select: (shape: Record<string, unknown>) => ({
      from: () => ({
        where: () => ("publicToken" in shape
          ? { for: () => (m.calls.push("deck"), m.deck()) }
          : (m.calls.push("retired"), m.retired())),
      }),
    }),
    update: () => ({ set: () => ({ where: () => (m.calls.push("update"), m.update()) }) }),
  };
  return { db: { ...real.db, update: real.db.update.bind(real.db), transaction: async (fn: (t: typeof tx) => unknown) => fn(tx) } };
});

import { publicTokenUpdate, setDeckPublicToken } from "./public-link";

const DECK = "11111111-1111-4111-8111-111111111111";
const T = "Ab3_-Zz09xYq";

beforeEach(() => {
  m.calls.length = 0;
  m.deck.mockReset().mockResolvedValue([{ publicToken: null }]);
  m.retired.mockReset().mockResolvedValue([]);
  m.update.mockReset().mockResolvedValue(undefined);
});

describe("setDeckPublicToken", () => {
  it("writes a fresh token: retired looked up before and after the UPDATE", async () => {
    expect(await setDeckPublicToken("user_1", DECK, T)).toBe("ok");
    expect(m.calls).toEqual(["deck", "retired", "update", "retired"]);
  });

  it("answers missing for a deck that is not the owner's, and writes nothing", async () => {
    m.deck.mockResolvedValue([]);
    expect(await setDeckPublicToken("user_1", DECK, T)).toBe("missing");
    expect(m.calls).toEqual(["deck"]);
  });

  it("writes nothing when the token is already the deck's", async () => {
    m.deck.mockResolvedValue([{ publicToken: T }]);
    expect(await setDeckPublicToken("user_1", DECK, T)).toBe("ok");
    expect(m.calls).toEqual(["deck"]);
  });

  it("refuses a token that was ever live, before the UPDATE", async () => {
    m.retired.mockResolvedValue([{ token: T }]);
    expect(await setDeckPublicToken("user_1", DECK, T)).toBe("taken");
    expect(m.calls).toEqual(["deck", "retired"]);
  });

  it("rolls back as taken when the token was ended while the UPDATE waited", async () => {
    m.retired.mockResolvedValueOnce([]).mockResolvedValueOnce([{ token: T }]);
    expect(await setDeckPublicToken("user_1", DECK, T)).toBe("taken");
    expect(m.calls).toEqual(["deck", "retired", "update", "retired"]);
  });

  it("answers taken when the unique index refuses the token", async () => {
    m.update.mockRejectedValue(Object.assign(new Error("duplicate key"), { code: "23505" }));
    expect(await setDeckPublicToken("user_1", DECK, T)).toBe("taken");
  });

  it("ends a link with no retired look: null is never refused", async () => {
    m.deck.mockResolvedValue([{ publicToken: T }]);
    expect(await setDeckPublicToken("user_1", DECK, null)).toBe("ok");
    expect(m.calls).toEqual(["deck", "update"]);
  });
});

describe("publicTokenUpdate (the statement setDeckPublicToken issues)", () => {
  it("sets the token alone: not last_edited_at", () => {
    const q = publicTokenUpdate("user_1", DECK, T).toSQL();
    expect(q.sql).toMatch(/^update "decks" set "public_token" = \$1 where/);
    expect(q.sql).not.toContain("last_edited_at");
  });

  it("names the owner and writes only a change, null included", () => {
    for (const token of [T, null]) {
      const q = publicTokenUpdate("user_1", DECK, token).toSQL();
      expect(q.sql).toContain('"decks"."user_id" = ');
      expect(q.sql).toContain('"decks"."public_token" is distinct from ');
      expect(q.params).toEqual([token, DECK, "user_1", token]);
    }
  });
});
