import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { guidedBuildCopy } from "../../../lib/copy/guided-build";
import { TrackerPick } from "./tracker-pick";

describe("TrackerPick", () => {
  it("draws the short form for phones alone, and speaks the full one at every width", () => {
    render(<TrackerPick full={guidedBuildCopy.sheet.cards.own.name} short={guidedBuildCopy.sheet.cards.short.owned} />);
    const short = screen.getByText(guidedBuildCopy.sheet.cards.short.owned);
    expect(short).toHaveAttribute("aria-hidden");
    expect(short).toHaveClass("md:hidden");
    expect(screen.getByText(guidedBuildCopy.sheet.cards.own.name)).toHaveClass("max-md:sr-only");
  });

  it("draws a pick with no short form once, on one line", () => {
    const { container } = render(<TrackerPick full="3 · Clash" short={null} />);
    expect(container.children).toHaveLength(1);
    expect(screen.getByText("3 · Clash")).toHaveClass("truncate");
  });
});
