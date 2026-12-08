import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { LineupData } from "../../lib/lineup/types";

const read = vi.hoisted(() => ({ stats: vi.fn() }));
vi.mock("../../app/decks/lineup-actions", () => ({ readLineupStats: () => read.stats() }));
vi.mock("../../app/decks/folder-actions", () => ({
  createFolderAction: async () => ({ ok: false }),
  moveDeckAction: async () => true,
  renameFolderAction: async () => ({ ok: false }),
  deleteFolderAction: async () => true,
}));
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(window.location.search),
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn(), replace: vi.fn() }),
  usePathname: () => "/decks",
}));
vi.mock("../../app/moments-actions", () => ({ spendMomentAction: async () => {} }));

import { DecksView } from "./decks-view";
import type { DeckListItem } from "../../lib/decks/read";
import { decksStatsCopy } from "../../lib/copy/decks-stats";

const NOW = "2026-10-11T12:00:00.000Z";
const DECK = {
  id: "d1", name: "HD - Gishath", commanderName: "Gishath", commanderColorIdentity: ["W", "R", "G"], commanderImageUri: null,
  commanderArtCropUri: null, partnerName: null, partnerColorIdentity: null, folderId: null, folderName: null, statusPill: "Complete",
  bracket: null, built: 99, ownedCount: 99, toBuyCount: 0, unresolvedCount: 0, pendingChanges: 0, versionNumber: null,
  lastPlayedAt: null, lastEditedAt: new Date(NOW), lastCommittedAt: null, inUseElsewhere: 0, proxiedCount: 0, createdAt: new Date(NOW),
} as unknown as DeckListItem;
const SHOPPING = { total: { copies: 0, cents: 0, pricedCopies: 0 }, byDeck: new Map() } as never;
const STATS: LineupData = { decks: [{ id: "d1", name: "HD - Gishath", identity: ["W", "R", "G"], brew: true, bracket: null, games: [], build: null, basis: "Gishath" }], pricesAsOf: null, shared: null, cardCounts: { all: 0, finished: 0 }, collection: null };

const draw = (lineup: Parameters<typeof DecksView>[0]["lineup"]) =>
  render(<DecksView decks={[DECK]} folders={[]} shopping={SHOPPING} buildable={0} cards={0} now={NOW} lineup={lineup} />);

beforeEach(() => {
  read.stats.mockReset();
  window.history.replaceState(null, "", "/decks");
  localStorage.clear();
});

