import { PgDialect } from "drizzle-orm/pg-core";
import type { SQL } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ alerts: [] as object[], today: [] as object[], standing: 1, deletes: 0, deleteSql: "", rolledBack: 0, on: true, record: vi.fn(async (..._a: unknown[]) => true) }));
const sqlOf = (q: SQL) => new PgDialect().sqlToQuery(q).sql;
vi.mock("../../db", () => ({
  db: {
    execute: async (q: SQL) => ({ rows: sqlOf(q).includes("join user_prefs") ? h.alerts : h.today }),
    transaction: async (fn: (tx: unknown) => Promise<unknown>) => {
      try { return await fn({ execute: async (q: SQL) => { h.deletes += 1; h.deleteSql = sqlOf(q); return { rows: [], rowCount: h.standing }; } }); } catch (e) { h.rolledBack += 1; throw e; }
    },
  },
}));
vi.mock("../flags/snapshot", () => ({ readSwitchSnapshot: async () => ({}) }));
vi.mock("../flags/resolve", () => ({ resolveEnv: () => ({}) }));
vi.mock("./price-flag", () => ({ preconPricesEnabled: () => h.on }));
vi.mock("./price-read", () => ({ preconFilesByKey: async () => new Map([["MSC:doomprevails", { fileName: "DP", name: "Doom Prevails" }]]) }));
vi.mock("../stores/preference", () => ({ storeOf: (s: string | null) => s ?? "manapool" }));
vi.mock("../push/enqueue", () => ({ newBatchKey: () => "batch" }));
vi.mock("../push/kind-gate", async () => { const { sql } = await import("drizzle-orm"); return { feedOrPushWanted: () => sql`true` }; });
vi.mock("../social/feed-write", () => ({ recordFeedItem: h.record }));

import { alertGoesOff, noticePreconAlerts, todayPricesQuery } from "./price-notice";

const alert = (over: object = {}) => ({ user_id: "u1", deck_key: "MSC:doomprevails", edition: "regular", deck_name: "Doom Prevails", target_cents: 7000, preferred_store: null, ...over });
const price = (over: object = {}) => ({ deck_key: "MSC:doomprevails", edition: "regular", store: "manapool", day: "2027-01-28", price_cents: 6950, market_cents: 8000, quantity: 2, url: "https://manapool.com/x", before_cents: 7938, ...over });
const run = () => noticePreconAlerts({} as NodeJS.ProcessEnv);
beforeEach(() => { h.alerts = [alert()]; h.today = [price()]; h.standing = 1; h.deletes = 0; h.rolledBack = 0; h.on = true; h.record.mockReset().mockResolvedValue(true); });

describe("alertGoesOff", () => {
  const p = { price_cents: 7000, market_cents: null, quantity: null };
  it("at the figure or under it, while one is for sale", () => {
    expect(alertGoesOff(7000, p)).toBe(true);
    expect(alertGoesOff(6999, p)).toBe(false);
    expect(alertGoesOff(7000, { ...p, quantity: 0 })).toBe(false);
  });
  it("not at under half the going rate, which is a listing's mistake", () => {
    expect(alertGoesOff(7000, { ...p, price_cents: 4000, market_cents: 8000 })).toBe(true);
    expect(alertGoesOff(7000, { ...p, price_cents: 3999, market_cents: 8000 })).toBe(false);
  });
});

describe("todayPricesQuery", () => {
  it("reads each store's newest day while it is recent, and a `was` that was for sale", () => {
    const { sql, params } = new PgDialect().sqlToQuery(todayPricesQuery(new Date("2027-01-28T09:45:00Z")));
    expect(sql).toContain("hd.store = pp.store and hd.day = pp.day");
    expect(sql).toContain("pb.quantity is distinct from 0");
    expect(params).toEqual(["2027-01-26"]);
  });
});

describe("noticePreconAlerts", () => {
  it("tells the reader once and ends the alert in the same write", async () => {
    expect(await run()).toEqual({ alerts: 1, switchedOff: 0, noticed: 1, failed: 0 });
    expect(h.deletes).toBe(1);
    expect(h.deleteSql).toContain("up.preferred_store is not distinct from");
    expect(h.record).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
      userId: "u1", kind: "price-drop", dedupeKey: "precon:MSC:doomprevails:regular:manapool:2027-01-28",
      data: { store: "manapool", toCents: 6950, fromCents: 7938, precon: { name: "Doom Prevails", edition: "regular", alertCents: 7000, quantity: 2, url: "https://manapool.com/x", file: "DP" } },
    }));
  });
  it("watches the reader's own store, and leaves out a `was` that was not dearer", async () => {
    h.alerts = [alert({ preferred_store: "tcgplayer" })];
    expect((await run()).noticed).toBe(0);
    h.today = [price(), price({ store: "tcgplayer", quantity: null, before_cents: 6000 })];
    expect((await run()).noticed).toBe(1);
    expect((h.record.mock.lastCall?.[1] as { data: object }).data).not.toHaveProperty("fromCents");
  });
  it("leaves the alert standing with the switch off, and when the item was refused", async () => {
    h.on = false;
    expect(await run()).toMatchObject({ switchedOff: 1, noticed: 0 });
    expect(h.deletes).toBe(0);
    h.on = true;
    h.record.mockResolvedValue(false);
    expect(await run()).toMatchObject({ noticed: 0, failed: 0 });
    expect(h.rolledBack).toBe(1);
  });
  it("says nothing of an alert changed or removed since it was read, and one failure leaves the rest", async () => {
    h.standing = 0;
    expect(await run()).toMatchObject({ noticed: 0, failed: 0 });
    expect(h.record).not.toHaveBeenCalled();
    h.standing = 1;
    h.alerts = [alert(), alert({ user_id: "u2" })];
    h.record.mockRejectedValueOnce(new Error("down"));
    vi.spyOn(console, "error").mockImplementationOnce(() => {});
    expect(await run()).toMatchObject({ noticed: 1, failed: 1 });
  });
});
