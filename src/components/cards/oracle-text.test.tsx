import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { OracleText } from "./oracle-text";
import { spokenManaSymbol } from "../../lib/copy/card-surfaces";

describe("OracleText", () => {
  it("draws each symbol as its printed symbol and speaks it, in reminder text too", () => {
    const { container } = render(<OracleText text={"Add {R}{R}. ({G} pays for it.) {T}: untap. {Q}: tap."} keywords={[]} />);
    const imgs = screen.getAllByRole("img");
    // Spoken as the symbol itself, never as a cost: `Add {R}` makes mana.
    expect(imgs.map((i) => i.getAttribute("aria-label"))).toEqual(["red", "red", "green", "tap", "untap"]);
    expect(imgs[0].getAttribute("aria-label")).toBe(spokenManaSymbol("{R}"));
    expect(container.textContent).not.toMatch(/[{}]/);
    expect(container.querySelector("em")?.querySelector("[role='img']")).not.toBeNull();
  });

  it("leaves a symbol the sprite has no art for as written", () => {
    const { container } = render(<OracleText text="You get {E}{E}." keywords={[]} />);
    expect(container.textContent).toBe("You get {E}{E}.");
    expect(screen.queryAllByRole("img")).toHaveLength(0);
  });
});
