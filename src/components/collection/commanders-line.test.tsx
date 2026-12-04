// The first import's commanders line (landing PR 7b): the count from the ranked list's one definition, singular and plural, a
// secondary 44px press to the Commanders place, and the same box, saying where the button goes, for a failed read or a zero.
import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { cardAssignmentsCopy } from "../../lib/copy/card-assignments";

const ranked = vi.hoisted(() => vi.fn(async (): Promise<unknown> => ({ items: [{}, {}, {}] })));
vi.mock("../../lib/flags/request", () => ({ requestFlags: async () => ({}) }));
vi.mock("../../lib/recs/ranked-list", () => ({ getRankedList: ranked }));

const { CommandersLine, CommandersLineView } = await import("./commanders-line");

beforeEach(() => ranked.mockClear());

describe("CommandersLine", () => {
  it("states the count read from the ranked list, and links to the commanders at 44px", async () => {
    render(await CommandersLine({ userId: "u1" }));
    expect(screen.getByText("3 commanders you can build from your cards")).toBeTruthy();
    const link = screen.getByRole("link", { name: cardAssignmentsCopy.summary.seeCommanders });
    expect(link).toHaveAttribute("href", "/commanders");
    expect(link.className).toContain("min-h-[44px]");
  });
  it("says one commander, singular", () => {
    render(<CommandersLineView count={1} />);
    expect(screen.getByText("1 commander you can build from your cards")).toBeTruthy();
  });
  it("keeps the box and the button when the ranking cannot be read, or holds none, rather than a zero", async () => {
    for (const next of [() => ranked.mockRejectedValueOnce(new Error("down")), () => ranked.mockResolvedValueOnce({ items: [] })]) {
      next();
      const { unmount } = render(await CommandersLine({ userId: "u1" }));
      expect(screen.getByText(cardAssignmentsCopy.summary.buildableUnknown)).toBeTruthy();
      expect(screen.getByRole("link", { name: cardAssignmentsCopy.summary.seeCommanders })).toHaveAttribute("href", "/commanders");
      unmount();
    }
  });
  it("draws the counting state at once, with the button live", () => {
    render(<CommandersLineView count="counting" />);
    expect(screen.getByRole("status")).toHaveTextContent(cardAssignmentsCopy.summary.counting);
    expect(screen.getByRole("link", { name: cardAssignmentsCopy.summary.seeCommanders })).toHaveAttribute("href", "/commanders");
  });
});
