import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { CommanderStrategiesView, DeckHolding } from "../../lib/commander-strategies/types";
import { strategyIdeasCopy as copy } from "../../lib/copy/strategy-ideas";
import { CardDetailProvider } from "../cards/card-detail-provider";
import { StrategyIdeas } from "./strategy-ideas";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

const asOf = new Date("2026-12-26T00:00:00Z");
const card = (n: number, owned = false) => ({
  oracleId: `c${n}`, name: `Card ${n}`, imageUri: null, owned, availability: null,
  price: owned || n === 9 ? null : { cents: 150, foilCents: null, etchedCents: null, asOf },
});
const cards = Array.from({ length: 8 }, (_, i) => card(i, i < 3));
const view = (over: Partial<CommanderStrategiesView> = {}): CommanderStrategiesView => ({
  typical: { name: "Reanimator and graveyard", decks: 25830, line: "It fills the graveyard.", themes: [{ label: "Reanimator", count: 1554 }], cards: cards.map((c) => ({ ...c, inclusionPct: 40 })) },
  ideas: [{
    id: "boss-1", kind: "build", role: "strategy", name: "Walkers", pitch: "Recast walkers.", why: "Nobody does.", early: "Ramp.", catch: "Exile.",
    hinge: "Card 1", hingeOracleId: "c1", cards: [card(1, true), card(4), card(9)].map((c) => ({ ...c, job: `job of ${c.name}` })),
  }],
  ...over,
});
const draw = (strategies = view(), decks?: DeckHolding[]) =>
  render(<CardDetailProvider><StrategyIdeas strategies={strategies} commanderOracleId="boss" newestAsOf={asOf} decks={decks} /></CardDetailProvider>);

describe("StrategyIdeas", () => {
  it("leads with the typical strategy, then the less obvious ones, each with what the reader owns", () => {
    draw();
    expect(screen.getAllByRole("heading").map((h) => h.textContent)).toEqual([
      expect.stringContaining(copy.heading), "◆Typical strategy", "Reanimator and graveyard", "◆Less obvious strategies", "Walkers",
    ]);
    expect(screen.getByText("25,830 decks")).toBeInTheDocument();
    expect(screen.getByText("You own 3 of its 8 key cards")).toBeInTheDocument();
    expect(screen.getByText("You own 1 of its 3 cards")).toBeInTheDocument();
  });

  it("opens How it works, and shows six cards until asked for all", () => {
    draw();
    expect(screen.queryByText("Reanimator")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "How Reanimator and graveyard works" }));
    expect(screen.getByText("Reanimator")).toBeInTheDocument();
    expect(screen.getAllByText("In 40% of its decks")).toHaveLength(6);
    fireEvent.click(screen.getByRole("button", { name: "Show all 8 cards" }));
    expect(screen.getAllByText("In 40% of its decks")).toHaveLength(8);
    fireEvent.click(screen.getByRole("button", { name: "Show less of Reanimator and graveyard" }));
    expect(screen.queryByText("Reanimator")).toBeNull();
  });

  it("says what a less obvious strategy leans on, what each card does and what a missing one costs", () => {
    draw(view({ typical: null }));
    fireEvent.click(screen.getByRole("button", { name: "How Walkers works" }));
    expect(screen.getByText("It leans on one card, Card 1.")).toBeInTheDocument();
    expect(within(screen.getByText("job of Card 4").closest("li")!).getByText("$1.50")).toBeInTheDocument();
    const row = screen.getByText("job of Card 9").closest("li")!;
    expect(within(row).getByText(copy.noPriceAria)).toBeInTheDocument();
    expect(within(screen.getByText("job of Card 1").closest("li")!).getByText("owned")).toBeInTheDocument();
  });

  it("says the bracket a strategy needs, and why", () => {
    const [walkers] = view().ideas;
    const { unmount } = draw(view({ ideas: [{ ...walkers!, needs: { bracket: 5, out: 5, past: 5, of: 13, why: "lands" } }] }));
    expect(screen.getByText("Needs Unlimited.").parentElement!.textContent).toBe("Needs Unlimited. 5 of its 13 cards are mass land denial, and lower brackets leave them out.");
    unmount();
    draw(view({ ideas: [{ ...walkers!, needs: { bracket: 4, out: 1, past: 1, of: 9, why: "turns" } }] }));
    expect(screen.getByText("Needs High-Power.").parentElement!.textContent).toBe("Needs High-Power. 1 of its 9 cards takes an extra turn, and lower brackets leave it out.");
  });

  it("builds with the strategy it is on, and the typical one carries none", () => {
    draw();
    expect(screen.getByRole("link", { name: "Build with Reanimator and graveyard" })).toHaveAttribute("href", "/decks?commander=boss");
    expect(screen.getByRole("link", { name: "Build with Walkers" })).toHaveAttribute("href", "/decks?commander=boss&strategy=boss-1");
  });

  it("names the deck of theirs that runs the most of each strategy, and goes to its Refine strategy", () => {
    draw(view(), [{ id: "d1", name: "Older", cardIds: ["c1"] }, { id: "d2", name: "Newer", cardIds: ["c1", "c4", "c0"] }]);
    expect(screen.getByText(copy.deckRuns(2, 3, "Newer"))).toBeInTheDocument();
    expect(screen.getByRole("link", { name: copy.deckUseAria("Walkers", "Newer") })).toHaveAttribute("href", "/decks/d2?tab=refine");
  });

  it("takes the first of the decks that tie, one with none of the cards included, and says nothing with no deck", () => {
    const { unmount } = draw(view({ typical: null }), [{ id: "d1", name: "First", cardIds: [] }, { id: "d2", name: "Second", cardIds: [] }]);
    expect(screen.getByText(copy.deckRuns(0, 3, "First"))).toBeInTheDocument();
    unmount();
    draw();
    expect(screen.queryByRole("link", { name: /^Use / })).toBeNull();
  });

  it("draws nothing with no strategy at all, and no group with none in it", () => {
    const { container, unmount } = draw(view({ typical: null, ideas: [] }));
    expect(container.querySelector("[data-testid=commander-strategies]")).toBeNull();
    unmount();
    draw(view({ ideas: [] }));
    expect(screen.queryByText(copy.less)).toBeNull();
  });
});
