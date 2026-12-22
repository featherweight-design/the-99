import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { LineShape, LoadingShapes } from "./loading-shapes";

describe("LoadingShapes", () => {
  it("says its words to a screen reader only and hides the shapes from it", () => {
    render(<LoadingShapes label="Looking…"><LineShape w={80} line={20} /></LoadingShapes>);
    expect(screen.getByRole("status")).toHaveTextContent("Looking…");
    expect(screen.getByText("Looking…")).toHaveClass("sr-only");
    expect(document.querySelector(".anim-skeleton")).toHaveAttribute("aria-hidden", "true");
  });
});
