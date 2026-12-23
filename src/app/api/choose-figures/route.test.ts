import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const stub = vi.hoisted(() => ({ userId: "user_1" as string | null, fill: vi.fn() }));
const observe = vi.hoisted(() => vi.fn());
vi.mock("../../../lib/rate/observe", () => ({ enforceHit: observe }));
vi.mock("@clerk/nextjs/server", () => ({ auth: async () => ({ userId: stub.userId }) }));
vi.mock("../../decks/new/choose/results-actions", () => ({ trialFillRows: stub.fill }));

import { POST } from "./route";
import { MAX_FIGURE_ROWS, MAX_QUERY } from "../../../lib/intake/figure-request";

const A = "11111111-1111-4111-8111-111111111111";
const post = (body: unknown) =>
  POST(new NextRequest("http://localhost/api/choose-figures", { method: "POST", body: typeof body === "string" ? body : JSON.stringify(body) }));

beforeEach(() => {
  stub.userId = "user_1";
  observe.mockReset().mockResolvedValue(null);
  stub.fill.mockReset().mockResolvedValue({ [A]: null });
});

describe("POST /api/choose-figures", () => {
  it("answers one slice's figures, kept out of every cache", async () => {
    const res = await post({ ids: [A], query: "card=x" });
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("private, no-store");
    expect(await res.json()).toEqual({ figures: { [A]: null } });
    expect(stub.fill).toHaveBeenCalledWith([A], "card=x");
    expect(observe).toHaveBeenCalledWith("user_1", "draw-fields");
  });

  it.each([
    ["no body", ""],
    ["a body that is not JSON", "{"],
    ["no ids", { query: "" }],
    ["an empty list", { ids: [], query: "" }],
    ["more than a slice", { ids: Array.from({ length: MAX_FIGURE_ROWS + 1 }, () => A), query: "" }],
    ["an id that is not an oracle id", { ids: ["../etc"], query: "" }],
    ["no query", { ids: [A] }],
    ["a query no page wrote", { ids: [A], query: "x".repeat(MAX_QUERY + 1) }],
  ])("refuses %s before reading anything", async (_, body) => {
    expect((await post(body)).status).toBe(400);
    expect(stub.fill).not.toHaveBeenCalled();
  });

  it("refuses a reader who is not signed in, and a hit over the rule, before reading anything", async () => {
    stub.userId = null;
    expect((await post({ ids: [A], query: "" })).status).toBe(401);
    expect(observe).not.toHaveBeenCalled();
    stub.userId = "user_1";
    observe.mockResolvedValue(7);
    expect((await post({ ids: [A], query: "" })).status).toBe(429);
    expect(stub.fill).not.toHaveBeenCalled();
  });
});
