import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const reportSurvived = vi.hoisted(() => vi.fn());
vi.mock("../sentry/survived", () => ({ reportSurvived }));
import { ARCHIDEKT_MAX_BYTES, fetchArchidektDeck } from "./client";

const fetchMock = vi.fn();
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const tag = () => reportSurvived.mock.calls.map((c) => c[0]);

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  vi.spyOn(console, "warn").mockImplementation(() => {});
  fetchMock.mockReset();
  reportSurvived.mockReset();
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("fetchArchidektDeck", () => {
  it("asks for the one deck, follows no redirect, and says nothing about the player", async () => {
    fetchMock.mockResolvedValue(json({ name: "D", cards: [] }));
    expect(await fetchArchidektDeck("123")).toMatchObject({ kind: "deck", deck: { name: "D" } });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://archidekt.com/api/decks/123/");
    expect(init).toMatchObject({ redirect: "manual", cache: "no-store" });
    expect(Object.keys(init.headers)).toEqual(["accept", "user-agent"]);
    expect(reportSurvived).not.toHaveBeenCalled();
  });

  it("asks for nothing when the id is not a number", async () => {
    expect(await fetchArchidektDeck("1/../2")).toEqual({ kind: "cantOpen" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    ["missing", () => json({ error: "Deck not found." }, 404)],
    ["refused by their API", () => json({ detail: "no" }, 403)],
    ["marked private", () => json({ private: true, name: "D", cards: [] })],
  ])("reads a deck that is %s as one that cannot be opened, and reports nothing", async (_, res) => {
    fetchMock.mockResolvedValue(res());
    expect(await fetchArchidektDeck("123")).toEqual({ kind: "cantOpen" });
    expect(reportSurvived).not.toHaveBeenCalled();
  });

  it.each([
    ["deck.archidekt-refused", () => json({}, 429)],
    ["deck.archidekt-refused", () => new Response("<html>", { status: 403, headers: { "content-type": "text/html" } })],
    ["deck.archidekt-refused", () => new Response(null, { status: 302, headers: { location: "https://example.com" } })],
    ["deck.archidekt-down", () => json({}, 503)],
    ["deck.archidekt-shape", () => json({ hello: 1 })],
    ["deck.archidekt-shape", () => new Response("<html>", { status: 200 })],
  ])("answers noAnswer and reports %s", async (expected, res) => {
    fetchMock.mockResolvedValue(res());
    expect(await fetchArchidektDeck("123")).toEqual({ kind: "noAnswer" });
    expect(tag()).toEqual([expected]);
  });

  it("stops reading a deck past the size cap", async () => {
    fetchMock.mockResolvedValue(json({ name: "D", cards: [], pad: "x".repeat(ARCHIDEKT_MAX_BYTES) }));
    expect(await fetchArchidektDeck("123")).toEqual({ kind: "noAnswer" });
    expect(reportSurvived).toHaveBeenCalledWith("deck.archidekt-shape", new Error("too large"));
  });

  it("reads a request that times out as no answer", async () => {
    fetchMock.mockRejectedValue(new DOMException("late", "TimeoutError"));
    expect(await fetchArchidektDeck("123")).toEqual({ kind: "noAnswer" });
    expect(tag()).toEqual(["deck.archidekt-down"]);
  });
});
