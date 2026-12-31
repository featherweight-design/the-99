import { PgDialect } from "drizzle-orm/pg-core";
import type { SQL } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ known: true, low: null as number | null, wrote: 1, inserts: [] as unknown[][], kinds: vi.fn(), fail: false, deck: null as unknown, deleted: vi.fn() }));
vi.mock("../../db", () => {
  const db = {
    execute: async (q: SQL) => {
      const { sql, params } = new PgDialect().sqlToQuery(q);
      if (h.fail) throw new Error("down");
      if (sql.includes("insert into precon_alerts")) { h.inserts.push(params); return { rows: [], rowCount: h.wrote }; }
      if (sql.includes("from precons pn")) return { rows: h.deck ? [h.deck] : [] };
      return { rows: h.known ? [{}] : [] };
    },
    transaction: (run: (tx: unknown) => unknown) => run(db),
    delete: () => ({ where: async (w: SQL) => { h.deleted(new PgDialect().sqlToQuery(w).params); } }),
  };
  return { db };
});
vi.mock("../feed/prefs", () => ({ setFeedKinds: h.kinds }));
vi.mock("./price-read", () => ({ loadPreconPrices: async () => ({ "MSC:doomprevails": { regular: { lowCents: h.low } } }) }));

import { endPreconAlerts, parseAlertInput, savePreconAlert } from "./price-alerts";

const input = { key: "MSC:doomprevails", edition: "regular" as const, deck: "Doom Prevails", cents: 7000 };
beforeEach(() => { h.known = true; h.low = 7938; h.wrote = 1; h.inserts = []; h.fail = false; h.deck = null; h.kinds.mockReset(); h.deleted.mockReset(); });

describe("parseAlertInput", () => {
  it("takes a figure or a removal, and only the key's own deck name", () => {
    expect(parseAlertInput(input)).toEqual(input);
    expect(parseAlertInput({ ...input, cents: null })).toMatchObject({ cents: null });
    for (const bad of [null, { ...input, deck: "Free money" }, { ...input, edition: "gold" }, { ...input, key: "x" }, { ...input, cents: 0 }, { ...input, cents: 70.5 }, { ...input, cents: "7000" }]) expect(parseAlertInput(bad)).toBeNull();
  });
});

describe("savePreconAlert", () => {
  it("writes the alert and turns the price news on", async () => {
    expect(await savePreconAlert("u1", "manapool", input)).toEqual({ ok: true });
    expect(h.inserts[0]).toEqual(expect.arrayContaining(["u1", "MSC:doomprevails", "regular", "Doom Prevails", 7000]));
    expect(h.kinds).toHaveBeenCalledWith("u1", ["price-drop"], expect.any(Date), ["price-drop"], expect.anything());
  });
  it("refuses a figure the deck already costs, and takes any while none is for sale", async () => {
    h.low = 7000;
    expect(await savePreconAlert("u1", "manapool", input)).toEqual({ ok: false, reason: "already", lowCents: 7000 });
    expect(h.inserts).toEqual([]);
    h.low = null;
    expect(await savePreconAlert("u1", "cardkingdom", input)).toEqual({ ok: true });
  });
  it("refuses a deck no store has listed, and one alert too many, leaving the news alone", async () => {
    h.known = false;
    expect(await savePreconAlert("u1", "manapool", input)).toEqual({ ok: false, reason: "invalid" });
    h.known = true; h.wrote = 0;
    expect(await savePreconAlert("u1", "manapool", input)).toEqual({ ok: false, reason: "invalid" });
    expect(h.kinds).not.toHaveBeenCalled();
  });
});

describe("endPreconAlerts", () => {
  it("ends the deck's alerts by its plain edition's name", async () => {
    h.deck = { set_code: "msc", name: "Doom Prevails" };
    await endPreconAlerts("u1", "DP");
    expect(h.deleted).toHaveBeenCalledWith(["u1", "MSC:doomprevails"]);
  });
  it("never fails the add it follows", async () => {
    h.fail = true;
    const said = vi.spyOn(console, "error").mockImplementationOnce(() => {});
    await expect(endPreconAlerts("u1", "DP")).resolves.toBeUndefined();
    expect(said).toHaveBeenCalled();
  });
});
