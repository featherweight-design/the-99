import { describe, expect, it, vi } from "vitest";
import { render } from "@testing-library/react";

// Hugh, 2026-12-21 (staging): straight after a guided build started, the deck's loading screen drew the deck's shape, so the deck
// showed before the build page. With `?guided=building` it draws the wait's shape instead.
const nav = vi.hoisted(() => ({ search: "" }));
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(nav.search),
  usePathname: () => "/decks/d1",
}));
vi.mock("../shell/nav-stall", () => ({ StallWatch: () => null }));

const { DeckOpenLoading } = await import("./deck-open-loading");

describe("DeckOpenLoading after a guided start", () => {
  it("draws the wait's shape with ?guided=building", () => {
    nav.search = "guided=building";
    const { container } = render(<DeckOpenLoading />);
    expect(container.querySelector("[data-guided-loading]")).not.toBeNull();
    expect(container.querySelector('[role="status"]')).not.toBeNull();
  });

  it("draws the deck's shape otherwise", () => {
    nav.search = "guided=refused";
    const { container } = render(<DeckOpenLoading />);
    expect(container.querySelector("[data-guided-loading]")).toBeNull();
    expect(container.querySelector("[data-loading-screen]")).not.toBeNull();
  });

  it("draws the wait's shape in the press overlay when the address it goes to is a building deck's", () => {
    nav.search = "";
    const { container } = render(<DeckOpenLoading to="/decks/d1?guided=building" />);
    expect(container.querySelector("[data-guided-loading]")).not.toBeNull();
    // The navigation provider watches the press: the overlay's copy carries no status line of its own.
    expect(container.querySelector('[role="status"]')).toBeNull();
  });

  it("draws the deck's shape in the overlay for a plain deck address, whatever the page being left carries", () => {
    nav.search = "guided=building";
    const { container } = render(<DeckOpenLoading to="/decks/d2" />);
    expect(container.querySelector("[data-guided-loading]")).toBeNull();
  });
});
