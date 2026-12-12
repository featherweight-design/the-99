import { afterEach, describe, expect, it, vi } from "vitest";
import { createFieldsLoop, type FieldsSource } from "./use-withheld-fields";

const disk = vi.hoisted(() => ({ read: vi.fn(), write: vi.fn() }));
vi.mock("./saved-fields", () => ({ readSavedFields: disk.read, writeSavedFields: disk.write }));

type Row = { id: string };
const source: FieldsSource<Row> = {
  keyOf: (r) => r.id,
  isDrawn: () => false,
  url: (keys) => `/api/fields?ids=${keys.join(",")}`,
  maxBatch: 10,
};
const rows = [{ id: "a" }, { id: "b" }, { id: "c" }];

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("createFieldsLoop", () => {
  it("holds every batch, a new window's included, for a 429's Retry-After, then asks again", async () => {
    vi.useFakeTimers();
    const fetch = vi.fn(async (url: string) =>
      url.includes("ids=a")
        ? { ok: false, status: 429, headers: new Headers({ "retry-after": "20" }), json: async () => null }
        : { ok: true, status: 200, headers: new Headers(), json: async () => ({ fields: { b: {}, c: {} } }) },
    );
    vi.stubGlobal("fetch", fetch);
    const loop = createFieldsLoop<Row, object>(() => {});
    loop.start();
    loop.update({ source, all: rows, wanted: [rows[0]], wantedKey: "w1" });
    await vi.advanceTimersByTimeAsync(0);
    expect(fetch).toHaveBeenCalledTimes(1);
    // The reader moves to another window inside the refused one: nothing is sent, and the urgent retry waits too.
    loop.update({ source, all: rows, wanted: [rows[1]], wantedKey: "w2" });
    await vi.advanceTimersByTimeAsync(19_000);
    expect(fetch).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1_500);
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(fetch.mock.calls[1][0]).toContain("ids=b");
  });

  it("gives up after the last pause on a batch the reader waits on, says so, and asks again from the top on retry", async () => {
    vi.useFakeTimers();
    let down = true;
    const fetch = vi.fn(async () => {
      if (down) throw new TypeError("Failed to fetch");
      return { ok: true, status: 200, headers: new Headers(), json: async () => ({ fields: { a: { n: 1 }, b: {}, c: {} } }) };
    });
    vi.stubGlobal("fetch", fetch);
    const landed = vi.fn();
    const loop = createFieldsLoop<Row, object>(landed);
    loop.start();
    loop.update({ source, all: rows, wanted: [rows[0]], wantedKey: "w1" });
    // The first ask and its three retries (1 s, 3 s, 9 s): the reader is not told until the last one fails.
    await vi.advanceTimersByTimeAsync(0);
    expect(loop.failed).toBe(false);
    await vi.advanceTimersByTimeAsync(1_000);
    await vi.advanceTimersByTimeAsync(3_000);
    expect(loop.failed).toBe(false);
    await vi.advanceTimersByTimeAsync(9_000);
    expect(fetch).toHaveBeenCalledTimes(4);
    expect(loop.failed).toBe(true);
    // The hook renders only when told: giving up is told once, and so is asking again.
    expect(landed).toHaveBeenCalledTimes(1);
    // Given up: nothing more is sent until the reader asks.
    await vi.advanceTimersByTimeAsync(60_000);
    expect(fetch).toHaveBeenCalledTimes(4);
    down = false;
    loop.retry();
    expect(loop.failed).toBe(false);
    expect(landed).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(0);
    expect(fetch).toHaveBeenCalledTimes(5);
    expect(loop.get(rows, "a")).toEqual({ n: 1 });
    expect(loop.failed).toBe(false);
  });

  it("tells nobody about a background batch that fails, and clears the failure when the window changes", async () => {
    vi.useFakeTimers();
    const fetch = vi.fn(async () => {
      throw new TypeError("Failed to fetch");
    });
    vi.stubGlobal("fetch", fetch);
    const drawn: FieldsSource<Row> = { ...source, isDrawn: (r) => r.id === "a" };
    const landed = vi.fn();
    const loop = createFieldsLoop<Row, object>(landed);
    loop.start();
    // Row a is drawn, so nobody is waiting: the batch is background work and a failure of it is not the reader's.
    loop.update({ source: drawn, all: rows, wanted: [rows[0]], wantedKey: "w1" });
    await vi.advanceTimersByTimeAsync(5_000);
    expect(fetch).toHaveBeenCalled();
    expect(loop.failed).toBe(false);
    // A window the reader waits on fails out, and moving to another window starts clean.
    loop.update({ source: drawn, all: rows, wanted: [rows[1]], wantedKey: "w2" });
    await vi.advanceTimersByTimeAsync(20_000);
    expect(loop.failed).toBe(true);
    expect(landed).toHaveBeenCalledTimes(1);
    loop.update({ source: drawn, all: rows, wanted: [rows[0]], wantedKey: "w3" });
    expect(loop.failed).toBe(false);
    expect(landed).toHaveBeenCalledTimes(2);
  });

  it("clears a line the page was restored under, and renders to say so", async () => {
    vi.useFakeTimers();
    vi.stubGlobal("fetch", vi.fn(async () => {
      throw new TypeError("Failed to fetch");
    }));
    const landed = vi.fn();
    const loop = createFieldsLoop<Row, object>(landed);
    loop.start();
    loop.update({ source, all: rows, wanted: [rows[0]], wantedKey: "w1" });
    await vi.advanceTimersByTimeAsync(13_000);
    expect(loop.failed).toBe(true);
    landed.mockClear();
    // pagehide then a back/forward-cache pageshow: the loop starts clean.
    loop.leave();
    loop.start();
    expect(loop.failed).toBe(false);
    expect(landed).toHaveBeenCalledTimes(1);
  });

  it("sends a batch as a POST carrying the body when the source gives one", async () => {
    vi.useFakeTimers();
    const fetch = vi.fn(async () => ({ ok: true, status: 200, headers: new Headers(), json: async () => ({ fields: { a: {}, b: {}, c: {} } }) }));
    vi.stubGlobal("fetch", fetch);
    const post: FieldsSource<Row> = { ...source, url: () => "/api/fields", body: (keys) => ({ ids: keys }) };
    const loop = createFieldsLoop<Row, object>(() => {});
    loop.start();
    loop.update({ source: post, all: rows, wanted: [rows[0]], wantedKey: "w1" });
    await vi.advanceTimersByTimeAsync(0);
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("/api/fields");
    expect(init.method).toBe("POST");
    expect(JSON.parse(String(init.body))).toEqual({ ids: ["a", "b", "c"] });
  });

  it("tops an urgent batch up to 200 ids, not the full 500, so the visible rows are not held behind idle ones", async () => {
    vi.useFakeTimers();
    const fetch = vi.fn(async () => ({ ok: true, status: 200, headers: new Headers(), json: async () => ({ fields: {} }) }));
    vi.stubGlobal("fetch", fetch);
    const many = Array.from({ length: 600 }, (_, i) => ({ id: `r${i}` }));
    const big: FieldsSource<Row> = { ...source, maxBatch: 500, url: () => "/api/fields", body: (keys) => ({ ids: keys }) };
    const loop = createFieldsLoop<Row, object>(() => {});
    loop.start();
    loop.update({ source: big, all: many, wanted: [many[0]], wantedKey: "w1" });
    await vi.advanceTimersByTimeAsync(0);
    const [, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(JSON.parse(String(init.body)).ids).toHaveLength(200);
  });

  describe("the saved copy", () => {
    const saved = { list: "collection", token: "tok-1" };
    const answer = () => vi.fn(async () => ({ ok: true, status: 200, headers: new Headers(), json: async () => ({ fields: { a: { n: 1 }, b: { n: 2 }, c: { n: 3 } } }) }));

    it("draws from a copy whose token is the page's, and asks the route for nothing", async () => {
      vi.useFakeTimers();
      disk.read.mockResolvedValue({ token: "tok-1", fields: { a: { n: 1 }, b: { n: 2 }, c: { n: 3 } } });
      const fetch = answer();
      vi.stubGlobal("fetch", fetch);
      const landed = vi.fn();
      const loop = createFieldsLoop<Row, object>(landed);
      loop.start();
      loop.update({ source, all: rows, wanted: [rows[0]], wantedKey: "w1", saved });
      await vi.advanceTimersByTimeAsync(1_000);
      expect(fetch).not.toHaveBeenCalled();
      expect(loop.get(rows, "c")).toEqual({ n: 3 });
      expect(landed).toHaveBeenCalled();
      expect(disk.write).not.toHaveBeenCalled();
    });

    it("ignores a copy filed under another token, fetches, and keeps what arrived once every card has its fields", async () => {
      vi.useFakeTimers();
      disk.write.mockClear();
      disk.read.mockResolvedValue({ token: "someone-elses", fields: { a: { n: 99 } } });
      const fetch = answer();
      vi.stubGlobal("fetch", fetch);
      const loop = createFieldsLoop<Row, object>(() => {});
      loop.start();
      loop.update({ source, all: rows, wanted: [rows[0]], wantedKey: "w1", saved });
      await vi.advanceTimersByTimeAsync(1_000);
      expect(fetch).toHaveBeenCalledTimes(1);
      expect(loop.get(rows, "a")).toEqual({ n: 1 });
      expect(disk.write).toHaveBeenCalledWith("collection", { token: "tok-1", fields: { a: { n: 1 }, b: { n: 2 }, c: { n: 3 } } });
    });

    it("keeps nothing while a card is still missing its fields", async () => {
      vi.useFakeTimers();
      disk.write.mockClear();
      disk.read.mockResolvedValue(null);
      vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, status: 200, headers: new Headers(), json: async () => ({ fields: { a: {} } }) })));
      const loop = createFieldsLoop<Row, object>(() => {});
      loop.start();
      loop.update({ source, all: rows, wanted: [rows[0]], wantedKey: "w1", saved });
      await vi.advanceTimersByTimeAsync(1_000);
      expect(disk.write).not.toHaveBeenCalled();
    });

    it("reads and writes nothing when the page handed no token", async () => {
      vi.useFakeTimers();
      disk.read.mockClear();
      disk.write.mockClear();
      const fetch = answer();
      vi.stubGlobal("fetch", fetch);
      const loop = createFieldsLoop<Row, object>(() => {});
      loop.start();
      loop.update({ source, all: rows, wanted: [rows[0]], wantedKey: "w1", saved: null });
      await vi.advanceTimersByTimeAsync(1_000);
      expect(fetch).toHaveBeenCalledTimes(1);
      expect(disk.read).not.toHaveBeenCalled();
      expect(disk.write).not.toHaveBeenCalled();
    });
  });
});
