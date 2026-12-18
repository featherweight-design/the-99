import { act, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { forgetLoreYours, LoreArtistCount, LoreOwned } from "./lore-yours";
import { loreCopy as copy } from "../../lib/copy/lore";

// Let the fetch answer and the island draw (or not) before asserting what is absent.
const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });
const answer = (body: unknown, ok = true) => vi.fn(async () => ({ ok, json: async () => body }) as Response);

beforeEach(() => forgetLoreYours());
afterEach(() => vi.unstubAllGlobals());

describe("the reader's own lines on a piece", () => {
  it("draws You own with the decks, and the artist count, from one request", async () => {
    const fetchMock = answer({ copies: 2, decks: ["Spellslinger Showcase", "Izzet"], artistCards: 3 });
    vi.stubGlobal("fetch", fetchMock);
    render(<><LoreOwned printing="p-1" /><LoreArtistCount printing="p-1" /></>);
    await waitFor(() => expect(screen.getByTestId("lore-owned")).toHaveTextContent(copy.youOwn(2) + copy.inDecks("Spellslinger Showcase, Izzet")));
    expect(screen.getByTestId("lore-artist-count")).toHaveTextContent(copy.artistCards(3));
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("draws nothing signed out (the request is turned away) or when the reader has none", async () => {
    vi.stubGlobal("fetch", answer(null, false));
    const { unmount } = render(<><LoreOwned printing="p-2" /><LoreArtistCount printing="p-2" /></>);
    await waitFor(() => expect(fetch).toHaveBeenCalled());
    await settle();
    expect(screen.queryByTestId("lore-owned")).toBeNull();
    expect(screen.queryByTestId("lore-artist-count")).toBeNull();
    unmount();
    vi.stubGlobal("fetch", answer({ copies: 0, decks: [], artistCards: 0 }));
    render(<><LoreOwned printing="p-3" /><LoreArtistCount printing="p-3" /></>);
    await waitFor(() => expect(fetch).toHaveBeenCalled());
    await settle();
    expect(screen.queryByTestId("lore-owned")).toBeNull();
    expect(screen.queryByTestId("lore-artist-count")).toBeNull();
  });

  it("asks again on the next visit (signed out, then signed in), one request for both lines", async () => {
    vi.stubGlobal("fetch", answer(null, false));
    const { unmount } = render(<LoreOwned printing="p-5" />);
    await waitFor(() => expect(fetch).toHaveBeenCalled());
    await settle();
    unmount();
    const ok = answer({ copies: 1, decks: [], artistCards: 0 });
    vi.stubGlobal("fetch", ok);
    render(<><LoreOwned printing="p-5" /><LoreOwned printing="p-5" /></>);
    await waitFor(() => expect(screen.getAllByTestId("lore-owned")).toHaveLength(2));
    expect(ok).toHaveBeenCalledTimes(1);
  });

  it("names the decks alone when the reader owns no copy", async () => {
    vi.stubGlobal("fetch", answer({ copies: 0, decks: ["Izzet"], artistCards: 0 }));
    render(<LoreOwned printing="p-6" />);
    await waitFor(() => expect(screen.getByTestId("lore-owned")).toHaveTextContent(copy.inDecksOnly("Izzet")));
    expect(screen.getByTestId("lore-owned")).not.toHaveTextContent(copy.youOwn(0));
  });

  it("says one card in the singular", async () => {
    vi.stubGlobal("fetch", answer({ copies: 1, decks: [], artistCards: 1 }));
    render(<LoreArtistCount printing="p-4" />);
    await waitFor(() => expect(screen.getByTestId("lore-artist-count")).toHaveTextContent(copy.artistCardsOne));
  });
});
