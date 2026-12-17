// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const load = vi.hoisted(() => vi.fn());
const stored = vi.hoisted(() => vi.fn());

vi.mock("../../../lib/social/public-deck", () => ({ loadPublicDeck: load }));
// Nothing about a live preview may go into Next's data cache: a call here would be a stored image.
vi.mock("next/cache", () => ({ unstable_cache: stored }));

import Image, { contentType, dynamic, size } from "./opengraph-image";

const PNG = [0x89, 0x50, 0x4e, 0x47];
const TOKEN = "Ab3_-Zz09xYq";
const image = () => Image({ params: Promise.resolve({ token: TOKEN }) });
const deck = {
  name: "Prime Time", commanders: [{ name: "Zimone, Infinite Analyst" }], cards: [], colorIdentity: ["G", "U"],
  artCropUri: null, built: 2, bodySize: 99, commanderPage: true,
};

beforeEach(() => {
  load.mockReset();
  stored.mockReset();
});

describe("the public deck's link-preview image (L10)", () => {
  it("is a 1200x630 PNG read on every request", () => {
    expect(size).toEqual({ width: 1200, height: 630 });
    expect(contentType).toBe("image/png");
    expect(dynamic).toBe("force-dynamic");
  });

  it("answers a bare 404 once the link has ended", async () => {
    load.mockResolvedValue(null);
    expect((await image()).status).toBe(404);
    expect(load).toHaveBeenCalledWith(TOKEN);
  });

  it("draws the deck, and no client or shared cache may keep it", async () => {
    load.mockResolvedValue(deck);
    const res = await image();
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("image/png");
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect([...new Uint8Array(await res.arrayBuffer()).slice(0, 4)]).toEqual(PNG);
    expect(stored).not.toHaveBeenCalled();
  }, 30_000);

  it("draws without its art, still unstored, when the art cannot be fetched", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    load.mockResolvedValue({ ...deck, artCropUri: "http://127.0.0.1:9/zimone-art.jpg" });
    const res = await image();
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  }, 30_000);
});
