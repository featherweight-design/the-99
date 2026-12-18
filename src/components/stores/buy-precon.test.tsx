import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const capture = vi.hoisted(() => vi.fn());
vi.mock("../../lib/analytics/posthog", () => ({ captureEngagement: capture }));

import { BuyPrecon } from "./buy-precon";
import { StoreProvider } from "./store-provider";
import { storeCopy } from "../../lib/copy/store";
import { STORE_INFO } from "../../lib/stores/info";

afterEach(cleanup);

// Set release R14: the reader's store's sealed search, never a partner link, with Change store where the reader can.
describe("BuyPrecon", () => {
  it("buys one deck at the reader's store, with Change store, and records the link-out", () => {
    render(<StoreProvider store="tcgplayer" canChange><BuyPrecon query="Merfolk Regiment" /></StoreProvider>);
    const link = screen.getByRole("link", { name: new RegExp(storeCopy.buyDeck(STORE_INFO.tcgplayer)) });
    expect(link.getAttribute("href")).toContain("productTypeName=Sealed+Products&q=Merfolk%20Regiment");
    expect(screen.getByRole("link", { name: new RegExp(storeCopy.change) })).toBeTruthy();
    fireEvent.click(link);
    expect(capture).toHaveBeenCalledWith("shopping_linkout", { store: "tcgplayer", via: "precon" });
  });

  it("names the set's decks on a release page, and draws no Change store where the reader can't change it", () => {
    render(<StoreProvider store="manapool" canChange={false}><BuyPrecon query="Nauctis Commander Deck" set="Nauctis" /></StoreProvider>);
    expect(screen.getByRole("link", { name: new RegExp(storeCopy.buyDecks("Nauctis", STORE_INFO.manapool)) }).getAttribute("href")).toBe("https://manapool.com/sealed?q=Nauctis%20Commander%20Deck");
    expect(screen.queryByRole("link", { name: new RegExp(storeCopy.change) })).toBeNull();
  });
});
