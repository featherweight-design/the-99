// The precon page's price: read beside the cached payload, for this deck at the reader's store, and never in the way of the page.
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactElement } from "react";

const h = vi.hoisted(() => ({ on: true, prices: vi.fn(), push: vi.fn(async () => true) }));
vi.mock("../../../../lib/auth", () => ({ requireUserId: async () => "u1" }));
vi.mock("../../../../lib/flags/request", () => ({ requestFlags: async () => ({}) }));
vi.mock("../../../../lib/precons/price-flag", () => ({ preconPricesEnabled: () => h.on }));
vi.mock("../../../../lib/precons/price-read", () => ({ loadPreconPrices: h.prices, pricePushOn: h.push }));
vi.mock("../../../../lib/stores/preference", () => ({ readerStoreForPage: async () => "tcgplayer" }));
vi.mock("../../../../lib/sentry/capture", () => ({ captureServerError: vi.fn() }));
vi.mock("../../../../lib/cache/page-cache", () => ({ cachePageForUser: async (_u: string, _p: string, _k: string[], load: () => Promise<{ value: unknown }>) => (await load()).value }));
vi.mock("../../../../lib/precons/open-read", () => ({ loadOpenPrecon: async () => ({ kind: "precon", row: { setCode: "msc", name: "Doom Prevails" }, cards: [] }) }));
vi.mock("../../../../lib/precons/overview-read", () => ({ loadPreconOverview: async () => null, overviewForList: () => null, renderedPreconList: () => [] }));
vi.mock("../../../../lib/precons/upgrade/flag", () => ({ preconUpgradeEnabled: () => false }));
vi.mock("../../../../lib/precons/upgrade/run", () => ({ LIVE_DEPS: {}, readUpgrade: vi.fn() }));
vi.mock("../../../../lib/precons/upgrade/flow", () => ({ upgradeOffered: () => false }));
vi.mock("../../../../components/decks/precons/open-precon-view", () => ({ OpenPreconView: () => null }));

import OpenPreconPage from "./page";

const view = async () => {
  const page = (await OpenPreconPage({ params: Promise.resolve({ fileName: "DP" }), searchParams: Promise.resolve({}) })) as ReactElement<{ children: ReactElement<{ prices: unknown; pushOn: boolean }> }>;
  return page.props.children.props;
};
const regular = { lowCents: 7938 };
beforeEach(() => { h.on = true; h.prices.mockReset().mockResolvedValue({ "MSC:doomprevails": { regular } }); });

describe("the precon page's price", () => {
  it("is this deck's at the reader's store", async () => {
    expect(await view()).toMatchObject({ prices: { regular }, pushOn: true });
    expect(h.prices).toHaveBeenCalledWith("u1", "tcgplayer", ["MSC:doomprevails"]);
  });
  it("is absent with the switch off, with no price saved, or when the read fails", async () => {
    h.on = false;
    expect((await view()).prices).toBeNull();
    expect(h.prices).not.toHaveBeenCalled();
    h.on = true;
    h.prices.mockResolvedValueOnce({});
    expect((await view()).prices).toBeNull();
    h.prices.mockRejectedValueOnce(new Error("down"));
    vi.spyOn(console, "error").mockImplementationOnce(() => {});
    expect((await view()).prices).toBeNull();
  });
});
