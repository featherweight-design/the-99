import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const stub = vi.hoisted(() => ({
  userId: "user_1" as string | null,
  lookup: vi.fn(),
  hit: vi.fn(),
  owned: vi.fn(),
}));
vi.mock("@clerk/nextjs/server", () => ({ auth: async () => ({ userId: stub.userId }) }));
vi.mock("../../../../lib/card-scan/lookup", () => ({ lookupGuesses: stub.lookup }));
vi.mock("../../../../lib/card-scan/owned", () => ({ withOwnedTokens: stub.owned }));
vi.mock("../../../../lib/rate/observe", () => ({ enforceHit: stub.hit }));

import { POST } from "./route";
import { EMBED_DIM, SCAN_MODEL } from "../../../../lib/card-scan/match";

const unit = () => {
  const v = new Float32Array(EMBED_DIM);
  v[0] = 1;
  return Buffer.from(v.buffer).toString("base64");
};
const post = (body: unknown) =>
  POST(new NextRequest("http://localhost/api/card-scan/match", { method: "POST", body: typeof body === "string" ? body : JSON.stringify(body) }));
const GUESS = { oracleId: "11111111-1111-4111-8111-111111111111", name: "Sol Ring", scryfallId: "22222222-2222-4222-8222-222222222222", typeLine: "Artifact", imageUri: "https://img/sol", score: 0.91, kind: "card" };
const TOKEN = { oracleId: "33333333-3333-4333-8333-333333333333", name: "Insect", scryfallId: "44444444-4444-4444-8444-444444444444", typeLine: "Token Creature — Insect", imageUri: null, score: 0.8, kind: "token" };

beforeEach(() => {
  stub.userId = "user_1";
  stub.lookup.mockReset();
  stub.hit.mockReset().mockResolvedValue(null);
  stub.owned.mockReset().mockImplementation(async (_user: string, guesses: unknown[]) => guesses);
  stub.lookup.mockResolvedValue({ kind: "ok", index: "all-20261014", answer: { guesses: [GUESS], margin: null } });
});

describe("POST /api/card-scan/match", () => {
  it("refuses a hit over the card-scan rule with 429 and Retry-After, before any lookup", async () => {
    stub.hit.mockResolvedValue(17);
    const res = await post({ model: SCAN_MODEL, embedding: unit() });
    expect(res.status).toBe(429);
    expect(res.headers.get("retry-after")).toBe("17");
    expect(res.headers.get("cache-control")).toBe("private, no-store");
    expect(await res.json()).toEqual({ error: "rate-limited" });
    expect(stub.lookup).not.toHaveBeenCalled();
  });
  it("answers the guesses and margin, uncached, and counts the request", async () => {
    const res = await post({ model: SCAN_MODEL, embedding: unit() });
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("private, no-store");
    expect(await res.json()).toEqual({ index: "all-20261014", guesses: [GUESS], margin: null });
    expect(stub.lookup.mock.calls[0][1]).toBe(SCAN_MODEL);
    expect(stub.lookup.mock.calls[0][0][0]).toBe(1);
    expect(stub.hit).toHaveBeenCalledWith("user_1", "card-scan");
  });

  it("adds the reader's own copies to a token guess, by the session's user, and nothing else", async () => {
    stub.lookup.mockResolvedValue({ kind: "ok", index: "all-20261014", answer: { guesses: [GUESS, TOKEN], margin: 0.1 } });
    stub.owned.mockImplementation(async (_u: string, gs: { kind: string }[]) => gs.map((g) => (g.kind === "token" ? { ...g, owned: 3 } : g)));
    const body = await (await post({ model: SCAN_MODEL, embedding: unit() })).json();
    expect(stub.owned.mock.calls[0][0]).toBe("user_1");
    expect(body.guesses).toEqual([GUESS, { ...TOKEN, owned: 3 }]);
  });

  it("still answers when the owned read fails: the token guess carries no owned", async () => {
    stub.lookup.mockResolvedValue({ kind: "ok", index: "all-20261014", answer: { guesses: [TOKEN], margin: null } });
    stub.owned.mockRejectedValue(new Error("db down"));
    const res = await post({ model: SCAN_MODEL, embedding: unit() });
    expect(res.status).toBe(200);
    expect((await res.json()).guesses).toEqual([TOKEN]);
  });

  it("refuses a reader who is not signed in, before reading anything", async () => {
    stub.userId = null;
    expect((await post({ model: SCAN_MODEL, embedding: unit() })).status).toBe(401);
    expect(stub.lookup).not.toHaveBeenCalled();
  });

  it("refuses a body that is not a fingerprint before reading the index", async () => {
    for (const body of ["not json", { model: SCAN_MODEL }, { embedding: unit() }, { model: SCAN_MODEL, embedding: "AAAA" }, { model: SCAN_MODEL, embedding: unit(), pad: "x".repeat(4096) }]) {
      const res = await post(body);
      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({ error: "bad-embedding" });
    }
    expect(stub.lookup).not.toHaveBeenCalled();
  });

  it("names both models on a mismatch, and answers 503 with no index or a failed read", async () => {
    stub.lookup.mockResolvedValueOnce({ kind: "model", index: { version: "all-20261014", model: SCAN_MODEL } });
    const res = await post({ model: "other", embedding: unit() });
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: "model", index: "all-20261014", model: SCAN_MODEL });
    stub.lookup.mockResolvedValueOnce({ kind: "no-index" });
    expect((await post({ model: SCAN_MODEL, embedding: unit() })).status).toBe(503);
    vi.spyOn(console, "error").mockImplementation(() => {});
    // A database the migration has not reached (Postgres's undefined table), wrapped as the driver wraps it.
    stub.lookup.mockRejectedValueOnce(Object.assign(new Error("query failed"), { cause: Object.assign(new Error("relation \"scan_index_meta\" does not exist"), { code: "42P01" }) }));
    const missing = await post({ model: SCAN_MODEL, embedding: unit() });
    expect(missing.status).toBe(503);
    expect(await missing.json()).toEqual({ error: "no-index" });
    // The lock an ingest holds while it republishes (lock_not_available), or any other failure: one that may pass.
    stub.lookup.mockRejectedValueOnce(Object.assign(new Error("canceling statement due to lock timeout"), { code: "55P03" }));
    const locked = await post({ model: SCAN_MODEL, embedding: unit() });
    expect(locked.status).toBe(503);
    expect(await locked.json()).toEqual({ error: "unavailable" });
  });
});
