import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchFigures } from "./figure-request";

const answer = (over: Partial<Response> & { body?: unknown } = {}) => {
  const f = vi.fn(async () => ({ ok: true, status: 200, redirected: false, json: async () => over.body ?? { figures: { a: null } }, ...over }) as unknown as Response);
  vi.stubGlobal("fetch", f);
  return f;
};
afterEach(() => vi.unstubAllGlobals());

describe("fetchFigures", () => {
  it("posts the ids and the query, and answers the figures alone", async () => {
    const f = answer();
    await expect(fetchFigures(["a"], "card=x")).resolves.toEqual({ a: null });
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect([url, init.method, JSON.parse(String(init.body))]).toEqual(["/api/choose-figures", "POST", { ids: ["a"], query: "card=x" }]);
  });

  it("throws on a refusal, and on the redirect that sends a signed-out reader to sign in", async () => {
    answer({ ok: false, status: 429 });
    await expect(fetchFigures(["a"], "")).rejects.toThrow("429");
    answer({ redirected: true });
    await expect(fetchFigures(["a"], "")).rejects.toThrow();
  });
});