describe("DecksView: Stats on /decks", () => {
  it("draws no switch and no Stats with the switch off, whatever the URL says (P0)", () => {
    window.history.replaceState(null, "", "/decks?view=stats");
    draw(null);
    expect(screen.queryByRole("tablist", { name: decksStatsCopy.view.aria })).toBeNull();
    expect(document.querySelector("[data-decks-stats]")).toBeNull();
  });

  it("draws Decks · Stats with Decks selected beside the shelves (P1)", () => {
    draw({ data: null, view: "tiles", foldServer: null });
    const tabs = screen.getByRole("tablist", { name: decksStatsCopy.view.aria });
    expect(screen.getByRole("tab", { name: "Decks" }).getAttribute("aria-selected")).toBe("true");
    expect(tabs).toBeTruthy();
    expect(document.querySelector("[data-decks-stats]")).toBeNull();
  });

  it("reads Stats on the first press, flips in place, writes ?view=stats and remembers nothing", async () => {
    read.stats.mockResolvedValue(STATS);
    draw({ data: null, view: "tiles", foldServer: null });
    fireEvent.click(screen.getByRole("tab", { name: "Stats" }));
    await waitFor(() => expect(document.querySelector("[data-decks-stats]")).not.toBeNull());
    expect(window.location.search).toBe("?view=stats");
    // A returning reader is opened on Tiles every time (Hugh, 2026-10-13): neither storage nor a cookie keeps Stats.
    expect(localStorage.getItem("the99:decks:view")).toBeNull();
    expect(document.cookie).not.toContain("decks_view");
    expect(document.querySelector("[data-shelf-line], [data-shelf-trigger]")).toBeNull();
    // Back to Tiles and on to Stats again reads nothing: the payload is held for the visit.
    fireEvent.click(screen.getByRole("tab", { name: "Decks" }));
    expect(window.location.search).toBe("");
    fireEvent.click(screen.getByRole("tab", { name: "Stats" }));
    expect(document.querySelector("[data-decks-stats]")).not.toBeNull();
    expect(read.stats).toHaveBeenCalledTimes(1);
  });

  it("opens Stats from a tile's menu with that deck chosen in This deck among yours, open and focused", async () => {
    const build = (ramp: number) => ({ manaValue: 3, lands: 36, ramp, draw: 9, removal: 8, valueCents: 10_000 });
    const second = { ...DECK, id: "d2", name: "HD - Brago", commanderName: "Brago", lastPlayedAt: new Date(NOW) } as unknown as DeckListItem;
    read.stats.mockResolvedValue({
      ...STATS,
      decks: [
        { ...STATS.decks[0], build: build(10) },
        { id: "d2", name: "HD - Brago", identity: ["W", "U"], brew: false, bracket: null, games: [], build: build(12), basis: "Brago" },
      ],
    });
    render(<DecksView decks={[DECK, second]} folders={[]} shopping={SHOPPING} buildable={0} cards={0} now={NOW} lineup={{ data: null, view: "tiles", foldServer: null }} />);
    fireEvent.click(screen.getByRole("button", { name: /HD - Gishath/, expanded: false }));
    fireEvent.click(screen.getByRole("button", { name: decksStatsCopy.menu.among }));
    await waitFor(() => expect(document.querySelector("[data-decks-stats]")).not.toBeNull());
    const among = document.querySelector('[data-stats-card="among"]') as HTMLElement;
    expect((among.querySelector("select") as HTMLSelectElement).value).toBe("d1");
    expect(document.activeElement).toBe(among.querySelector(":scope > button"));
    expect(window.location.search).toBe("?view=stats");
  });

  it("opens nothing and focuses the first card when there is no deck to compare", async () => {
    read.stats.mockResolvedValue(STATS);
    draw({ data: null, view: "tiles", foldServer: null });
    fireEvent.click(screen.getByRole("button", { name: /HD - Gishath/, expanded: false }));
    fireEvent.click(screen.getByRole("button", { name: decksStatsCopy.menu.among }));
    await waitFor(() => expect(document.querySelector("[data-decks-stats]")).not.toBeNull());
    expect(document.querySelector('[data-stats-card="among"]')).toBeNull();
    expect(localStorage.getItem("the99:decks:stats:open") ?? "").not.toContain("among");
    expect(document.activeElement).toBe(document.querySelector("[data-stats-card] > button"));
  });

  it("keeps focus on the tile's trigger when the Stats read fails", async () => {
    read.stats.mockRejectedValue(new Error("down"));
    draw({ data: null, view: "tiles", foldServer: null });
    const trigger = screen.getByRole("button", { name: /HD - Gishath/, expanded: false });
    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole("button", { name: decksStatsCopy.menu.among }));
    await waitFor(() => expect(read.stats).toHaveBeenCalled());
    await Promise.resolve();
    expect(document.querySelector("[data-decks-stats]")).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it("draws no Stats row in a tile's menu with the switch off", () => {
    draw(null);
    fireEvent.click(screen.getByRole("button", { name: /HD - Gishath/, expanded: false }));
    expect(screen.queryByRole("button", { name: decksStatsCopy.menu.among })).toBeNull();
  });

  it("remembers nothing when the first read fails either", async () => {
    read.stats.mockRejectedValue(new Error("down"));
    draw({ data: null, view: "tiles", foldServer: null });
    fireEvent.click(screen.getByRole("tab", { name: "Stats" }));
    await waitFor(() => expect(read.stats).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 0));
    expect(document.querySelector("[data-decks-stats]")).toBeNull();
    expect(localStorage.getItem("the99:decks:view")).toBeNull();
    expect(window.location.search).toBe("");
  });

  it("makes the switch one tab stop naming its panel, and an arrow moves to Stats", async () => {
    read.stats.mockResolvedValue(STATS);
    draw({ data: null, view: "tiles", foldServer: null });
    const tiles = screen.getByRole("tab", { name: "Decks" });
    expect([tiles.tabIndex, screen.getByRole("tab", { name: "Stats" }).tabIndex]).toEqual([0, -1]);
    expect(document.getElementById(tiles.getAttribute("aria-controls")!)?.getAttribute("role")).toBe("tabpanel");
    fireEvent.keyDown(tiles, { key: "ArrowRight" });
    await waitFor(() => expect(document.querySelector("[data-decks-stats]")).not.toBeNull());
    const stats = screen.getByRole("tab", { name: "Stats" });
    expect(document.getElementById(stats.getAttribute("aria-controls")!)?.getAttribute("role")).toBe("tabpanel");
  });

  it("draws Stats when the server drew it, from ?view=stats", () => {
    draw({ data: STATS, view: "stats", foldServer: null });
    expect(screen.getByRole("tab", { name: "Stats" }).getAttribute("aria-selected")).toBe("true");
    expect(document.querySelector("[data-decks-stats]")).not.toBeNull();
  });

  // The shell's Decks link clears the query without unmounting: a bare /decks must not keep Stats drawn.
  it("goes back to Tiles when the address bar loses ?view=stats, and a later flip needs no read", async () => {
    window.history.replaceState(null, "", "/decks?view=stats");
    draw({ data: STATS, view: "stats", foldServer: null });
    expect(document.querySelector("[data-decks-stats]")).not.toBeNull();
    act(() => { window.history.pushState(null, "", "/decks"); window.dispatchEvent(new PopStateEvent("popstate")); });
    await waitFor(() => expect(document.querySelector("[data-decks-stats]")).toBeNull());
    expect(screen.getByRole("tab", { name: "Decks" }).getAttribute("aria-selected")).toBe("true");
    fireEvent.click(screen.getByRole("tab", { name: "Stats" }));
    await waitFor(() => expect(document.querySelector("[data-decks-stats]")).not.toBeNull());
    expect(read.stats).not.toHaveBeenCalled();
  });

  it("puts Stats back from the held payload when Back returns to ?view=stats", async () => {
    window.history.replaceState(null, "", "/decks?view=stats");
    draw({ data: STATS, view: "stats", foldServer: null });
    act(() => { window.history.pushState(null, "", "/decks"); window.dispatchEvent(new PopStateEvent("popstate")); });
    await waitFor(() => expect(document.querySelector("[data-decks-stats]")).toBeNull());
    act(() => { window.history.pushState(null, "", "/decks?view=stats"); window.dispatchEvent(new PopStateEvent("popstate")); });
    await waitFor(() => expect(document.querySelector("[data-decks-stats]")).not.toBeNull());
    expect(read.stats).not.toHaveBeenCalled();
  });
});

