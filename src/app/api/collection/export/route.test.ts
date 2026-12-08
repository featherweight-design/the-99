import { beforeEach, describe, expect, it, vi } from "vitest";

const stub = vi.hoisted(() => ({ userId: "user_1" as string | null, page: vi.fn(), tokens: vi.fn() }));
const observe = vi.hoisted(() => vi.fn());
vi.mock("../../../../lib/rate/observe", () => ({ enforceHit: observe }));
vi.mock("@clerk/nextjs/server", () => ({ auth: async () => ({ userId: stub.userId }) }));
vi.mock("../../../../lib/collection/export-read", () => ({ loadCardPage: stub.page, loadTokenRows: stub.tokens }));

import { GET } from "./route";

const cardRow = (name: string) => ({ type: "Card" as const, name, setCode: "c21", collectorNumber: "1", quantity: 1, finish: "nonfoil" as const, condition: null, scryfallId: null });

beforeEach(() => {
  observe.mockReset().mockResolvedValue(null);
  stub.userId = "user_1";
  stub.page.mockReset();
  stub.tokens.mockReset().mockResolvedValue({ rows: [], skipped: 0 });
});

describe("GET /api/collection/export", () => {
  it("answers signed-out as a JSON 401, never HTML", async () => {
    stub.userId = null;
    const res = await GET();
    expect(res.status).toBe(401);
    expect(res.headers.get("content-type")).toContain("application/json");
    expect(stub.page).not.toHaveBeenCalled();
  });

  it("refuses over the rate rule with its wait", async () => {
    observe.mockResolvedValue(30);
    const res = await GET();
    expect(res.status).toBe(429);
    expect(stub.page).not.toHaveBeenCalled();
  });

  it("streams the pages then the tokens as one attachment, for the session's reader only", async () => {
    stub.page
      .mockResolvedValueOnce({ rows: [cardRow("A")], next: { oracleId: "o", setCode: "s", collectorNumber: "1", finish: "nonfoil" } })
      .mockResolvedValueOnce({ rows: [cardRow("B")], next: null });
    stub.tokens.mockResolvedValue({ rows: [{ ...cardRow("Soldier"), type: "Token", scryfallId: "t" }], skipped: 0 });
    const res = await GET();
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("text/csv; charset=utf-8");
    expect(res.headers.get("content-disposition")).toMatch(/^attachment; filename="the-99-collection-\d{4}-\d{2}-\d{2}\.csv"$/);
    expect(res.headers.get("cache-control")).toBe("private, no-store");
    const lines = (await res.text()).split("\r\n");
    expect(lines[1]).toMatch(/^Card,A,/);
    expect(lines[2]).toMatch(/^Card,B,/);
    expect(lines[3]).toMatch(/^Token,Soldier,/);
    expect(stub.page.mock.calls.every((c) => c[0] === "user_1")).toBe(true);
    expect(stub.tokens).toHaveBeenCalledWith("user_1");
  });

  it("errors the stream when a page read fails, so the body rejects instead of ending short", async () => {
    stub.page.mockRejectedValue(new Error("db down"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await GET();
    expect(res.status).toBe(200);
    await expect(res.text()).rejects.toThrow("db down");
  });

  it("answers a plain 500 when the token read fails before the first byte", async () => {
    stub.tokens.mockRejectedValue(new Error("db down"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await GET();
    expect(res.status).toBe(500);
    expect(res.headers.get("content-type")).toContain("application/json");
  });
});
