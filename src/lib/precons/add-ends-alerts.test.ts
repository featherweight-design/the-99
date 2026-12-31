// Every way an add answers "it is in your collection" ends the reader's price alerts on the precon, a retry included.
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ ended: vi.fn(), ledger: [] as unknown[], decks: [] as unknown[], read: null as unknown, status: "applied" }));
vi.mock("../../db", () => ({
  db: {
    select: () => ({ from: () => ({ where: async () => h.ledger, innerJoin: () => ({ where: async () => h.decks }) }) }),
    transaction: async () => h.read,
  },
}));
vi.mock("../collection/write", () => ({
  applyCollectionChange: async (_u: string, _c: unknown, o: { inside?: (tx: unknown) => Promise<void> }) => {
    if (h.status === "applied") await o.inside?.({});
    return { status: h.status, entry: { id: "a1", rows: [] } };
  },
}));
vi.mock("../tokens/ownership", async (original) => ({ ...(await original<typeof import("../tokens/ownership")>()), preconTokenNames: async () => [] }));
vi.mock("./start", () => ({ preparePreconDeckIn: vi.fn(), writePreconDeckIn: async () => "d1" }));
vi.mock("./price-alerts", () => ({ endPreconAlerts: h.ended }));

import { addPreconForUser } from "./add";
import { startPreconOwned } from "./start-owned";

const entry = { source: "precon:DP", kind: "add", rows: [] };
beforeEach(() => { h.ended.mockReset(); h.ledger = []; h.decks = []; h.status = "applied"; });

describe("addPreconForUser", () => {
  const add = () => addPreconForUser("u1", "DP", "a1", false);
  it("ends them on the add, and again on a retry of it", async () => {
    h.read = { cards: [], tokens: [] };
    expect(await add()).toMatchObject({ ok: true });
    expect(h.ended).toHaveBeenCalledExactlyOnceWith("u1", "DP");
    h.ledger = [entry];
    expect(await add()).toMatchObject({ ok: true });
    expect(h.ended).toHaveBeenCalledTimes(2);
  });
  it("leaves them for an id another precon used", async () => {
    h.ledger = [{ ...entry, source: "precon:OTHER" }];
    expect(await add()).toMatchObject({ ok: false });
    expect(h.ended).not.toHaveBeenCalled();
  });
});

describe("startPreconOwned", () => {
  const start = () => startPreconOwned("u1", "DP", "Doom", "a1", false);
  it("ends them on the start, and again on a retry of it", async () => {
    h.read = { box: { cards: [], tokens: [] }, deck: { cards: [] } };
    expect(await start()).toMatchObject({ ok: true, deckId: "d1" });
    expect(h.ended).toHaveBeenCalledExactlyOnceWith("u1", "DP");
    h.decks = [{ id: "d1", source: "precon:DP" }];
    expect(await start()).toMatchObject({ ok: true, deckId: "d1" });
    expect(h.ended).toHaveBeenCalledTimes(2);
  });
  it("leaves them when the add failed", async () => {
    h.read = { box: { cards: [], tokens: [] }, deck: { cards: [] } };
    h.status = "failed";
    expect(await start()).toMatchObject({ ok: false });
    expect(h.ended).not.toHaveBeenCalled();
  });
});