describe("DecksView: the Stats press answers while the read runs", () => {
  it("fills the Stats segment and draws the pending mark in the press's own commit, as Tiles lets go of its fill", async () => {
    let land: (d: LineupData) => void = () => {};
    read.stats.mockReturnValue(new Promise<LineupData>((r) => { land = r; }));
    draw({ data: null, view: "tiles", foldServer: null });
    const stats = screen.getByRole("tab", { name: "Stats" });
    expect(stats.querySelector("[data-pending]")).toBeNull();
    fireEvent.click(stats);
    expect(stats).toHaveAttribute("aria-busy", "true");
    expect(stats.querySelector("[data-busy-edge]")).not.toBeNull();
    expect(stats.querySelector(".anim-pending-pip")).toBeNull();
    expect(stats).toHaveClass("bg-[color-mix(in_oklab,var(--accent)_16%,transparent)]");
    // The fill moves with the press: Tiles lets go in the same commit. `aria-selected` follows the panel shown, and
    // the tiles stay up under it.
    const tiles = screen.getByRole("tab", { name: "Decks" });
    expect(tiles).not.toHaveClass("bg-[color-mix(in_oklab,var(--accent)_16%,transparent)]");
    expect(stats).toHaveAttribute("aria-selected", "false");
    expect(tiles).toHaveAttribute("aria-selected", "true");
    expect(document.querySelector("[data-decks-stats]")).toBeNull();
    await act(async () => { land(STATS); });
    await waitFor(() => expect(document.querySelector("[data-decks-stats]")).not.toBeNull());
    expect(screen.getByRole("tab", { name: "Stats" }).querySelector("[data-pending]")).toBeNull();
  });

  it("takes the mark off a Stats whose read failed", async () => {
    read.stats.mockRejectedValue(new Error("down"));
    draw({ data: null, view: "tiles", foldServer: null });
    fireEvent.click(screen.getByRole("tab", { name: "Stats" }));
    // While the read runs the fill has moved: Stats holds it and Tiles does not.
    expect(screen.getByRole("tab", { name: "Decks" })).not.toHaveClass("bg-[color-mix(in_oklab,var(--accent)_16%,transparent)]");
    expect(screen.getByRole("tab", { name: "Stats" })).toHaveClass("bg-[color-mix(in_oklab,var(--accent)_16%,transparent)]");
    await waitFor(() => expect(read.stats).toHaveBeenCalled());
    await waitFor(() => expect(screen.getByRole("tab", { name: "Stats" }).querySelector("[data-pending]")).toBeNull());
    expect(screen.getByRole("tab", { name: "Stats" })).not.toHaveAttribute("aria-busy");
    // Both fills revert together: Tiles is drawn selected again and Stats is not.
    expect(screen.getByRole("tab", { name: "Decks" })).toHaveClass("bg-[color-mix(in_oklab,var(--accent)_16%,transparent)]");
    expect(screen.getByRole("tab", { name: "Stats" })).not.toHaveClass("bg-[color-mix(in_oklab,var(--accent)_16%,transparent)]");
  });
});

