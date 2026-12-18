import { describe, expect, it, vi } from "vitest";

// Card of the week C1: the loader asks the PICTURED printing (`cards.scryfall_id`) for its flavor text and artist, and
// carries the answer onto the card. A query stand-in answers by what each read selects; the lore read is the one
// selecting `flavorText`, and the printing id it filters on is recorded so the test can check it is the pictured one.
const fake = vi.hoisted(() => {
  const state = { loreWhere: [] as unknown[], card: {} as Record<string, unknown>, lore: [] as unknown[] };
  const chain = (fields: Record<string, unknown> | undefined): unknown => {
    const isLore = !!fields && "flavorText" in fields;
    const answer = (): unknown => (fields === undefined ? [state.card] : isLore ? state.lore : []);
    const p: unknown = new Proxy({}, {
      get: (_t, prop) => {
        if (prop === "then") return (res: (v: unknown) => unknown, rej: (e: unknown) => unknown) => Promise.resolve().then(answer).then(res, rej);
        if (prop === "where" && isLore) return (cond: unknown) => { state.loreWhere.push(cond); return p; };
        return () => p;
      },
    });
    return p;
  };
  return { state, chain };
});
vi.mock("../../db", () => ({ db: { select: (fields?: Record<string, unknown>) => fake.chain(fields) } }));
vi.mock("./resolve", async (orig) => ({ ...(await orig<typeof import("./resolve")>()), resolvePublicSlug: async () => ({ kind: "ok", oracleId: CARD.oracleId }) }));

import { PgDialect } from "drizzle-orm/pg-core";
import type { SQL } from "drizzle-orm";
import { loadPublicCard } from "./card";

const CARD = {
  oracleId: "0b3f2c9e-6a41-4d8e-9c53-1f0a7e2d4b68", name: "Rootha, Mastering the Moment", manaCost: "{2}{U}{R}", cmc: 4,
  colorIdentity: ["U", "R"], typeLine: "Legendary Creature — Orc Sorcerer", oracleText: "Text.", keywords: [], commanderLegal: true,
  rarity: "mythic", gameChanger: false, imageUri: null, scryfallId: "9a1b2c3d-0000-4000-8000-000000000001", artCropUri: null,
  backImageUri: null, layout: "normal",
};

describe("the card loader's printing lore", () => {
  it("reads the pictured printing's flavor text and artist onto the card, and none when that printing has no row", async () => {
    fake.state.card = CARD;
    fake.state.lore = [{ flavorText: "Chasing it.", artist: "Lie Setiawan" }];
    const ok = await loadPublicCard("rootha-0b3f2c9e6a41");
    if (ok.kind !== "ok") throw new Error(`expected ok, got ${ok.kind}`);
    expect(ok.card.flavorText).toBe("Chasing it.");
    expect(ok.card.artist).toBe("Lie Setiawan");
    const where = new PgDialect().sqlToQuery(fake.state.loreWhere[0] as SQL);
    expect(where.params).toEqual([CARD.scryfallId]);

    fake.state.lore = [];
    const none = await loadPublicCard("rootha-0b3f2c9e6a41");
    if (none.kind !== "ok") throw new Error(`expected ok, got ${none.kind}`);
    expect(none.card.flavorText).toBeNull();
    expect(none.card.artist).toBeNull();
  });
});
