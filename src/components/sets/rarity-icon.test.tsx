import { describe, expect, it } from "vitest";
import { render } from "@testing-library/react";
import { RarityIcon, rarityColor } from "./rarity-icon";

const URI = "https://svgs.scryfall.io/sets/eoe.svg";

describe("RarityIcon", () => {
  it("masks the symbol and fills it with the rarity's color", () => {
    const { getByRole } = render(<RarityIcon uri={URI} rarity="common" size={28} />);
    const icon = getByRole("img", { name: "common" });
    expect(icon.style.getPropertyValue("mask-image")).toContain("eoe.svg");
    expect(icon.style.background).toBe("var(--fg)");
  });

  it("takes the quiet ink and says nothing when the rarity is not known", () => {
    const { container, queryByRole } = render(<RarityIcon uri={URI} rarity={null} size={28} />);
    expect(queryByRole("img")).toBeNull();
    expect((container.firstElementChild as HTMLElement).style.background).toBe("var(--fg-muted)");
    expect(rarityColor("timeshifted")).toBe("var(--fg-muted)");
    // A rarity with no color of its own ("unknown" is what the catalog stores for a missing one) is not read aloud.
    const { container: other } = render(<RarityIcon uri={URI} rarity="unknown" size={28} />);
    expect(other.querySelector("[role=img]")).toBeNull();
  });

  it("holds the phone size at every width unless a desktop size is given", () => {
    const { container, rerender } = render(<RarityIcon uri={URI} rarity="rare" size={28} />);
    const icon = container.firstElementChild as HTMLElement;
    expect(icon.style.getPropertyValue("--icon-md")).toBe("28px");
    rerender(<RarityIcon uri={URI} rarity="rare" size={28} desktopSize={20} />);
    expect((container.firstElementChild as HTMLElement).style.getPropertyValue("--icon-md")).toBe("20px");
  });
});
