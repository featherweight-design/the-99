import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { deckOpenLoadingCopy } from "../../lib/copy/deck-flip";
import { preconsLoadingCopy } from "../../lib/copy/shell";
import { decksStatsCopy } from "../../lib/copy/decks-stats";

let pathname = "/";
let search = "";
vi.mock("next/navigation", () => ({ usePathname: () => pathname, useSearchParams: () => new URLSearchParams(search) }));

const { ShellLoading } = await import("./shell-loading");

describe("ShellLoading", () => {
  it("draws the precon list's tile skeleton on a direct load of the list, not the crown", () => {
    pathname = "/decks/precons";
    const { container } = render(<ShellLoading />);
    expect(container.querySelectorAll("[data-testid=tile-skeleton]").length).toBeGreaterThan(0);
    expect(screen.getByRole("status").textContent).toBe(preconsLoadingCopy.status);
  });

  it("keeps the crown screen for an open precon, which sits outside the list's route group", () => {
    pathname = "/decks/precons/EldraziUnbound_CMM";
    const { container } = render(<ShellLoading />);
    expect(container.querySelector("[data-testid=tile-skeleton]")).toBeNull();
    expect(container.querySelector("[data-loading-screen]")).not.toBeNull();
  });

  it("draws the deck page's own shape on a direct load of a deck, not the crown", () => {
    pathname = "/decks/0b9f6c3e-1d2a-4c5b-8e7f-123456789abc";
    render(<ShellLoading />);
    expect(screen.getByRole("status").textContent).toBe(deckOpenLoadingCopy.status);
    // The strip draws once per layout (phone and desktop), as on the real page.
    for (const link of screen.getAllByRole("link", { name: /all decks/i })) expect(link.getAttribute("href")).toBe("/decks");
  });

  it("keeps the crown screen for a deck's own sub-route", () => {
    pathname = "/decks/0b9f6c3e-1d2a-4c5b-8e7f-123456789abc/changes";
    render(<ShellLoading />);
    expect(screen.queryByText(deckOpenLoadingCopy.status)).toBeNull();
  });

  it("draws the Stats view's own shape on a direct load of /decks?view=stats, and the crown for the bare list", () => {
    pathname = "/decks";
    search = "view=stats";
    const stats = render(<ShellLoading />);
    expect(stats.container.querySelectorAll("[data-stats-skeleton]").length).toBe(7);
    expect(screen.getByRole("status").textContent).toBe(decksStatsCopy.loading);
    stats.unmount();
    search = "";
    const bare = render(<ShellLoading />);
    expect(bare.container.querySelector("[data-stats-skeleton]")).toBeNull();
    expect(bare.container.querySelector("[data-loading-screen]")).not.toBeNull();
  });
});
