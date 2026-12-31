import { afterEach, describe, expect, it, vi } from "vitest";
import { feedCopy } from "../copy/feed";
import { loadTcgplayerSealed, parseCardKingdomSealed, parseTcgcsvGroup, parseTcgcsvGroups } from "./sealed";

const meta = { created_at: "2026-12-31 05:00:00", base_url: "https://www.cardkingdom.com/" };
const row = (over: object = {}) => ({ name: "Example Commander Deck - Red Deck", edition: "Example", url: "mtg/example/red", price_retail: "49.99", qty_retail: 0, ...over });

describe("parseCardKingdomSealed", () => {
  it("keeps the price of a deck it has none of, and leaves out what is not a Commander deck", () => {
    const feed = parseCardKingdomSealed({ meta, data: [row(), row({ name: "Example Booster Box" }), row({ name: "Everyone's Invited", edition: feedCopy.home.kicker["secret-lair"], qty_retail: 2 })] });
    expect(feed.day).toBe("2026-12-31");
    expect(feed.offers).toEqual([
      expect.objectContaining({ priceCents: 4999, quantity: 0, setCode: null, url: "https://www.cardkingdom.com/mtg/example/red" }),
      expect.objectContaining({ setCode: "SLD", quantity: 2 }),
    ]);
  });
  it("drops a row with no price, no count or another site's link, and refuses a feed that lost its shape", () => {
    expect(() => parseCardKingdomSealed({ meta, data: [row({ price_retail: null }), row({ qty_retail: "2" }), row({ url: "https://evil.test/x" })] })).toThrow(/no usable rows/);
    expect(() => parseCardKingdomSealed({ meta: {}, data: [row()] })).toThrow(/created_at/);
    expect(() => parseCardKingdomSealed({ meta })).toThrow(/not an array/);
  });
});

describe("TCGCSV", () => {
  const ok = (results: unknown[]) => ({ success: true, results });
  it("finds every group of the sets asked for", () => {
    expect(parseTcgcsvGroups(ok([{ groupId: 1, abbreviation: "msc" }, { groupId: 2, abbreviation: "MSC" }, { groupId: 3, abbreviation: "OTH" }]), new Set(["MSC"]))).toEqual([{ groupId: 1, setCode: "MSC" }, { groupId: 2, setCode: "MSC" }]);
    expect(() => parseTcgcsvGroups({ success: false }, new Set())).toThrow(/result list/);
  });
  it("reads sealed products with a lowest price: no card, no count", () => {
    const products = ok([{ productId: 1, name: "Red Deck", extendedData: [] }, { productId: 2, name: "A Card", extendedData: [{ name: "Number", value: "1" }] }, { productId: 3, name: "Blue Deck" }]);
    const prices = ok([{ productId: 1, lowPrice: 69.64, marketPrice: 71 }, { productId: 2, lowPrice: 1 }, { productId: 3, lowPrice: null }]);
    expect(parseTcgcsvGroup(products, prices, "MSC")).toEqual([expect.objectContaining({ name: "Red Deck", setCode: "MSC", tcgplayerProductId: 1, priceCents: 6964, marketCents: 7100, quantity: null })]);
  });
});

describe("loadTcgplayerSealed", () => {
  const ok = (results: unknown[]) => JSON.stringify({ success: true, results });
  const answers: Record<string, string> = {
    "last-updated.txt": "2026-12-30T20:06:41+0000", groups: ok([{ groupId: 1, abbreviation: "MSC" }, { groupId: 2, abbreviation: "MSC" }]),
    products: ok([{ productId: 1, name: "Red Deck" }]), prices: ok([{ productId: 1, lowPrice: 5 }]),
  };
  /** `body` may stand in for one address's answer; `slow` is how long each request takes. */
  const load = async (body: (url: string, tries: number) => string | undefined, slow = 0) => {
    vi.useFakeTimers();
    const tries = new Map<string, number>();
    vi.stubGlobal("fetch", async (url: string) => {
      tries.set(url, (tries.get(url) ?? 0) + 1);
      vi.setSystemTime(Date.now() + slow);
      return new Response(body(url, tries.get(url)!) ?? answers[url.split("/").at(-1)!]);
    });
    const done = loadTcgplayerSealed(new Set(["MSC"])).then((r) => r.offers.length, (e: Error) => e);
    await vi.runAllTimersAsync();
    return done;
  };
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

  it("asks again when a body is cut short, and fails whole when one set never answers", async () => {
    expect(await load((url, n) => (url.endsWith("/1/products") && n === 1 ? '{"succ' : undefined))).toBe(2);
    expect(await load((url) => (url.endsWith("/2/prices") ? '{"succ' : undefined))).toBeInstanceOf(Error);
  });
  it("starts no set once the time is out", async () => {
    expect(await load(() => undefined, 4 * 60_000)).toMatchObject({ message: expect.stringContaining("time ran out") });
  });
});
