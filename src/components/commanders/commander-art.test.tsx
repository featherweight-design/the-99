// IdentityPips: the commander rows and spines draw nothing for a colorless identity; the lists that line decks up
// against each other (Stats, Games, the matchups' Colors split) opt into one hollow square (decks stats P2).
import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { IdentityPips } from "./commander-art";

describe("IdentityPips", () => {
  it("draws nothing for a colorless identity unless it opts in", () => {
    const { container } = render(<IdentityPips colorIdentity={[]} />);
    expect(container.firstChild).toBeNull();
  });

  it("draws one hollow faint square for a colorless identity when asked", () => {
    const { container } = render(<IdentityPips colorIdentity={[]} colorless size={7} />);
    const host = container.querySelector("[data-identity-pips='C']") as HTMLElement;
    expect(host).not.toBeNull();
    expect(host.children).toHaveLength(1);
    const square = host.firstElementChild as HTMLElement;
    expect(square.style.width).toBe("7px");
    expect(square.className).toContain("border-[color:var(--fg-faint)]");
    expect(square.className).not.toContain("bg-");
  });

  it("draws one pip per color, in the order given, with no hollow square", () => {
    const { container } = render(<IdentityPips colorIdentity={["W", "U"]} colorless />);
    const host = container.querySelector("[data-identity-pips='WU']") as HTMLElement;
    expect(host.children).toHaveLength(2);
    expect(container.querySelector("[data-identity-pips='C']")).toBeNull();
  });
});