// M13 (discovery R1): the switch carries Stats' moment from the third deck.
describe("DecksView: Stats' moment", () => {
  it.each([[3, true], [2, false]])("with %i decks, arrives: %s", async (count, arrives) => {
    const { MomentsProvider, ARRIVE_MS } = await import("../moments/moments-provider");
    const { momentsCopy } = await import("../../lib/copy/moments");
    let notify: ((e: { target: Element; isIntersecting: boolean }[]) => void) | null = null;
    vi.stubGlobal("IntersectionObserver", class {
      constructor(cb: typeof notify) { notify = cb; }
      observe() {}
      unobserve() {}
      disconnect() {}
    });
    vi.useFakeTimers();
    try {
      const decks = Array.from({ length: count }, (_, i) => ({ ...DECK, id: `d${i}`, name: `Deck ${i}` }));
      render(
        <MomentsProvider live={["lineup"]} spent={[]}>
          <DecksView decks={decks} folders={[]} shopping={SHOPPING} buildable={0} cards={0} now={NOW} lineup={{ data: null, view: "tiles", foldServer: null }} />
        </MomentsProvider>,
      );
      const group = screen.getAllByRole("tablist")[0].parentElement!;
      act(() => notify!([{ target: group, isIntersecting: true }]));
      await act(async () => { vi.advanceTimersByTime(ARRIVE_MS); });
      const note = screen.queryByRole("note", { name: momentsCopy.noteName(momentsCopy.lineup.tool) });
      expect(note !== null).toBe(arrives);
    } finally {
      vi.useRealTimers();
      vi.unstubAllGlobals();
    }
  });
});
